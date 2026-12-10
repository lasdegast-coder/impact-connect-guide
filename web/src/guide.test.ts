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
  errorTextKey,
  eventReader,
  groupPoints,
  MAX_CORRECTION_LENGTH,
  MAX_EXPERIENCE_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_TALK_MESSAGE_LENGTH,
  type Point,
  type Progress,
  readGuideResponse,
  screenForStep,
  shownStep,
  splitSuggestions,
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
      line({ type: "done", text: "Welkom!", conversation: { ...conversation, step: 3 }, analysis: null, experience_read: true });
    const result = await readGuideResponse(stream([all.slice(0, 57), all.slice(57)]), (event) => progress.push(event));
    expect(progress).toEqual([
      { type: "conversation", conversation },
      { type: "text", delta: "Even " },
      { type: "reset" },
      { type: "text", delta: "Welkom" },
    ]);
    expect(result).toEqual({ ok: true, text: "Welkom!", conversation: { ...conversation, step: 3 }, analysis: null, experienceRead: true });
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

describe("splitSuggestions", () => {
  it("turns the answers at the end of a message into buttons", () => {
    const text = "Dat klinkt als veldwerk. Wat gaf je de meeste energie?\n\n- Het veldwerk zelf.\n- Samenwerken met boeren.\n- De kaart maken.";
    expect(splitSuggestions(text)).toEqual({
      body: "Dat klinkt als veldwerk. Wat gaf je de meeste energie?",
      suggestions: ["Het veldwerk zelf.", "Samenwerken met boeren.", "De kaart maken."],
    });
  });

  it("leaves a message without answers as it is", () => {
    expect(splitSuggestions("Wat maakte dat moment goed?")).toEqual({ body: "Wat maakte dat moment goed?", suggestions: [] });
  });

  it("only takes the list at the very end, and only a real choice", () => {
    const listInTheMiddle = "Kort antwoord:\n- Ja, dat kan.\n- Nee, dat hoeft niet.\n\nWat wil je nu weten?";
    expect(splitSuggestions(listInTheMiddle).suggestions).toEqual([]);
    expect(splitSuggestions("Kies maar:\n- Alleen dit.").suggestions).toEqual([]);
    expect(splitSuggestions("- Een.\n- Twee.").suggestions).toEqual([]);
    expect(splitSuggestions("Te veel:\n- 1\n- 2\n- 3\n- 4\n- 5\n- 6\n- 7").suggestions).toEqual([]);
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
    expect([undefined, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((step) => shownStep(false, step))).toEqual([2, 2, 3, 4, 5, 6, 6, 6, 9, 9]);
  });
});

describe("screenForStep", () => {
  it("gives every step of the conversation its screen", () => {
    expect([2, 3, 4, 5, 6, 7, 8, 9].map(screenForStep)).toEqual([
      "chat",
      "analysis",
      "check",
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
    expect(errorTextKey("not_configured")).toBe("errorFailed");
    expect(errorTextKey("something_new")).toBe("errorFailed");
  });

  it("offer 'try again' only where that can help", () => {
    expect(["busy", "connection", "failed"].every(canRetry)).toBe(true);
    expect(["daily_limit", "too_long", "conversation_limit", "ended", "contact_details"].some(canRetry)).toBe(false);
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
    expect(numberIn(chatSource, "MAX_EXPERIENCE_LENGTH")).toBe(MAX_EXPERIENCE_LENGTH);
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
