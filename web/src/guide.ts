// What the website knows about a conversation with the guide, and the small pieces of logic the
// screens share. Nothing in this file talks to the network (that is api.ts and data.ts), so
// everything here can be tested directly.

import type { Language, TextKey } from "./i18n";

export type Route = "island" | "land" | "on_track";
export const ROUTES: Route[] = ["island", "land", "on_track"];

// The kinds of points in an analysis, in the order the analysis shows them. The same list lives
// in supabase/functions/_shared/analysis.ts, and a test checks that the two stay equal.
export const CATEGORIES = [
  "enjoy",
  "energy",
  "strengths",
  "experience",
  "sectors",
  "opportunity_type",
  "time",
  "practical",
  "avoid",
  "archetype",
  "doubt",
] as const;
export type Category = (typeof CATEGORIES)[number];

// The same limits as the server functions (a test checks this). The server enforces them. The
// website only uses them to warn before sending.
export const MAX_MESSAGE_LENGTH = 4_000;
export const MAX_CORRECTION_LENGTH = 500;
export const MAX_TALK_MESSAGE_LENGTH = 2_000;
// The website shows five steps: start, the questions, the analysis, the recommendations and
// the conversation with an adviser. The server counts nine. Its steps 3 to 5 (analysis, check,
// choice) are one step on the screen, and so are its steps 6 to 8.
export const LAST_STEP = 5;

export type Point = {
  id: string;
  category: Category;
  text: string; // the guide's sentence
  quote: string; // the student's literal words
  source: "message"; // since 26 December 2026 nothing from a CV becomes a point
  message_id: string | null;
  field: string | null;
  corrected_text: string | null; // the student's own version, when they corrected the point
  corrected_at: string | null;
};

export type Practical = {
  hours_per_week?: number;
  period?: string;
  languages?: string[];
  locations?: string[];
  paid?: "paid_only" | "unpaid_ok";
  study_level?: string;
  study_stage?: StudyStage;
};

// The search preferences as the student can set them by hand: what the programme search filters
// on, and when and what they study. Null or an empty list means: nothing said. The same values as
// on the server (supabase/functions/_shared/analysis.ts).
export type Preferences = {
  hours_per_week: number | null;
  languages: string[];
  locations: string[];
  paid: "paid_only" | "unpaid_ok" | null;
  period: string | null;
  study_level: string | null;
  study_stage: StudyStage | null;
};

export const PREFERENCE_LANGUAGES = ["Dutch", "English"] as const;
export const PREFERENCE_LOCATIONS = ["Utrecht", "Netherlands", "Online", "International"] as const;
export const STUDY_STAGES = ["bachelor", "master", "not_a_student"] as const;
export type StudyStage = (typeof STUDY_STAGES)[number];
export const MAX_HOURS_PER_WEEK = 80;
export const MAX_SHORT_TEXT_LENGTH = 120;

export function preferencesOf(practical: Practical): Preferences {
  return {
    hours_per_week: practical.hours_per_week ?? null,
    languages: practical.languages ?? [],
    locations: practical.locations ?? [],
    paid: practical.paid ?? null,
    period: practical.period ?? null,
    study_level: practical.study_level ?? null,
    study_stage: practical.study_stage ?? null,
  };
}

// A short text the student typed: trimmed, and empty means nothing said.
export function readShortText(text: string): string | null {
  const typed = text.trim();
  return typed === "" ? null : typed;
}

// What the student typed for the hours a week. Empty means no maximum (null), a whole number
// from 1 to 80 is that number, and anything else can't be used (undefined).
export function readHours(text: string): number | null | undefined {
  const typed = text.trim();
  if (typed === "") return null;
  if (!/^[0-9]+$/.test(typed)) return undefined;
  const hours = Number(typed);
  return hours >= 1 && hours <= MAX_HOURS_PER_WEEK ? hours : undefined;
}

export type Analysis = {
  id: string;
  conversation_id: string;
  version: number;
  route: Route;
  points: Point[];
  practical_constraints: Practical;
  avoid: string[];
  open_questions: string[];
  written_by: "guide" | "student";
  confirmed_at: string | null;
  created_at: string;
};

export type Conversation = {
  id: string;
  route: Route;
  language: Language;
  step: number; // 2 to 9
  presented_at: string | null;
  created_at: string;
  ended_at: string | null;
};

// cv: what was noted from a CV the student shared, one line each, to ask about. Not the CV itself.
export type ChatMessage = { id: string; role: "student" | "guide" | "cv"; text: string };

// A student's row. `team_may_read` and `study_end_year` are the two privacy choices (privacy.ts).
export type Student = {
  id: string;
  email: string;
  language: Language;
  consent_given_at: string | null;
  team_may_read: boolean;
  study_end_year: number | null;
};

// Reading the guide's answers -------------------------------------------------------------------------

// What arrives while the guide is writing.
export type Progress =
  | { type: "text"; delta: string } // the next piece of the message
  | { type: "reset" } // forget the text so far: the guide starts its message again
  | { type: "conversation"; conversation: Conversation } // a new conversation was opened
  | { type: "cv"; topics: string[] }; // a shared CV was read: what the guide will ask about

// How a request to the guide ended. `analysis` is left out when the request didn't touch it.
export type GuideResult =
  | { ok: true; text?: string | null; conversation?: Conversation; analysis?: Analysis | null }
  | { ok: false; code: string; conversation?: Conversation };

// The guide's answers arrive as lines of "data: {...}", separated by an empty line, and a line
// can be cut in two by the network. This glues the pieces together and hands over whole events.
export function eventReader(onEvent: (event: Record<string, unknown>) => void): (chunk: string) => void {
  let rest = "";
  return (chunk) => {
    rest += chunk;
    for (let end = rest.indexOf("\n\n"); end !== -1; end = rest.indexOf("\n\n")) {
      const block = rest.slice(0, end);
      rest = rest.slice(end + 2);
      for (const line of block.split("\n")) {
        if (!line.startsWith("data:")) continue;
        try {
          const event: unknown = JSON.parse(line.slice("data:".length));
          if (typeof event === "object" && event !== null && typeof (event as { type?: unknown }).type === "string") {
            onEvent(event as Record<string, unknown>);
          }
        } catch {
          // A line that isn't JSON is skipped. The final event decides how the request ended.
        }
      }
    }
  };
}

// Reads an answer of a server function to its end. Answers come either as one piece of JSON or
// as a stream of events. A stream that stops without a final event counts as a lost connection.
export async function readGuideResponse(
  response: Response,
  onProgress: (progress: Progress) => void = () => {},
): Promise<GuideResult> {
  const kind = response.headers.get("Content-Type") ?? "";
  if (!kind.startsWith("text/event-stream")) {
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (body?.ok === true) {
      return {
        ok: true,
        conversation: body.conversation as Conversation | undefined,
        ...("analysis" in body ? { analysis: body.analysis as Analysis | null } : {}),
      };
    }
    return { ok: false, code: typeof body?.code === "string" ? body.code : "failed" };
  }

  let result: GuideResult | undefined;
  const push = eventReader((event) => {
    if (event.type === "done") {
      result = {
        ok: true,
        text: typeof event.text === "string" ? event.text : null,
        conversation: event.conversation as Conversation | undefined,
        analysis: (event.analysis ?? null) as Analysis | null,
      };
    } else if (event.type === "error") {
      result = {
        ok: false,
        code: typeof event.code === "string" ? event.code : "failed",
        conversation: event.conversation as Conversation | undefined,
      };
    } else if (event.type === "text" && typeof event.delta === "string") {
      onProgress({ type: "text", delta: event.delta });
    } else if (event.type === "reset") {
      onProgress({ type: "reset" });
    } else if (event.type === "conversation" && event.conversation) {
      onProgress({ type: "conversation", conversation: event.conversation as Conversation });
    } else if (event.type === "cv" && Array.isArray(event.topics)) {
      onProgress({ type: "cv", topics: event.topics.filter((topic): topic is string => typeof topic === "string") });
    }
  });

  try {
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      push(decoder.decode(value, { stream: true }));
    }
    push(decoder.decode() + "\n\n");
  } catch {
    return result ?? { ok: false, code: "connection" };
  }
  return result ?? { ok: false, code: "connection" };
}

// Showing the analysis ---------------------------------------------------------------------------------

// The analysis grouped by kind of point, in the fixed order, without empty groups.
export function groupPoints(points: Point[]): { category: Category; points: Point[] }[] {
  return CATEGORIES.map((category) => ({ category, points: points.filter((point) => point.category === category) }))
    .filter((group) => group.points.length > 0);
}

// The guide ends most messages with a question. The screen shows it in bold, every time, so it is
// easy to find again: the question sentences at the end of the last paragraph, whether they stand
// on their own line or not. When the message ends with a list of questions (the practical points),
// the whole list is bold and not only its last line. A message that doesn't end with a question
// stays as it is.
export function splitQuestion(text: string): { before: string; question: string | null } {
  if (!text.trimEnd().endsWith("?")) return { before: text, question: null };
  const list = /(?:^|\n)((?:[-•*] [^\n]*(?:\n|$))+)$/.exec(text.trimEnd());
  if (list) {
    const from = text.trimEnd().length - list[1].length;
    return { before: text.slice(0, from), question: text.slice(from) };
  }
  const paragraph = text.lastIndexOf("\n\n");
  let start = paragraph === -1 ? 0 : paragraph + 2;
  // The question starts after the last sentence of the paragraph that is not a question.
  const statementEnd = /[.!:…]["'”’)]*\s+/g;
  const last = text.slice(start);
  let found: RegExpExecArray | null;
  let after = 0;
  while ((found = statementEnd.exec(last)) !== null) after = found.index + found[0].length;
  start += after;
  return { before: text.slice(0, start), question: text.slice(start) };
}

// The two kinds of practical point. The analysis screen shows them as one block.
export const PRACTICAL_CATEGORIES: Category[] = ["time", "practical"];

export function correctedCount(analysis: Analysis | null): number {
  return analysis ? analysis.points.filter((point) => point.corrected_text !== null).length : 0;
}

// Which screen belongs to a step -----------------------------------------------------------------------

export type Screen = "chat" | "analysis" | "choice" | "recommendations" | "talk";

export function screenForStep(step: number): Screen {
  if (step <= 2) return "chat";
  // Reading the analysis and changing a point (the server's steps 3 and 4) are one screen.
  if (step === 3 || step === 4) return "analysis";
  // Only shown when the guide reacted to a change, so the student can read that first.
  if (step === 5) return "choice";
  if (step >= 9) return "talk";
  return "recommendations"; // steps 6 to 8
}

// The step number shown in "Step 2 of 5". Before the conversation starts it is step 1.
export function shownStep(starting: boolean, step: number | undefined): number {
  if (starting) return 1;
  if (step === undefined) return 2;
  const screen = screenForStep(step);
  if (screen === "chat") return 2;
  if (screen === "analysis" || screen === "choice") return 3;
  if (screen === "recommendations") return 4;
  return LAST_STEP;
}

// Friendly texts for what can go wrong -----------------------------------------------------------------

const ERROR_TEXTS: Record<string, TextKey> = {
  not_signed_in: "errorSignedOut",
  too_long: "errorTooLong",
  daily_limit: "errorDailyLimit",
  conversation_limit: "errorConversationLimit",
  ended: "errorEnded",
  busy: "errorBusy",
  out_of_budget: "errorOutOfBudget", // trying again won't help, so there is no button for it
  connection: "errorConnection",
  contact_details: "errorContactDetails",
  nothing_to_share: "errorNothingToShare",
  delivery_failed: "errorDeliveryFailed",
  cv_not_read: "errorCvNotRead",
  cv_already_shared: "errorCvAlreadyShared",
  not_in_question_round: "errorNotInQuestionRound",
};

export function errorTextKey(code: string): TextKey {
  return ERROR_TEXTS[code] ?? "errorFailed";
}

// After these, asking the guide once more can help. After the others it can't (a limit, a
// message that is too long), so the website doesn't offer it.
export function canRetry(code: string): boolean {
  return code === "busy" || code === "connection" || code === "failed";
}

// After these the student's message was saved before Claude was asked (or may have been, when the
// connection dropped), so it stays in the conversation. After the others (a limit, a message that
// is too long) it was refused before it was saved, and goes back to the message box. When the
// budget for the AI is used up the message is saved, but trying again won't help.
export function messageKept(code: string): boolean {
  return canRetry(code) || code === "out_of_budget" || code === "not_configured";
}
