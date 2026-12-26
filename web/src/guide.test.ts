import { describe, expect, it } from "vitest";
// The server functions' source, read as text, to check that the website agrees with them.
import analysisSource from "../../supabase/functions/_shared/analysis.ts?raw";
import sseSource from "../../supabase/functions/_shared/sse.ts?raw";
import chatSource from "../../supabase/functions/chat/handler.ts?raw";
import talkSource from "../../supabase/functions/talk-request/handler.ts?raw";
import {
  type Analysis,
  canRetry,
  CATEGORIES,
  correctedCount,
  splitQuestion,
  errorTextKey,
  eventReader,
  groupPoints,
  MAX_CORRECTION_LENGTH,
  MAX_HOURS_PER_WEEK,
  MAX_SHORT_TEXT_LENGTH,
  PREFERENCE_LANGUAGES,
  PREFERENCE_LOCATIONS,
  preferencesOf,
  readHours,
  readShortText,
  STUDY_STAGES,
  MAX_MESSAGE_LENGTH,
  MAX_TALK_MESSAGE_LENGTH,
  type Point,
  type Progress,
  readGuideResponse,
  screenForStep,
  shownStep,
} from "./guide";
import { TEXTS } from "./i18n";

function point(id: string, category: Point["category"], corrected: string | null = null): Point {
  return { id, category, text: `Point ${id}`, quote: "words", source: "message", message_id: "m1", field: null, corrected_text: corrected, corrected_at: corrected ? "2026-12-10T10:00:00Z" : null };
}

const conversation = { id: "c1", route: "island" as const, language: "nl" as const, step: 2, presented_at: null, created_at: "", ended_at: null };

// A stream as the chat function sends it, cut into the given pieces.
function stream(pieces: string[], options: { breakOff?: boolean } = {}): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const piece of pieces) controller.enqueue(encoder.encode(piece));
      if (options.breakOff) controller.error(new Error("connection lost"));
      else controller.close();
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
}

const line = (event: unknown) => `data: ${JSON.stringify(event)}\n\n`;

describe("eventReader", () => {
  it("hands over whole events, also when the network cuts one in two", () => {
    const seen: unknown[] = [];
    const push = eventReader((event) => seen.push(event));
    const text = line({ type: "text", delta: "Hoi" }) + line({ type: "reset" });
    push(text.slice(0, 10));
    expect(seen).toEqual([]);
    push(text.slice(10, 40));
    push(text.slice(40));
    expect(seen).toEqual([{ type: "text", delta: "Hoi" }, { type: "reset" }]);
  });

  it("skips lines that are not events", () => {
    const seen: unknown[] = [];
    const push = eventReader((event) => seen.push(event));
    push(": keep-alive\n\ndata: not json\n\ndata: 12\n\n" + line({ type: "reset" }));
    expect(seen).toEqual([{ type: "reset" }]);
  });
});

describe("readGuideResponse", () => {
  it("passes the guide's text on piece by piece and ends with the finished message", async () => {
    const progress: Progress[] = [];
    const all = line({ type: "conversation", conversation }) +
      line({ type: "text", delta: "Even " }) +
      line({ type: "reset" }) +
      line({ type: "text", delta: "Welkom" }) +
      line({ type: "done", text: "Welkom!", conversation: { ...conversation, step: 3 }, analysis: null });
    const result = await readGuideResponse(stream([all.slice(0, 57), all.slice(57)]), (event) => progress.push(event));
    expect(progress).toEqual([
      { type: "conversation", conversation },
      { type: "text", delta: "Even " },
      { type: "reset" },
      { type: "text", delta: "Welkom" },
    ]);
    expect(result).toEqual({ ok: true, text: "Welkom!", conversation: { ...conversation, step: 3 }, analysis: null });
  });

  it("reads letters with accents and emoji that are cut in two by the network", async () => {
    const bytes = new TextEncoder().encode(line({ type: "text", delta: "één 🙂" }) + line({ type: "done", text: "één 🙂", conversation }));
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let index = 0; index < bytes.length; index += 3) controller.enqueue(bytes.slice(index, index + 3));
        controller.close();
      },
    });
    const progress: Progress[] = [];
    const result = await readGuideResponse(new Response(body, { headers: { "Content-Type": "text/event-stream" } }), (event) => progress.push(event));
    expect(progress).toEqual([{ type: "text", delta: "één 🙂" }]);
    expect(result).toMatchObject({ ok: true, text: "één 🙂" });
  });

  it("reports the server's error code", async () => {
    const result = await readGuideResponse(stream([line({ type: "text", delta: "Ik" }), line({ type: "error", code: "busy", conversation })]));
    expect(result).toEqual({ ok: false, code: "busy", conversation });
  });

  it("counts a stream that stops without an ending as a lost connection", async () => {
    expect(await readGuideResponse(stream([line({ type: "text", delta: "Ik" })]))).toEqual({ ok: false, code: "connection" });
    expect(await readGuideResponse(stream([line({ type: "text", delta: "Ik" })], { breakOff: true }))).toEqual({ ok: false, code: "connection" });
  });

  it("reads plain JSON answers", async () => {
    const analysis = { id: "a1" } as Analysis;
    expect(await readGuideResponse(Response.json({ ok: true, conversation, analysis }))).toEqual({ ok: true, conversation, analysis });
    // "open" and "choose" don't touch the analysis, so the answer leaves it out.
    expect("analysis" in (await readGuideResponse(Response.json({ ok: true, conversation })))).toBe(false);
    expect(await readGuideResponse(Response.json({ ok: false, code: "daily_limit" }, { status: 429 }))).toEqual({ ok: false, code: "daily_limit" });
    expect(await readGuideResponse(new Response("Bad gateway", { status: 502 }))).toEqual({ ok: false, code: "failed" });
  });
});

describe("the analysis", () => {
  it("groups points by kind in the fixed order and leaves out empty kinds", () => {
    const groups = groupPoints([point("1", "avoid"), point("2", "energy"), point("3", "avoid"), point("4", "enjoy")]);
    expect(groups.map((group) => [group.category, group.points.map((item) => item.id)])).toEqual([
      ["enjoy", ["4"]],
      ["energy", ["2"]],
      ["avoid", ["1", "3"]],
    ]);
  });

  it("counts the points the student corrected", () => {
    expect(correctedCount(null)).toBe(0);
    expect(correctedCount({ points: [point("1", "time", "12 uur"), point("2", "energy")] } as Analysis)).toBe(1);
  });

  it("has a Dutch and an English name for every kind of point", () => {
    for (const category of CATEGORIES) {
      const key = `category${category.split("_").map((part) => part[0].toUpperCase() + part.slice(1)).join("")}`;
      expect(TEXTS.nl, key).toHaveProperty(key);
      expect(TEXTS.en, key).toHaveProperty(key);
    }
  });
});

describe("shownStep", () => {
  it("is step 1 until the conversation has started, whatever the old conversation says", () => {
    expect(shownStep(true, undefined)).toBe(1);
    expect(shownStep(true, 5)).toBe(1);
  });

  it("follows the conversation, with one number for the screens that share a step", () => {
    expect([undefined, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((step) => shownStep(false, step))).toEqual([2, 2, 3, 3, 3, 4, 4, 4, 5, 5]);
  });
});

describe("screenForStep", () => {
  it("gives every step of the conversation its screen", () => {
    expect([2, 3, 4, 5, 6, 7, 8, 9].map(screenForStep)).toEqual([
      "chat",
      "analysis",
      "analysis",
      "choice",
      "recommendations",
      "recommendations",
      "recommendations",
      "talk",
    ]);
  });
});

describe("errors", () => {
  it("have a friendly text for every code, and a general one for unknown codes", () => {
    expect(errorTextKey("daily_limit")).toBe("errorDailyLimit");
    expect(errorTextKey("busy")).toBe("errorBusy");
    expect(errorTextKey("out_of_budget")).toBe("errorOutOfBudget");
    expect(errorTextKey("not_configured")).toBe("errorFailed");
    expect(errorTextKey("something_new")).toBe("errorFailed");
  });

  it("offer 'try again' only where that can help", () => {
    expect(["busy", "connection", "failed"].every(canRetry)).toBe(true);
    // Trying again doesn't help when the budget for the AI is used up.
    expect(["daily_limit", "too_long", "conversation_limit", "ended", "contact_details", "out_of_budget"].some(canRetry)).toBe(false);
  });
});

// The website and the server functions are separate programs that must agree on a few things.
describe("the website and the server functions", () => {
  const numberIn = (source: string, name: string) => Number(new RegExp(`${name} = ([0-9_]+)`).exec(source)?.[1].replaceAll("_", ""));

  it("use the same kinds of points, in the same order", () => {
    const list = /export const CATEGORIES = \[([^\]]+)\]/.exec(analysisSource)?.[1] ?? "";
    expect(list.match(/"[a-z_]+"/g)?.map((name) => name.slice(1, -1))).toEqual([...CATEGORIES]);
  });

  it("use the same limits", () => {
    expect(numberIn(chatSource, "MAX_MESSAGE_LENGTH")).toBe(MAX_MESSAGE_LENGTH);
    expect(numberIn(analysisSource, "MAX_CORRECTION_LENGTH")).toBe(MAX_CORRECTION_LENGTH);
    expect(numberIn(talkSource, "MAX_TALK_MESSAGE_LENGTH")).toBe(MAX_TALK_MESSAGE_LENGTH);
  });

  it("know every error code the chat and talk-request functions can answer with", () => {
    const codes = new Set<string>();
    for (const source of [chatSource, talkSource, sseSource]) {
      for (const match of source.matchAll(/(?:refuse\([0-9]+, |code: )"([a-z_]+)"/g)) codes.add(match[1]);
    }
    expect(codes.size).toBeGreaterThan(8);
    // Codes that mean "our side is broken" share the general text. Every other code has its own,
    // or can't be caused by the website's own screens.
    const general = ["failed", "not_configured", "invalid_request", "no_consent", "not_found", "not_presented", "not_confirmed"];
    for (const code of codes) {
      if (general.includes(code)) expect(errorTextKey(code), code).toBe("errorFailed");
      else expect(errorTextKey(code), code).not.toBe("errorFailed");
    }
  });
});

describe("the closing question of a guide message", () => {
  it("is the last paragraph when that ends with a question mark", () => {
    expect(splitQuestion("You liked explaining.\n\nWhat made that one the best?")).toEqual({
      before: "You liked explaining.\n\n",
      question: "What made that one the best?",
    });
  });

  it("keeps everything before it, also other paragraphs", () => {
    const { before, question } = splitQuestion("One.\n\nTwo?\n\nThree? ");
    expect(before).toBe("One.\n\nTwo?\n\n");
    expect(question).toBe("Three? ");
  });

  it("is bold in a message of one paragraph too, from the end of the last statement", () => {
    expect(splitQuestion("What were you doing?")).toEqual({ before: "", question: "What were you doing?" });
    expect(splitQuestion("That sounds good. What were you doing? And why?")).toEqual({
      before: "That sounds good. ",
      question: "What were you doing? And why?",
    });
    expect(splitQuestion("Thanks!\n\nI see. Which part did you like most?")).toEqual({
      before: "Thanks!\n\nI see. ",
      question: "Which part did you like most?",
    });
  });

  it("is the whole list when the message ends with a list of questions", () => {
    expect(splitQuestion("Good to know. A few practical things:\n\n- How many hours do you have?\n- Does it have to be paid?")).toEqual({
      before: "Good to know. A few practical things:\n\n",
      question: "- How many hours do you have?\n- Does it have to be paid?",
    });
  });

  it("is only the question after a list, when the list itself is not the question", () => {
    expect(splitQuestion("You named:\n- nature\n- people\n\nWhich one first?")).toEqual({
      before: "You named:\n- nature\n- people\n\n",
      question: "Which one first?",
    });
  });

  it("leaves a message that does not end with a question as it is", () => {
    expect(splitQuestion("A question?\n\nAnd then a statement.")).toEqual({ before: "A question?\n\nAnd then a statement.", question: null });
  });
});

describe("search preferences set by hand", () => {
  it("offers the same values as the server accepts", () => {
    const listIn = (name: string) =>
      (new RegExp(`export const ${name} = \\[([^\\]]+)\\]`).exec(analysisSource)?.[1] ?? "")
        .split(",")
        .map((item) => item.trim().replace(/"/g, ""));
    expect(listIn("PRACTICAL_LANGUAGES")).toEqual([...PREFERENCE_LANGUAGES]);
    expect(listIn("PRACTICAL_LOCATIONS")).toEqual([...PREFERENCE_LOCATIONS]);
    expect(listIn("STUDY_STAGES")).toEqual([...STUDY_STAGES]);
    expect(Number(/MAX_SHORT_TEXT_LENGTH = ([0-9]+)/.exec(analysisSource)?.[1])).toBe(MAX_SHORT_TEXT_LENGTH);
    expect(Number(/MAX_HOURS_PER_WEEK = ([0-9]+)/.exec(analysisSource)?.[1])).toBe(MAX_HOURS_PER_WEEK);
  });

  it("reads the hours a week: empty is no maximum, a whole number from 1 to 80 counts", () => {
    expect(readHours("")).toBeNull();
    expect(readHours("  ")).toBeNull();
    expect(readHours(" 12 ")).toBe(12);
    expect(readHours("80")).toBe(80);
    for (const typed of ["0", "81", "2.5", "2,5", "twaalf", "-3", "1e1"]) expect(readHours(typed)).toBeUndefined();
  });

  it("starts the form from what the analysis holds", () => {
    const nothing = { period: null, study_level: null, study_stage: null };
    expect(preferencesOf({})).toEqual({ hours_per_week: null, languages: [], locations: [], paid: null, ...nothing });
    expect(preferencesOf({ hours_per_week: 8, languages: ["Dutch"], locations: ["Utrecht"], paid: "paid_only", period: "zomer", study_stage: "master" }))
      .toEqual({
        hours_per_week: 8,
        languages: ["Dutch"],
        locations: ["Utrecht"],
        paid: "paid_only",
        period: "zomer",
        study_level: null,
        study_stage: "master",
      });
    expect(readShortText("  vanaf februari ")).toBe("vanaf februari");
    expect(readShortText("   ")).toBeNull();
  });
});
