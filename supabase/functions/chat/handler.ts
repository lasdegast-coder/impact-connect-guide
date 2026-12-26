// The chat function: everything the website asks of the guide.
//
//   start       a new conversation: route and language
//   message     the student says something, the guide answers
//   cv          the student shares their CV in the question round, the guide asks about it (cv.ts)
//   retry       the guide's answer failed, try that turn again
//   open        go to the analysis screen (step 3) or the check screen (step 4)
//   correct     the student rewrites one point of the analysis in their own words
//   confirm     the student confirms the analysis (step 5)
//   choose      "show my recommendations" (step 6) or "I still don't know where I stand" (step 9)
//
// start, message, cv, retry and confirm answer as a stream, so the guide's text appears while
// it is written. The others answer with JSON.
//
// Rules that are checked here, in code:
// - Only a signed-in student who agreed on the start screen gets in, and only to their own
//   conversations.
// - Limits: messages a day, conversations a day, messages in one conversation, text lengths.
//   These are fuses against cost and abuse. An ordinary student never reaches them.
// - The question round has no maximum: the guide offers the analysis when it has a real picture
//   of the student. There is no button that skips the conversation. On the island and land routes
//   the guide can't show the analysis on its own before the student has given ten answers
//   (MIN_ANSWERS_BEFORE_ANALYSIS in _shared/analysis.ts, checked in conversation.ts).
// - Nobody is left without their analysis: with the last message a conversation can take, the
//   website shows the analysis as it is, whatever the guide does.
// The analysis rules (literal quotes, no contact details) are in _shared/analysis.ts.

import {
  type Analysis,
  applyCorrection,
  applyPreferences,
  parsePreferences,
  MAX_CORRECTION_LENGTH,
  type Route,
  ROUTES,
} from "../_shared/analysis.ts";
import type { FindStudentId } from "../_shared/auth.ts";
import { type CallModel, ModelError } from "../_shared/claude.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { type Send, streamResponse } from "../_shared/sse.ts";
import type { Conversation, Language, Store, Student } from "../_shared/store.ts";
import { loadHistory, runGuideTurn, websiteNote } from "./conversation.ts";
import { cvNote, MAX_CV_LENGTH, readCv } from "./cv.ts";
import { languageName } from "./instructions.ts";

export type ChatDependencies = {
  findStudentId: FindStudentId;
  store: Store;
  callModel: CallModel;
  now?: () => Date;
};

// The limits. They are fuses against cost and abuse, not rules for the conversation: how long a
// conversation takes is up to the student. A day is the last 24 hours.
export const DAILY_MESSAGE_LIMIT = 60; // messages from one student
export const DAILY_REPLY_LIMIT = 200; // answers from Claude to one student (messages, retries, reactions)
export const DAILY_CONVERSATION_LIMIT = 5; // new conversations by one student
export const CONVERSATION_MESSAGE_LIMIT = 80; // messages from the student in one conversation
export const MAX_MESSAGE_LENGTH = 4_000;
const MAX_REQUEST_LENGTH = 100_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 24 * 60 * 60 * 1000;

type Context = {
  store: Store;
  callModel: CallModel;
  now: () => Date;
  student: Student;
  body: Record<string, unknown>;
};

export async function handleChat(request: Request, dependencies: ChatDependencies): Promise<Response> {
  try {
    return await handle(request, dependencies);
  } catch (error) {
    // Only the kind of problem goes to the log, never what the student wrote.
    console.error(`chat: ${error instanceof Error ? error.message : String(error)}`);
    return refuse(500, "failed");
  }
}

async function handle(request: Request, dependencies: ChatDependencies): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (request.method !== "POST") return refuse(405, "invalid_request");

  const studentId = await dependencies.findStudentId(request);
  if (!studentId) return refuse(401, "not_signed_in");

  const text = await request.text();
  if (text.length > MAX_REQUEST_LENGTH) return refuse(413, "too_long");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return refuse(400, "invalid_request");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return refuse(400, "invalid_request");

  const { store, callModel } = dependencies;
  const student = await store.getStudent(studentId);
  if (!student) return refuse(401, "not_signed_in");
  // The start screen records the consent. Without it nothing is stored or sent to Claude.
  if (!student.consent_given_at) return refuse(403, "no_consent");

  const context: Context = {
    store,
    callModel,
    now: dependencies.now ?? (() => new Date()),
    student,
    body: body as Record<string, unknown>,
  };
  switch (context.body.action) {
    case "start":
      return start(context);
    case "message":
      return message(context);
    case "cv":
      return cv(context);
    case "retry":
      return retry(context);
    case "open":
      return open(context);
    case "correct":
      return correct(context);
    case "preferences":
      return preferences(context);
    case "confirm":
      return confirm(context);
    case "choose":
      return choose(context);
    default:
      return refuse(400, "invalid_request");
  }
}


// The actions -----------------------------------------------------------------------------------------

async function start({ store, callModel, now, student, body }: Context): Promise<Response> {
  const route = ROUTES.find((known) => known === body.route);
  const language = (["nl", "en"] as const).find((known) => known === body.language);
  if (!route || !language) return refuse(400, "invalid_request");

  if (
    await store.countConversationsSince(student.id, dayAgo(now)) >= DAILY_CONVERSATION_LIMIT ||
    await overDailyLimit(store, student, now)
  ) {
    return refuse(429, "daily_limit");
  }

  return streamResponse(async (send) => {
    await store.endOpenConversations(student.id, now().toISOString());
    const conversation = await store.createConversation({ student_id: student.id, route, language });
    send({ type: "conversation", conversation });

    const note = firstNote(conversation);
    await store.addMessage({
      conversation_id: conversation.id,
      role: "note",
      text: note,
      blocks: websiteNote(note),
      step: conversation.step,
    });

    await guideTurn({ store, callModel, now, send, conversation });
  });
}

// The student shares their CV. Their browser read the text out of the file, or they pasted it, and they saw it. It is
// read here once (cv.ts) and not kept. What is kept is the list of things to ask about, as the one
// 'cv' message of this conversation: the student sees it, and the guide asks about it. It is not an
// answer and can never be quoted in the analysis. One CV per conversation, during the question round.
async function cv({ store, callModel, now, student, body }: Context): Promise<Response> {
  const text = cleanText(body.text);
  if (text === null || text === "") return refuse(400, "invalid_request");
  if (text.length > MAX_CV_LENGTH) return refuse(400, "too_long");
  const found = await ownConversation(store, student, body.conversation_id);
  if (found instanceof Response) return found;
  const conversation = found;
  if (conversation.step !== 2) return refuse(409, "not_in_question_round");
  if (await overDailyLimit(store, student, now)) return refuse(429, "daily_limit");
  const rows = await loadHistory(store, conversation);
  if (rows.some((row) => row.role === "cv")) return refuse(409, "cv_already_shared");

  return streamResponse(async (send) => {
    let read: Awaited<ReturnType<typeof readCv>>;
    try {
      read = await readCv(callModel, text, conversation.language);
    } catch (error) {
      if (!(error instanceof ModelError)) throw error;
      // Nothing was kept, so the student can try again.
      send({ type: "error", code: "cv_not_read", conversation });
      return;
    }
    await store.addMessage({
      conversation_id: conversation.id,
      role: "cv",
      text: read.topics.join("\n"),
      blocks: websiteNote(cvNote(read.topics)),
      step: conversation.step,
      // What reading the CV cost is kept with this message, so the cost per conversation is complete.
      model: read.model,
      usage: read.usage,
    });
    // The student sees the list straight away, while the guide writes.
    send({ type: "cv", topics: read.topics });
    await guideTurn({ store, callModel, now, send, conversation }, { cv_topics: read.topics });
  });
}

async function message({ store, callModel, now, student, body }: Context): Promise<Response> {
  const text = cleanText(body.text);
  if (text === null || text === "") return refuse(400, "invalid_request");
  if (text.length > MAX_MESSAGE_LENGTH) return refuse(400, "too_long");
  // The language the website is in now. It is left out by older pages, and then nothing changes.
  const language = (["nl", "en"] as const).find((known) => known === body.language);
  if (body.language !== undefined && !language) return refuse(400, "invalid_request");
  const found = await ownConversation(store, student, body.conversation_id);
  if (found instanceof Response) return found;
  let conversation = found;

  // The open question of the analysis this message answers, when the student clicked "Answer" next
  // to it. Only a question that is in the analysis counts, so nothing else reaches the guide this way.
  if (body.answering !== undefined && typeof body.answering !== "string") return refuse(400, "invalid_request");

  if (await overDailyLimit(store, student, now)) return refuse(429, "daily_limit");
  const rows = await loadHistory(store, conversation);
  const answersGiven = rows.filter((row) => row.role === "student").length + 1;
  if (answersGiven > CONVERSATION_MESSAGE_LIMIT) return refuse(429, "conversation_limit");
  const answering = typeof body.answering === "string"
    ? (await store.latestAnalysis(conversation.id))?.open_questions.find((question) => question === body.answering) ?? null
    : null;

  return streamResponse(async (send) => {
    // A new message always continues the conversation, also from the analysis or a later screen.
    if (conversation.step !== 2) conversation = await store.updateConversation(conversation.id, { step: 2 });
    if (answering !== null) {
      const note = `The student answers this open question of their analysis with the next message: "${answering}"`;
      await store.addMessage({
        conversation_id: conversation.id,
        role: "note",
        text: note,
        blocks: websiteNote(note),
        step: conversation.step,
      });
    }
    await store.addMessage({
      conversation_id: conversation.id,
      role: "student",
      text,
      blocks: [{ type: "text", text }],
      step: conversation.step,
    });

    // The student switched the website to another language: the guide continues in that language.
    // What was said before stays as it was written.
    if (language && language !== conversation.language) {
      conversation = await store.updateConversation(conversation.id, { language });
      const note = `The student switched the website to ${languageName(language)}. Write in ${languageName(language)} from this message on.`;
      await store.addMessage({
        conversation_id: conversation.id,
        role: "note",
        text: note,
        blocks: websiteNote(note),
        step: conversation.step,
      });
    }

    // This is the last message the conversation can take, and the analysis was never on screen.
    // The website shows it now as it is. That is decided here, in code, so it doesn't depend on
    // what the guide does next (or on Claude being reachable).
    if (answersGiven === CONVERSATION_MESSAGE_LIMIT && conversation.presented_at === null) {
      const analysis = await store.latestAnalysis(conversation.id);
      if (analysis && analysis.points.length > 0) {
        conversation = await store.updateConversation(conversation.id, { step: 3, presented_at: now().toISOString() });
      }
      await store.addMessage({
        conversation_id: conversation.id,
        role: "note",
        text: LAST_MESSAGE_NOTE,
        blocks: websiteNote(LAST_MESSAGE_NOTE),
        step: conversation.step,
      });
    }

    // There is no maximum on the number of answers below that fuse. The guide offers the analysis
    // when it has a real picture of the student.
    await guideTurn({ store, callModel, now, send, conversation });
  });
}

// What the guide is told with the last message a conversation can take.
export const LAST_MESSAGE_NOTE = "This was the last message this conversation can take: it has reached its limit. The " +
  "website now shows the analysis as it is. Don't ask a new question. Record what you still can from what the " +
  "student already said, call update_analysis with present set to true and put what is still missing in the open " +
  "questions. Then write the short message that goes with the analysis. Say in one sentence that this conversation " +
  "is full, and that they can start a new one or ask for a conversation with an adviser with the button at the top " +
  "of the page.";

async function retry({ store, callModel, now, student, body }: Context): Promise<Response> {
  const found = await ownConversation(store, student, body.conversation_id);
  if (found instanceof Response) return found;
  const conversation = found;
  if (await overDailyLimit(store, student, now)) return refuse(429, "daily_limit");

  const rows = await loadHistory(store, conversation);
  const last = rows.at(-1);
  const answered = last !== undefined && last.role === "guide" && last.text !== null;
  return streamResponse(async (send) => {
    if (answered) {
      // Nothing to try again: the last turn did finish.
      send({ type: "done", text: last.text, conversation, analysis: await store.latestAnalysis(conversation.id) });
      return;
    }
    if (rows.length === 0) {
      // The start itself broke off before anything was written.
      const note = firstNote(conversation);
      await store.addMessage({
        conversation_id: conversation.id,
        role: "note",
        text: note,
        blocks: websiteNote(note),
        step: conversation.step,
      });
    }
    await guideTurn({ store, callModel, now, send, conversation });
  });
}

async function open({ store, student, body }: Context): Promise<Response> {
  const step = body.screen === "analysis" ? 3 : body.screen === "check" ? 4 : null;
  if (step === null) return refuse(400, "invalid_request");
  const found = await ownConversation(store, student, body.conversation_id);
  if (found instanceof Response) return found;
  const analysis = await presentedAnalysis(store, found);
  if (analysis instanceof Response) return analysis;
  const conversation = await store.updateConversation(found.id, { step });
  return answer({ conversation, analysis });
}

async function correct({ store, now, student, body }: Context): Promise<Response> {
  const text = cleanText(body.text);
  if (text === null || typeof body.point_id !== "string") return refuse(400, "invalid_request");
  if (text.length > MAX_CORRECTION_LENGTH) return refuse(400, "too_long");
  const found = await ownConversation(store, student, body.conversation_id);
  if (found instanceof Response) return found;
  const current = await presentedAnalysis(store, found);
  if (current instanceof Response) return current;

  const corrected = applyCorrection(current, body.point_id, text, now());
  if ("problem" in corrected) {
    const code = { unknown_point: "not_found", empty: "invalid_request", too_long: "too_long" }[
      corrected.problem as string
    ] ?? corrected.problem;
    return refuse(code === "not_found" ? 404 : 400, code);
  }
  await loadHistory(store, found);
  // A correction is a new version, written by the student. The quote the point rested on stays.
  const analysis = await store.addAnalysis({
    ...corrected.draft,
    conversation_id: found.id,
    version: current.version + 1,
    route: found.route,
    written_by: "student",
    confirmed_at: null,
  });
  const before = current.points.find((point) => point.id === body.point_id)!;
  const note = `On the check screen the student corrected point ${before.id}. ` +
    `It read: "${before.corrected_text ?? before.text}". In the student's own words it now reads: "${text}". ` +
    "Their wording stays.";
  await store.addMessage({ conversation_id: found.id, role: "note", text: note, blocks: websiteNote(note), step: 4 });
  const conversation = await store.updateConversation(found.id, { step: 4 });
  return answer({ conversation, analysis });
}

async function confirm({ store, callModel, now, student, body }: Context): Promise<Response> {
  const found = await ownConversation(store, student, body.conversation_id);
  if (found instanceof Response) return found;
  const current = await presentedAnalysis(store, found);
  if (current instanceof Response) return current;
  if (await overDailyLimit(store, student, now)) return refuse(429, "daily_limit");

  return streamResponse(async (send) => {
    if (current.confirmed_at !== null) {
      // Confirmed before (a double click, or a reload): nothing more to do.
      const conversation = found.step === 5 ? found : await store.updateConversation(found.id, { step: 5 });
      send({ type: "done", text: null, conversation, analysis: current });
      return;
    }
    await loadHistory(store, found);
    const analysis = await store.confirmAnalysis(current.id, now().toISOString());
    const conversation = await store.updateConversation(found.id, { step: 5 });
    const corrections = analysis.points.filter((point) => point.corrected_text !== null).length;
    // The guide only reacts when the student changed something. Otherwise the screen says thanks.
    const reacts = analysis.written_by === "student";
    const note = reacts
      ? `The student confirmed the analysis on the check screen, after correcting ${corrections} of the ` +
        `${analysis.points.length} points (see the notes above). React now, as the instructions say: short ` +
        "thanks, and at most one question."
      : "The student confirmed the analysis on the check screen without changing anything.";
    await store.addMessage({ conversation_id: found.id, role: "note", text: note, blocks: websiteNote(note), step: 5 });
    if (!reacts) {
      send({ type: "done", text: null, conversation, analysis });
      return;
    }
    await guideTurn({ store, callModel, now, send, conversation, pointsLocked: true });
  });
}

async function choose({ store, student, body }: Context): Promise<Response> {
  const step = body.choice === "recommendations" ? 6 : body.choice === "unsure" ? 9 : null;
  if (step === null) return refuse(400, "invalid_request");
  const found = await ownConversation(store, student, body.conversation_id);
  if (found instanceof Response) return found;
  const analysis = await presentedAnalysis(store, found);
  if (analysis instanceof Response) return analysis;
  if (analysis.confirmed_at === null) return refuse(409, "not_confirmed");
  await loadHistory(store, found);
  const note = step === 6
    ? 'The student chose "Show my recommendations".'
    : 'The student chose "I still don\'t know where I stand". The website now offers a conversation with ' +
      "someone from Impact Connect.";
  await store.addMessage({ conversation_id: found.id, role: "note", text: note, blocks: websiteNote(note), step });
  const conversation = await store.updateConversation(found.id, { step });
  return answer({ conversation, analysis });
}


// Helpers ---------------------------------------------------------------------------------------------

// What the guide is told when a conversation starts.
function firstNote(conversation: Conversation): string {
  return [
    `A new conversation starts. Route chosen by the student: ${conversation.route.replace("_", " ")}. ` +
    `Website language: ${languageName(conversation.language)}.`,
    "Write your first message now.",
  ].join("\n");
}

// Runs the guide's turn inside a stream and ends it with a "done" event (or an "error" event when
// Claude couldn't answer: the student's message is saved by then, so the website can retry).
async function guideTurn(turn: Parameters<typeof runGuideTurn>[0], extra: Record<string, unknown> = {}): Promise<void> {
  const send: Send = turn.send;
  try {
    const outcome = await runGuideTurn(turn);
    send({ type: "done", text: outcome.text, conversation: outcome.conversation, analysis: outcome.analysis, ...extra });
  } catch (error) {
    if (!(error instanceof ModelError)) throw error;
    send({ type: "error", code: error.code, conversation: turn.conversation, ...extra });
  }
}

// The conversation with this id, if it belongs to this student and is still open.
async function ownConversation(store: Store, student: Student, id: unknown): Promise<Conversation | Response> {
  if (typeof id !== "string" || !UUID.test(id)) return refuse(400, "invalid_request");
  const conversation = await store.getConversation(id);
  // Someone else's conversation gets the same answer as one that doesn't exist.
  if (!conversation || conversation.student_id !== student.id) return refuse(404, "not_found");
  if (conversation.ended_at !== null) return refuse(409, "ended");
  return conversation;
}

// The latest analysis, once the guide has presented it and it holds at least one point.
// The student changes by hand what the programme search filters on: hours a week, language, place
// and paid or not. It is a new version of the analysis with the same points. The step stays where
// it is, and an analysis that was confirmed stays confirmed, because there is nothing new for the
// student to check: they set these values themself.
async function preferences({ store, student, body }: Context): Promise<Response> {
  const input = parsePreferences(body.preferences);
  if (input === null) return refuse(400, "invalid_request");
  const found = await ownConversation(store, student, body.conversation_id);
  if (found instanceof Response) return found;
  const current = await presentedAnalysis(store, found);
  if (current instanceof Response) return current;

  const { draft, changed } = applyPreferences(current, input);
  if (!changed) return answer({ conversation: found, analysis: current });
  // `written_by` says who last wrote the points. Those are untouched, so it stays as it was. That
  // the student set the preferences is recorded in the note below.
  const analysis = await store.addAnalysis({
    ...draft,
    conversation_id: found.id,
    version: current.version + 1,
    route: found.route,
    written_by: current.written_by,
    confirmed_at: current.confirmed_at,
  });
  const said = [
    input.hours_per_week === null ? "no maximum of hours a week" : `at most ${input.hours_per_week} hours a week`,
    input.languages.length === 0 ? "any language" : `language ${input.languages.join(" or ")}`,
    input.locations.length === 0 ? "any place" : `place ${input.locations.join(" or ")}`,
    input.paid === null ? "nothing about pay" : input.paid === "paid_only" ? "paid only" : "unpaid is fine too",
    ...(input.period === undefined ? [] : [input.period === null ? "no period" : `period: ${input.period}`]),
    ...(input.study_level === undefined ? [] : [input.study_level === null ? "nothing about their study" : `study: ${input.study_level}`]),
    ...(input.study_stage === undefined ? [] : [
      input.study_stage === null ? "not said whether they study" : input.study_stage === "not_a_student" ? "not a student" : `${input.study_stage} student`,
    ]),
  ].join(", ");
  const note = `On the website the student set their search preferences by hand: ${said}. ` +
    "These are their own choices. Leave them as they are unless the student says something new about them.";
  await store.addMessage({ conversation_id: found.id, role: "note", text: note, blocks: websiteNote(note), step: found.step });
  return answer({ conversation: found, analysis });
}

async function presentedAnalysis(store: Store, conversation: Conversation): Promise<Analysis | Response> {
  const analysis = await store.latestAnalysis(conversation.id);
  if (conversation.presented_at === null || !analysis || analysis.points.length === 0) {
    return refuse(409, "not_presented");
  }
  return analysis;
}

async function overDailyLimit(store: Store, student: Student, now: () => Date): Promise<boolean> {
  const since = dayAgo(now);
  return await store.countMessagesSince(student.id, "student", since) >= DAILY_MESSAGE_LIMIT ||
    await store.countMessagesSince(student.id, "guide", since) >= DAILY_REPLY_LIMIT;
}

function dayAgo(now: () => Date): string {
  return new Date(now().getTime() - DAY).toISOString();
}

// Text typed by the student: line endings made the same, invisible control characters removed.
function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  // deno-lint-ignore no-control-regex
  return value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
}

function answer(body: Record<string, unknown>): Response {
  return Response.json({ ok: true, ...body }, { headers: corsHeaders });
}

// `code` is what the website turns into a friendly message in the student's language.
function refuse(status: number, code: string): Response {
  return Response.json({ ok: false, code }, { status, headers: corsHeaders });
}

export type { Language, Route };
