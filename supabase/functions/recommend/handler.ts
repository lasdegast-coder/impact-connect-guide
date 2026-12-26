// The recommendation cards (steps 6 and 7): which programmes fit this student, and why.
//
// What happens when a student asks for their cards:
// 1. If this conversation already has cards, those are given back. Claude is not asked again.
//    Two exceptions. When nothing passed the filters and the student has changed and confirmed
//    the analysis since, the search runs again. And when the student asks for more
//    ({"action": "more"}), a next batch is made.
// 2. The hard filters, in code: language, place, hours, paid or unpaid, no minors or exchanges
//    for someone who doesn't study, and what the student ruled out. Claude only translates the student's "what I don't want" into tags. Which
//    programmes go out is decided here (_shared/recommendations.ts).
// 3. Everything the student was shown before in this conversation goes out too, liked or not.
//    A programme is shown once.
// 4. Claude chooses among the programmes that are left and writes why each one fits. From the
//    second batch on Claude also gets what the liked and disliked programmes were like (their
//    tags, never their names), as a signal for what to choose now, with the student's own reason
//    for a dislike when they gave one.
// 5. The choice is checked in code: only programmes that passed the filters and were not shown
//    before, each one once, and only why-lines that rest on a point of the analysis the student
//    confirmed. What doesn't hold up is dropped, never filled in.
// 6. The batch and its cards are saved together. The database checks the why-lines once more,
//    and refuses a programme that was shown before.
//
// Asking for more is refused with "not_answered" while a card has no like or dislike yet: the
// next batch is chosen with those answers. When everything that fits has been shown it gives
// "nothing_left". Nothing is made up to fill a batch. A next batch is made from the newest
// confirmed analysis, so a student who changed a practical point gets programmes that fit it.
//
// Everything on a card about the programme comes from the database row, never from Claude.
//
// The same function saves a like or dislike on a card ({"action": "react"}), and why a disliked
// card was not for the student ({"action": "reason"}). Those only write the student's answer on a
// card of their own conversation. Claude is not involved.

import type { Analysis } from "../_shared/analysis.ts";
import type { FindStudentId } from "../_shared/auth.ts";
import { type CallModel, ModelError, type ModelUsage } from "../_shared/claude.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { hasContactDetails } from "../_shared/contact_details.ts";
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
import type { BatchFilters, CardExtras, Language, Reaction, SavedBatch, Store } from "../_shared/store.ts";
import { chooseCards, readExclusions } from "./choose.ts";

export type RecommendDependencies = {
  findStudentId: FindStudentId;
  store: Store;
  callModel: CallModel;
  now?: () => Date;
};

// A fuse against cost and abuse: batches of cards for one student in the last 24 hours.
export const DAILY_BATCH_LIMIT = 10;
// A card says how many students saved the programme only from this many on, so nobody can be
// recognised from it. The database gives no smaller number either (public.programme_save_counts()).
export const SAVED_BY_MINIMUM = 5;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 24 * 60 * 60 * 1000;

// A card as the website gets it. The same shapes live in web/src/cards.ts.
export type CardView = {
  id: string;
  position: number;
  reaction: Reaction | null;
  dislike_reason: string | null; // why it was not for the student, in their own words
  closed: boolean; // closed for this year: the website marks it "for next year"
  programme: Pick<
    Programme,
    | "id" | "name" | "type" | "host" | "one_liner" | "description" | "url" | "main_field" | "other_fields" | "location"
    | "location_details" | "hours_per_week" | "duration" | "costs" | "costs_details" | "languages"
    | "deadline_status" | "next_deadline" | "deadline_details" | "topics" | "ways_of_contributing" | "skills"
    | "experience_level" | "good_fit_for"
  > & {
    who_can_join: string | null; // only once the team checked it in the sheet
    logo_path: string | null; // the file in the storage bucket "logos"
    saved_by: number | null; // how many students have it on their tracker, only from five on
    // The free text in the other language, translated at the sync. The website shows it to a
    // student who reads that language, marked as translated, with the original one click away.
    translation: { language: Language; texts: Record<string, unknown> } | null;
  };
  // `quote` is the student's own words the why-line rests on.
  why: { text: string; point_id: string; quote: string | null }[];
};

// The newest batch of a conversation, as the website gets it.
export type BatchView = {
  id: string;
  batch_number: number;
  created_at: string;
  filters: BatchFilters;
  total: number;
  candidates: number;
  cards: CardView[];
  earlier: CardView[]; // the cards of earlier batches, for the shortlist
  left: number; // programmes that passed the filters and were not shown yet
  // True when the student confirmed another version of the analysis since these cards were
  // chosen. `left` was counted with the old one then, so asking for more is worth a try.
  analysis_changed: boolean;
};

export async function handleRecommend(request: Request, dependencies: RecommendDependencies): Promise<Response> {
  try {
    return await handle(request, dependencies);
  } catch (error) {
    if (error instanceof ModelError) {
      // Claude couldn't answer. Nothing was saved, so the student can ask again.
      if (error.code === "busy") return refuse(503, "busy");
      if (error.code === "out_of_budget") return refuse(503, "out_of_budget");
      return refuse(502, "failed");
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
  if (body.action === "reason") return reason(store, conversation.id, body);
  // Without an action, or with "cards", the student asks for their cards. "more" asks for a
  // next batch.
  if (body.action !== undefined && body.action !== "cards" && body.action !== "more") return refuse(400, "invalid_request");

  const batches = await store.listBatches(conversation.id);
  const saved = batches.at(-1);
  const analysis = await store.latestAnalysis(conversation.id);
  const open = conversation.ended_at === null;
  const presented = conversation.presented_at !== null && analysis !== null && analysis.points.length > 0;
  // "Nothing fits your filters" is not the end. When the student has changed the analysis since
  // (other hours, another place) and confirmed it, the search runs again.
  const searchAgain = saved !== undefined && saved.cards.length === 0 && open && presented &&
    analysis.confirmed_at !== null && analysis.id !== saved.analysis_id;
  // "Show more" only means something once cards were shown. Before that it is the same as
  // asking for the cards.
  const more = body.action === "more" && saved !== undefined && saved.cards.length > 0;
  // Cards that were shown before are given back as they were. Claude is not asked again.
  if (saved && !searchAgain && !more) return answer(await conversationView(store, batches, analysis));

  if (!open) return refuse(409, "ended");
  if (!presented) return refuse(409, "not_presented");
  // The cards rest on the analysis, so the student has to have said it is right.
  if (analysis.confirmed_at === null) return refuse(409, "not_confirmed");
  const batchNumber = (saved?.batch_number ?? 0) + 1;
  // Everything the student was shown in this conversation so far.
  const earlier = batches.flatMap((batch) => batch.cards);
  // The next batch is chosen with the likes and dislikes, so every card needs one first.
  if (more && earlier.some((card) => card.reaction === null)) return refuse(409, "not_answered");

  const since = new Date(now().getTime() - DAY).toISOString();
  if (await store.countBatchesSince(student.id, since) >= DAILY_BATCH_LIMIT) return refuse(429, "daily_limit");

  const programmes = await store.listProgrammes();
  let usage: ModelUsage | null = null;
  let model: string | null = null;

  // What the student ruled out, as tags to leave out. When Claude can't be reached the request
  // fails: a hard filter is never skipped quietly.
  let exclusions: Exclusion[] = [];
  if (saved && saved.analysis_id === analysis.id) {
    // The same confirmed analysis as last time: what was read from it then still holds.
    exclusions = saved.filters.exclusions ?? [];
  } else if (analysis.avoid.length > 0) {
    const reply = await readExclusions(callModel, analysis.avoid);
    exclusions = checkExclusions(reply.answer, analysis.avoid);
    usage = addUsage(usage, reply.usage);
    model = reply.model;
  }

  const filters = filtersFor(analysis.practical_constraints, exclusions);
  const { candidates, removed } = selectCandidates(programmes, filters);
  // A programme is shown once in a conversation, whether the student liked it or not. So what
  // was shown before never reaches Claude, and can't pass the check on Claude's choice.
  const shown = new Set(earlier.map((card) => card.programme_id));
  const fresh = candidates.filter((programme) => !shown.has(programme.id));
  const seen = candidates.length - fresh.length;
  // Everything that fits has been shown. That is said honestly: nothing is saved, and Claude
  // is not asked to pad the list.
  if (more && fresh.length === 0) return refuse(409, "nothing_left");
  // The first cards a student sees can be eight. After that it is five at a time.
  const size = batchSize(fresh.length, earlier.length === 0 ? 1 : 2);
  const answered = (reaction: Reaction) =>
    programmes.filter((programme) => earlier.some((card) => card.programme_id === programme.id && card.reaction === reaction));
  // The student's own reasons for the dislikes, by programme.
  const reasons = new Map(
    earlier.filter((card) => card.reaction === "dislike" && card.dislike_reason).map((card) => [card.programme_id, card.dislike_reason!]),
  );

  let cards: ReturnType<typeof checkCards>["cards"] = [];
  if (size > 0) {
    const reply = await chooseCards(callModel, {
      analysis,
      candidates: fresh,
      size,
      language: conversation.language,
      liked: answered("like"),
      disliked: answered("dislike"),
      reasons,
    });
    const checked = checkCards(reply.answer, fresh, analysis.points, size);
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
      filters: { ...filters, removed, ...(seen > 0 ? { seen } : {}) },
      total: programmes.length,
      candidates: candidates.length,
      model,
      usage,
    }, cards);
  } catch (error) {
    // Asked twice at the same moment: the other request saved its cards first. Those are shown.
    const others = await store.listBatches(conversation.id);
    if (others.length <= batches.length) throw error;
    return answer(await conversationView(store, others, analysis));
  }
  console.log(
    `recommend: batch ${batch.batch_number}, ${candidates.length} of ${programmes.length} programmes passed the ` +
      `filters, ${seen} of them shown before, ${batch.cards.length} of ${size} cards`,
  );
  return answer(await conversationView(store, [...batches, batch], analysis));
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

// Why a disliked programme was not for the student, in their own words, or null to take it away.
// The next batch takes it into account. Contact details never go in.
export const MAX_REASON_LENGTH = 300;

async function reason(store: Store, conversationId: string, body: Record<string, unknown>): Promise<Response> {
  const { card_id: cardId } = body;
  if (typeof cardId !== "string" || !UUID.test(cardId)) return refuse(400, "invalid_request");
  if (body.reason !== null && typeof body.reason !== "string") return refuse(400, "invalid_request");
  const text = typeof body.reason === "string" ? body.reason.replace(/\s+/g, " ").trim() : "";
  if (text.length > MAX_REASON_LENGTH) return refuse(400, "invalid_request");
  if (hasContactDetails(text)) return refuse(400, "contact_details");
  const card = await store.setDislikeReason(conversationId, cardId, text === "" ? null : text);
  // Not this conversation's card, or not a dislike.
  if (!card) return refuse(404, "not_found");
  return Response.json(
    { ok: true, card: { id: card.id, reaction: card.reaction, dislike_reason: card.dislike_reason ?? null } },
    { headers: corsHeaders },
  );
}

// What the website gets for a conversation: its newest batch, and with it the cards of the
// earlier batches. The programme rows and the student's own words are looked up again, for
// every batch from the analysis it was made from. `latest` is the newest version of the
// student's analysis.
async function conversationView(store: Store, batches: SavedBatch[], latest: Analysis | null): Promise<BatchView> {
  const newest = batches[batches.length - 1];
  const analysisIds = [...new Set(batches.map((batch) => batch.analysis_id).filter((id): id is string => id !== null))];
  const programmeIds = batches.flatMap((batch) => batch.cards.map((card) => card.programme_id));
  const [programmes, analyses, extras] = await Promise.all([
    store.listProgrammes(programmeIds),
    Promise.all(analysisIds.map((id) => store.getAnalysis(id))),
    store.listCardExtras(programmeIds),
  ]);
  const analysisOf = (batch: SavedBatch) => analyses.find((analysis) => analysis?.id === batch.analysis_id) ?? null;
  return {
    ...batchView(newest, programmes, analysisOf(newest), extras),
    earlier: batches.slice(0, -1).flatMap((batch) => batchView(batch, programmes, analysisOf(batch), extras).cards),
    analysis_changed: latest !== null && latest.confirmed_at !== null && latest.id !== newest.analysis_id,
  };
}

export function batchView(
  batch: SavedBatch,
  programmes: Programme[],
  analysis: Analysis | null,
  extras: CardExtras = { translations: [], logos: [], savedBy: [] },
): BatchView {
  const cards: CardView[] = [];
  for (const card of batch.cards) {
    const programme = programmes.find((row) => row.id === card.programme_id);
    if (!programme) continue; // the programme left the sheet since
    const translation = extras.translations.find((row) => row.programme_id === programme.id);
    const savedBy = extras.savedBy.find((row) => row.programme_id === programme.id)?.students ?? 0;
    cards.push({
      id: card.id,
      position: card.position,
      reaction: card.reaction,
      dislike_reason: card.dislike_reason ?? null,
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
        other_fields: programme.other_fields,
        location: programme.location,
        location_details: programme.location_details,
        hours_per_week: programme.hours_per_week,
        duration: programme.duration,
        costs: programme.costs,
        costs_details: programme.costs_details,
        languages: programme.languages,
        deadline_status: programme.deadline_status,
        next_deadline: programme.next_deadline,
        // For "More about this programme" on the card.
        deadline_details: programme.deadline_details,
        topics: programme.topics,
        ways_of_contributing: programme.ways_of_contributing,
        skills: programme.skills,
        experience_level: programme.experience_level,
        good_fit_for: programme.good_fit_for,
        who_can_join: programme.who_can_join ?? null,
        logo_path: extras.logos.find((row) => row.programme_id === programme.id)?.path ?? null,
        saved_by: savedBy >= SAVED_BY_MINIMUM ? savedBy : null,
        translation: translation ? { language: translation.language, texts: translation.texts } : null,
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
    earlier: [],
    left: Math.max(0, batch.candidates - (batch.filters.seen ?? 0) - batch.cards.length),
    analysis_changed: false,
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
