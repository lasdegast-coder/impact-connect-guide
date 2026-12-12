// The recommendation cards (steps 6 and 7): which programmes fit this student, and why.
//
// What happens when a student asks for their cards:
// 1. If this conversation already has cards, those are given back. Claude is not asked again.
//    One exception: when nothing passed the filters and the student has changed and confirmed
//    the analysis since, the search runs again.
// 2. The hard filters, in code: language, place, hours, paid or unpaid, and what the student
//    ruled out. Claude only translates the student's "what I don't want" into tags. Which
//    programmes go out is decided here (_shared/recommendations.ts).
// 3. Claude chooses among the programmes that are left and writes why each one fits.
// 4. The choice is checked in code: only programmes that passed the filters, each one once, and
//    only why-lines that rest on a point of the analysis the student confirmed. What doesn't hold
//    up is dropped, never filled in.
// 5. The batch and its cards are saved together. The database checks the why-lines once more.
//
// Everything on a card about the programme comes from the database row, never from Claude.
//
// The same function saves a like or dislike on a card ({"action": "react"}). That only writes
// the student's answer on a card of their own conversation. Claude is not involved.

import type { Analysis } from "../_shared/analysis.ts";
import type { FindStudentId } from "../_shared/auth.ts";
import { type CallModel, ModelError, type ModelUsage } from "../_shared/claude.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  batchSize,
  checkCards,
  checkExclusions,
  type Exclusion,
  filtersFor,
  isClosed,
  type Programme,
  selectCandidates,
} from "../_shared/recommendations.ts";
import type { BatchFilters, Reaction, SavedBatch, Store } from "../_shared/store.ts";
import { chooseCards, readExclusions } from "./choose.ts";

export type RecommendDependencies = {
  findStudentId: FindStudentId;
  store: Store;
  callModel: CallModel;
  now?: () => Date;
};

// A fuse against cost and abuse: batches of cards for one student in the last 24 hours.
export const DAILY_BATCH_LIMIT = 10;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 24 * 60 * 60 * 1000;

// A card as the website gets it. The same shapes live in web/src/cards.ts.
export type CardView = {
  id: string;
  position: number;
  reaction: Reaction | null;
  closed: boolean; // closed for this year: the website marks it "for next year"
  programme: Pick<
    Programme,
    | "id" | "name" | "type" | "host" | "one_liner" | "description" | "url" | "main_field" | "location"
    | "location_details" | "hours_per_week" | "duration" | "costs" | "costs_details" | "languages"
    | "deadline_status" | "next_deadline"
  >;
  // `quote` is the student's own words the why-line rests on.
  why: { text: string; point_id: string; quote: string | null }[];
};

export type BatchView = {
  id: string;
  batch_number: number;
  created_at: string;
  filters: BatchFilters;
  total: number;
  candidates: number;
  cards: CardView[];
};

export async function handleRecommend(request: Request, dependencies: RecommendDependencies): Promise<Response> {
  try {
    return await handle(request, dependencies);
  } catch (error) {
    if (error instanceof ModelError) {
      // Claude couldn't answer. Nothing was saved, so the student can ask again.
      return refuse(error.code === "busy" ? 503 : 502, error.code === "busy" ? "busy" : "failed");
    }
    // Only the kind of problem goes to the log, never what the student said.
    console.error(`recommend: ${error instanceof Error ? error.message : String(error)}`);
    return refuse(500, "failed");
  }
}

async function handle(request: Request, dependencies: RecommendDependencies): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (request.method !== "POST") return refuse(405, "invalid_request");
  const { store, callModel } = dependencies;
  const now = dependencies.now ?? (() => new Date());

  const studentId = await dependencies.findStudentId(request);
  const student = studentId ? await store.getStudent(studentId) : null;
  if (!student) return refuse(401, "not_signed_in");
  // Without consent nothing is stored or sent to Claude.
  if (!student.consent_given_at) return refuse(403, "no_consent");

  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse((await request.text()).slice(0, 2_000));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed;
  } catch {
    return refuse(400, "invalid_request");
  }
  if (typeof body.conversation_id !== "string" || !UUID.test(body.conversation_id)) return refuse(400, "invalid_request");
  const conversation = await store.getConversation(body.conversation_id);
  // Someone else's conversation gets the same answer as one that doesn't exist.
  if (!conversation || conversation.student_id !== student.id) return refuse(404, "not_found");

  if (body.action === "react") return react(store, conversation.id, body, now().toISOString());
  // Without an action, or with "cards", the student asks for their cards.
  if (body.action !== undefined && body.action !== "cards") return refuse(400, "invalid_request");

  const saved = (await store.listBatches(conversation.id)).at(-1);
  const analysis = await store.latestAnalysis(conversation.id);
  const open = conversation.ended_at === null;
  const presented = conversation.presented_at !== null && analysis !== null && analysis.points.length > 0;
  // "Nothing fits your filters" is not the end. When the student has changed the analysis since
  // (other hours, another place) and confirmed it, the search runs again.
  const searchAgain = saved !== undefined && saved.cards.length === 0 && open && presented &&
    analysis.confirmed_at !== null && analysis.id !== saved.analysis_id;
  // Cards that were shown before are given back as they were. Claude is not asked again.
  if (saved && !searchAgain) return answer(await savedBatchView(store, saved));

  if (!open) return refuse(409, "ended");
  if (!presented) return refuse(409, "not_presented");
  // The cards rest on the analysis, so the student has to have said it is right.
  if (analysis.confirmed_at === null) return refuse(409, "not_confirmed");
  const batchNumber = (saved?.batch_number ?? 0) + 1;

  const since = new Date(now().getTime() - DAY).toISOString();
  if (await store.countBatchesSince(student.id, since) >= DAILY_BATCH_LIMIT) return refuse(429, "daily_limit");

  const programmes = await store.listProgrammes();
  let usage: ModelUsage | null = null;
  let model: string | null = null;

  // What the student ruled out, as tags to leave out. When Claude can't be reached the request
  // fails: a hard filter is never skipped quietly.
  let exclusions: Exclusion[] = [];
  if (analysis.avoid.length > 0) {
    const reply = await readExclusions(callModel, analysis.avoid);
    exclusions = checkExclusions(reply.answer, analysis.avoid);
    usage = addUsage(usage, reply.usage);
    model = reply.model;
  }

  const filters = filtersFor(analysis.practical_constraints, exclusions);
  const { candidates, removed } = selectCandidates(programmes, filters);
  const size = batchSize(candidates.length, 1);

  let cards: ReturnType<typeof checkCards>["cards"] = [];
  if (size > 0) {
    const reply = await chooseCards(callModel, { analysis, candidates, size, language: conversation.language });
    const checked = checkCards(reply.answer, candidates, analysis.points, size);
    usage = addUsage(usage, reply.usage);
    model = reply.model;
    cards = checked.cards;
    if (checked.dropped.length > 0) console.warn(`recommend: dropped from Claude's choice: ${checked.dropped.join(", ")}`);
    // Programmes fit, but nothing Claude gave holds up. Saving that as "nothing fits" would be
    // untrue, so nothing is saved and the student can ask again.
    if (cards.length === 0) throw new ModelError("failed", "No card in Claude's answer held up.");
  }

  let batch: SavedBatch;
  try {
    batch = await store.saveBatch({
      conversation_id: conversation.id,
      analysis_id: analysis.id,
      batch_number: batchNumber,
      filters: { ...filters, removed },
      total: programmes.length,
      candidates: candidates.length,
      model,
      usage,
    }, cards);
  } catch (error) {
    // Asked twice at the same moment: the other request saved its cards first. Those are shown.
    const other = (await store.listBatches(conversation.id)).at(-1);
    if (!other) throw error;
    return answer(batchView(other, programmes, analysis));
  }
  console.log(
    `recommend: batch ${batch.batch_number}, ${candidates.length} of ${programmes.length} programmes passed the ` +
      `filters, ${batch.cards.length} of ${size} cards`,
  );
  return answer(batchView(batch, programmes, analysis));
}

// A like or dislike on one card, or taking it back (reaction null). It also works after the
// conversation was closed: the student's opinion about a card they saw stays theirs to give.
async function react(store: Store, conversationId: string, body: Record<string, unknown>, at: string): Promise<Response> {
  const { card_id: cardId, reaction } = body;
  if (typeof cardId !== "string" || !UUID.test(cardId)) return refuse(400, "invalid_request");
  if (reaction !== "like" && reaction !== "dislike" && reaction !== null) return refuse(400, "invalid_request");
  const card = await store.setReaction(conversationId, cardId, reaction, at);
  // A card of another conversation gets the same answer as one that doesn't exist.
  if (!card) return refuse(404, "not_found");
  return Response.json({ ok: true, card: { id: card.id, reaction: card.reaction } }, { headers: corsHeaders });
}

// A saved batch with the programme rows and the student's own words looked up again.
async function savedBatchView(store: Store, batch: SavedBatch): Promise<BatchView> {
  const [programmes, analysis] = await Promise.all([
    store.listProgrammes(batch.cards.map((card) => card.programme_id)),
    batch.analysis_id ? store.getAnalysis(batch.analysis_id) : Promise.resolve(null),
  ]);
  return batchView(batch, programmes, analysis);
}

export function batchView(batch: SavedBatch, programmes: Programme[], analysis: Analysis | null): BatchView {
  const cards: CardView[] = [];
  for (const card of batch.cards) {
    const programme = programmes.find((row) => row.id === card.programme_id);
    if (!programme) continue; // the programme left the sheet since
    cards.push({
      id: card.id,
      position: card.position,
      reaction: card.reaction,
      closed: isClosed(programme),
      programme: {
        id: programme.id,
        name: programme.name,
        type: programme.type,
        host: programme.host,
        one_liner: programme.one_liner,
        description: programme.description,
        url: programme.url,
        main_field: programme.main_field,
        location: programme.location,
        location_details: programme.location_details,
        hours_per_week: programme.hours_per_week,
        duration: programme.duration,
        costs: programme.costs,
        costs_details: programme.costs_details,
        languages: programme.languages,
        deadline_status: programme.deadline_status,
        next_deadline: programme.next_deadline,
      },
      why: card.why.map((line) => ({
        text: line.text,
        point_id: line.point_id,
        quote: analysis?.points.find((point) => point.id === line.point_id)?.quote ?? null,
      })),
    });
  }
  return {
    id: batch.id,
    batch_number: batch.batch_number,
    created_at: batch.created_at,
    filters: batch.filters,
    total: batch.total,
    candidates: batch.candidates,
    cards,
  };
}

function addUsage(total: ModelUsage | null, next: ModelUsage): ModelUsage {
  if (!total) return { ...next };
  return {
    input_tokens: total.input_tokens + next.input_tokens,
    output_tokens: total.output_tokens + next.output_tokens,
    cache_read_tokens: total.cache_read_tokens + next.cache_read_tokens,
    cache_write_tokens: total.cache_write_tokens + next.cache_write_tokens,
    cost_usd: Math.round((total.cost_usd + next.cost_usd) * 1_000_000) / 1_000_000,
  };
}

function answer(batch: BatchView): Response {
  return Response.json({ ok: true, batch }, { headers: corsHeaders });
}

// `code` is what the website turns into a friendly message in the student's language.
function refuse(status: number, code: string): Response {
  return Response.json({ ok: false, code }, { status, headers: corsHeaders });
}
