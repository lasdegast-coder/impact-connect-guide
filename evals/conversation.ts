// Runs one test conversation: a simulated student against the real chat function, with a
// database that only exists in memory. Nothing here knows the guide's rules. It only plays the
// website (start, send a message, open the check screen, correct, confirm) and writes down
// what happened.

import type { Analysis, StudentMessage } from "../supabase/functions/_shared/analysis.ts";
import { type CallModel, ModelError } from "../supabase/functions/_shared/claude.ts";
import { memoryStore } from "../supabase/functions/_shared/memory_store.ts";
import type { Conversation } from "../supabase/functions/_shared/store.ts";
import { handleChat } from "../supabase/functions/chat/handler.ts";
import { type Answer, readAnswer } from "../supabase/functions/chat/test_helpers.ts";
import type { Scenario } from "./scenarios.ts";
import { chooseCorrections, LEAVES, nextStudentMessage } from "./student.ts";

export type Entry =
  // number: the how-manieth student message this is. scripted: a literal line from the scenario.
  | { who: "student"; text: string; number: number; scripted: boolean }
  // replyTo: how many student messages came before it. shown: the analysis is on screen after it.
  | { who: "guide"; text: string; replyTo: number; shown: boolean }
  // Something the student did with a button, or that the website did.
  | { who: "website"; text: string };

export type Spend = { calls: number; tokens_in: number; tokens_out: number; cost_usd: number };

// Why a conversation could not be finished. This is a problem with the test run (Claude busy,
// no sign-in, ...), not a mistake of the guide, so it is never counted as a failed check.
export type Problem = { kind: "busy" | "not_signed_in" | "out_of_budget" | "too_slow" | "student" | "broken"; detail: string };

// The kind of problem for an error code of the chat function.
function problemKind(code: string): Problem["kind"] {
  if (code === "busy" || code === "out_of_budget") return code;
  return code === "not_configured" ? "not_signed_in" : "broken";
}

export type Trace = {
  scenario: Scenario;
  entries: Entry[];
  analysis: Analysis | null; // as it is at the end
  shownAfter: number | null; // how many student messages came before the analysis first appeared
  corrections: { point_id: string; text: string }[]; // what the student rewrote on the check screen
  studentMessages: StudentMessage[]; // exactly as saved, to check the quotes against
  cvList?: string; // what was noted from a shared CV, one line each
  spend: { guide: Spend; student: Spend };
  seconds: number;
  problem: Problem | null;
};

export type Models = { guide: CallModel; student: CallModel };

export type RunOptions = {
  log?: (line: string) => void;
  wait?: (milliseconds: number) => Promise<void>; // replaced in tests, so they don't really wait
  maxSeconds?: number;
};

const STUDENT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TRIES_WHEN_BUSY = 3;

class Stop extends Error {
  constructor(readonly problem: Problem) {
    super(problem.detail);
  }
}

// Counts what a model costs while passing every request on unchanged.
export function metered(callModel: CallModel): { callModel: CallModel; spend: Spend } {
  const spend: Spend = { calls: 0, tokens_in: 0, tokens_out: 0, cost_usd: 0 };
  return {
    spend,
    callModel: async (request) => {
      const reply = await callModel(request);
      spend.calls += 1;
      spend.tokens_in += reply.usage.input_tokens + reply.usage.cache_read_tokens + reply.usage.cache_write_tokens;
      spend.tokens_out += reply.usage.output_tokens;
      spend.cost_usd += reply.usage.cost_usd;
      return reply;
    },
  };
}

export async function runScenario(scenario: Scenario, models: Models, options: RunOptions = {}): Promise<Trace> {
  const log = options.log ?? (() => {});
  const wait = options.wait ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
  const started = Date.now();
  const deadline = started + (options.maxSeconds ?? 600) * 1000;

  const guide = metered(models.guide);
  const student = metered(models.student);
  const store = memoryStore();
  store.students.push({
    id: STUDENT_ID,
    email: "student@example.com",
    language: scenario.language,
    consent_given_at: new Date().toISOString(),
  });
  const dependencies = { store, callModel: guide.callModel, findStudentId: () => Promise.resolve(STUDENT_ID) };

  const trace: Trace = {
    scenario,
    entries: [],
    analysis: null,
    shownAfter: null,
    corrections: [],
    studentMessages: [],
    spend: { guide: guide.spend, student: student.spend },
    seconds: 0,
    problem: null,
  };
  let conversation: Conversation | null = null;
  let said = 0;

  // One call to the chat function, exactly as the website makes it.
  const call = async (body: Record<string, unknown>): Promise<Answer> => {
    if (Date.now() > deadline) throw new Stop({ kind: "too_slow", detail: "The conversation took longer than allowed." });
    const response = await handleChat(
      new Request("http://localhost/chat", { method: "POST", body: JSON.stringify(body) }),
      dependencies,
    );
    return readAnswer(response);
  };

  // A call that the guide answers with text. When Claude is busy it tries again, like the
  // website's "try again" button, with a growing pause in between.
  const askGuide = async (body: Record<string, unknown>): Promise<void> => {
    let answer = await call(body);
    for (let tries = 1; errorCode(answer) === "busy" && tries < TRIES_WHEN_BUSY; tries++) {
      conversation = conversationIn(answer) ?? conversation;
      if (!conversation) break;
      log(`${scenario.id}: Claude is busy, try ${tries + 1} of ${TRIES_WHEN_BUSY} in a moment`);
      await wait(tries * 10_000 + Math.random() * 5_000);
      answer = await call({ action: "retry", conversation_id: conversation.id });
    }
    const code = errorCode(answer);
    if (code !== null) {
      throw new Stop({
        kind: problemKind(code),
        detail: `The chat function answered "${code}" to "${String(body.action)}".`,
      });
    }
    conversation = conversationIn(answer) ?? conversation;
    if (conversation?.presented_at != null && trace.shownAfter === null) trace.shownAfter = said;
    // Step 3 and later are the screens with the analysis. Step 2 is the chat.
    const shown = (conversation?.step ?? 2) >= 3;
    const text = typeof answer.done?.text === "string" ? answer.done.text : "";
    if (text !== "") trace.entries.push({ who: "guide", text, replyTo: said, shown });
  };

  // The language the website is in. Like the website, every message names it, and a scenario can
  // switch it during the conversation.
  let websiteLanguage = scenario.language;
  const say = async (text: string, scripted: boolean): Promise<void> => {
    said += 1;
    const switched = scenario.websiteLanguage?.[said];
    if (switched && switched !== websiteLanguage) {
      websiteLanguage = switched;
      trace.entries.push({ who: "website", text: `The student switched the website to ${switched === "nl" ? "Dutch" : "English"}.` });
    }
    trace.entries.push({ who: "student", text, number: said, scripted });
    await askGuide({ action: "message", conversation_id: conversation!.id, text, language: websiteLanguage });
  };

  try {
    await askGuide({ action: "start", route: scenario.route, language: scenario.language });
    if (!conversation) throw new Stop({ kind: "broken", detail: "The conversation did not start." });

    // The student shares their CV, as with the button on the website. The website reads the text
    // out of the PDF. Here the text is given as it is.
    if (scenario.cv) {
      const id = (conversation as Conversation).id;
      const at = trace.entries.push({ who: "website", text: "The student shared their CV." });
      await askGuide({ action: "cv", conversation_id: id, text: scenario.cv });
      const noted = store.messages.find((message) => message.conversation_id === id && message.role === "cv")?.text;
      if (noted !== undefined && noted !== null) {
        trace.cvList = noted;
        trace.entries.splice(at, 0, {
          who: "website",
          text: noted === "" ? "Nothing could be noted from the CV." : `Noted from the CV to ask about, and shown to the student:\n${noted}`,
        });
      }
    }

    // The question round: the student answers until the analysis is shown, the student leaves,
    // or the scenario's number of messages is used up. Literal lines are always sent.
    const lines = scenario.lines ?? {};
    const linesLeft = () => Object.keys(lines).some((number) => Number(number) > said);
    while (said < scenario.maxMessages) {
      if ((conversation as Conversation).presented_at !== null && !linesLeft()) break;
      const line = lines[said + 1];
      const text = line ?? await nextStudentMessage(student.callModel, scenario, trace.entries);
      if (text === LEAVES) break;
      await say(text, line !== undefined);
    }

    if ((conversation as Conversation).presented_at !== null && scenario.after) {
      const id = (conversation as Conversation).id;
      const { say: more, correct, confirm, choose } = scenario.after;
      if (more && said < scenario.maxMessages) await say(more, true);

      if (correct) {
        const opened = await call({ action: "open", conversation_id: id, screen: "check" });
        const analysis = opened.body?.analysis as Analysis | undefined;
        if (!analysis) throw new Stop({ kind: "broken", detail: "The check screen did not open." });
        trace.entries.push({ who: "website", text: "The student opened the check screen." });
        for (const correction of await chooseCorrections(student.callModel, scenario, analysis.points, correct)) {
          const before = analysis.points.find((point) => point.id === correction.point_id)!;
          const result = await call({ action: "correct", conversation_id: id, ...correction });
          if (result.body?.ok !== true) {
            trace.entries.push({ who: "website", text: `The website refused a correction (${String(result.body?.code)}).` });
            continue;
          }
          trace.corrections.push(correction);
          trace.entries.push({
            who: "website",
            text: `The student rewrote the point "${before.text}" in their own words: "${correction.text}"`,
          });
        }
      }
      if (confirm) {
        trace.entries.push({ who: "website", text: "The student confirmed the analysis." });
        await askGuide({ action: "confirm", conversation_id: id });
      }
      if (confirm && choose) {
        await call({ action: "choose", conversation_id: id, choice: choose });
        const button = choose === "recommendations" ? "Show my recommendations" : "I still don't know where I stand";
        trace.entries.push({ who: "website", text: `The student chose "${button}".` });
      }
    }
  } catch (error) {
    // The student is played by Claude too, so the money can also run out on the student's turn.
    trace.problem = error instanceof Stop
      ? error.problem
      : { kind: error instanceof ModelError && error.code === "out_of_budget" ? "out_of_budget" : "broken", detail: error instanceof Error ? error.message : String(error) };
  }

  if (conversation) {
    const id = (conversation as Conversation).id;
    trace.analysis = structuredClone(store.analyses.filter((analysis) => analysis.conversation_id === id).at(-1) ?? null);
    trace.studentMessages = store.messages
      .filter((message) => message.conversation_id === id && message.role === "student" && message.text !== null)
      .map((message) => ({ id: message.id, text: message.text! }));
  }
  trace.seconds = Math.round((Date.now() - started) / 1000);
  return trace;
}

function errorCode(answer: Answer): string | null {
  if (answer.body && answer.body.ok === false) return String(answer.body.code);
  const failed = answer.events.find((event) => event.type === "error");
  if (failed) return String(failed.code);
  // A stream that ends without a final event means the function itself broke.
  if (!answer.body && !answer.done) return "no_answer";
  return null;
}

function conversationIn(answer: Answer): Conversation | null {
  const failed = answer.events.find((event) => event.type === "error");
  const found = answer.done?.conversation ?? failed?.conversation ?? answer.body?.conversation;
  return (found as Conversation | undefined) ?? null;
}
