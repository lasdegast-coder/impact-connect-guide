import { describe, expect, it } from "vitest";
import recommendSource from "../../supabase/functions/recommend/handler.ts?raw";
import rulesSource from "../../supabase/functions/_shared/recommendations.ts?raw";
import vocabularySource from "../../supabase/functions/sync/vocabulary.ts?raw";
import {
  aboutText,
  type Batch,
  type Card,
  cardsErrorKey,
  COSTS_TEXTS,
  deadlineText,
  FILTER_NAMES,
  hasFilters,
  hoursText,
  LANGUAGE_TEXTS,
  LONG_TEXT,
  nextOpen,
  PLACE_TEXTS,
  readCardsAnswer,
  readReactionAnswer,
  safeLink,
  shortened,
  swipeReaction,
  swipeThreshold,
  TYPE_TEXTS,
  withReaction,
} from "./cards";
import { TEXTS } from "./i18n";

// The quoted values of one list in a source file of the server functions.
function listIn(source: string, name: string): string[] {
  const list = new RegExp(`export const ${name}[^=]*= [\\[{]([^\\]}]*)[\\]}]`).exec(source)?.[1] ?? "";
  return (list.match(/"[^"]+"/g) ?? []).map((value) => value.slice(1, -1));
}

const filters: Batch["filters"] = {
  languages: [],
  locations: [],
  hours_per_week: null,
  paid_only: false,
  exclusions: [],
  removed: { language: 0, location: 0, hours: 0, paid: 0, avoid: 0 },
};

describe("the website and the programmes database", () => {
  it("has a text for every type, cost and place the sheet can hold", () => {
    expect(listIn(vocabularySource, "TYPES").length).toBe(10);
    expect(Object.keys(TYPE_TEXTS).sort()).toEqual(listIn(vocabularySource, "TYPES").sort());
    expect(Object.keys(COSTS_TEXTS).sort()).toEqual(listIn(vocabularySource, "COSTS").sort());
    expect(Object.keys(PLACE_TEXTS).sort()).toEqual(listIn(vocabularySource, "LOCATIONS").sort());
    for (const key of [...Object.values(TYPE_TEXTS), ...Object.values(COSTS_TEXTS), ...Object.values(PLACE_TEXTS), ...Object.values(LANGUAGE_TEXTS)]) {
      expect(TEXTS.nl[key], key).toBeTruthy();
    }
  });

  it("knows the same hard filters as the recommend function", () => {
    expect(listIn(rulesSource, "FILTER_NAMES")).toEqual([...FILTER_NAMES]);
  });

  it("has a text for every way the recommend function can refuse", () => {
    const codes = [...recommendSource.matchAll(/refuse\([^,]+, "([a-z_]+)"\)/g)].map((match) => match[1]);
    expect(codes).toContain("not_confirmed");
    expect(codes).toContain("daily_limit");
    // These can't be caused by the cards screen itself, so they share the general text.
    const general = ["failed", "invalid_request", "no_consent", "not_found"];
    for (const code of codes) {
      if (general.includes(code)) expect(cardsErrorKey(code), code).toBe("cardsErrorFailed");
      else expect(cardsErrorKey(code), code).not.toBe("cardsErrorFailed");
    }
    expect(cardsErrorKey("something_new")).toBe("cardsErrorFailed");
  });
});

describe("reading the answer of the recommend function", () => {
  it("accepts a batch and refuses everything else", () => {
    const batch = { id: "b1", batch_number: 1, created_at: "2026-12-12T12:00:00Z", filters, total: 154, candidates: 0, cards: [] };
    expect(readCardsAnswer({ ok: true, batch })).toEqual({ ok: true, batch });
    expect(readCardsAnswer({ ok: false, code: "busy" })).toEqual({ ok: false, code: "busy" });
    expect(readCardsAnswer({ ok: true })).toEqual({ ok: false, code: "failed" });
    expect(readCardsAnswer({ ok: true, batch: { cards: "none" } })).toEqual({ ok: false, code: "failed" });
    expect(readCardsAnswer(null)).toEqual({ ok: false, code: "failed" });
  });
});

describe("what a card shows", () => {
  it("uses the one-liner when there is one, otherwise the description", () => {
    expect(aboutText({ one_liner: " Kort. ", description: "Lang verhaal." })).toBe("Kort.");
    expect(aboutText({ one_liner: null, description: "Lang verhaal." })).toBe("Lang verhaal.");
    expect(aboutText({ one_liner: null, description: null })).toBe("");
  });

  it("shortens a long text at the end of a word", () => {
    expect(shortened("Kort verhaal.")).toBe("Kort verhaal.");
    const long = "Een zin van zeven woorden met een punt. ".repeat(12);
    const short = shortened(long);
    expect(short.length).toBeLessThanOrEqual(LONG_TEXT + 1);
    expect(short.endsWith("…")).toBe(true);
    expect(long.startsWith(short.slice(0, -1))).toBe(true);
    expect(short.slice(0, -1)).toMatch(/[a-z]$/);
  });

  it("only links to a real web address", () => {
    expect(safeLink("https://example.org/programma")).toBe("https://example.org/programma");
    expect(safeLink(" http://example.org ")).toBe("http://example.org");
    expect(safeLink("javascript:alert(1)")).toBeNull();
    expect(safeLink("example.org")).toBeNull();
    expect(safeLink(null)).toBeNull();
  });

  it("shows the hours as clearly as the sheet allows", () => {
    expect(hoursText("2-4")).toEqual({ key: "cardsHoursPerWeek", hours: "2-4" });
    expect(hoursText("8")).toEqual({ key: "cardsHoursPerWeek", hours: "8" });
    expect(hoursText("8 - 16 hours")).toEqual({ key: "cardsHoursPerWeek", hours: "8-16" });
    expect(hoursText("Flexible")).toEqual({ key: "cardsHoursFlexible" });
    expect(hoursText("varies")).toEqual({ key: "cardsHoursVaries" });
    expect(hoursText("full-time (2 weeks)")).toEqual({ text: "full-time (2 weeks)" });
    expect(hoursText("15-20 hours (8-10 weeks)")).toEqual({ text: "15-20 hours (8-10 weeks)" });
    expect(hoursText("  ")).toBeNull();
    expect(hoursText(null)).toBeNull();
  });

  it("says honestly what is known about applying", () => {
    const today = "2026-12-12";
    expect(deadlineText({ deadline_status: "Open", next_deadline: "2027-02-01" }, today)).toEqual({ key: "cardsDeadlineDate", date: "2027-02-01" });
    // A date that has passed is not shown as a deadline.
    expect(deadlineText({ deadline_status: "Open", next_deadline: "2026-11-01" }, today)).toEqual({ key: "cardsDeadlineOpen", date: null });
    expect(deadlineText({ deadline_status: "Closed", next_deadline: "2027-02-01" }, today).key).toBe("cardsDeadlineClosed");
    expect(deadlineText({ deadline_status: "Rolling", next_deadline: null }, today).key).toBe("cardsDeadlineRolling");
    expect(deadlineText({ deadline_status: "Not announced", next_deadline: null }, today).key).toBe("cardsDeadlineNotAnnounced");
    expect(deadlineText({ deadline_status: "Unknown", next_deadline: null }, today).key).toBe("cardsDeadlineUnknown");
    expect(deadlineText({ deadline_status: "Something new", next_deadline: null }, today).key).toBe("cardsDeadlineUnknown");
    expect(listIn(vocabularySource, "DEADLINE_STATUSES").sort()).toEqual(["Closed", "Not announced", "Open", "Rolling", "Unknown"]);
  });

  it("knows whether anything was filtered on", () => {
    expect(hasFilters(filters)).toBe(false);
    expect(hasFilters({ ...filters, languages: ["Dutch"] })).toBe(true);
    expect(hasFilters({ ...filters, hours_per_week: 8 })).toBe(true);
    expect(hasFilters({ ...filters, paid_only: true })).toBe(true);
    expect(hasFilters({ ...filters, exclusions: [{ kind: "type", value: "Summer school", avoid: "Geen zomerschool." }] })).toBe(true);
  });
});

// A batch of made-up cards with these answers, in order.
function batchWith(...reactions: Card["reaction"][]): Batch {
  const cards = reactions.map((reaction, index) => ({ id: `card-${index + 1}`, position: index + 1, reaction }) as Card);
  return { id: "batch-1", batch_number: 1, created_at: "2026-12-12T12:00:00.000Z", filters, total: 154, candidates: 28, cards };
}

describe("like and dislike", () => {
  it("puts the answer on one card and leaves the others alone", () => {
    const before = batchWith(null, null, "dislike");
    const after = withReaction(before, "card-2", "like");
    expect(after.cards.map((card) => card.reaction)).toEqual([null, "like", "dislike"]);
    // The batch the screen held before is not changed underneath it.
    expect(before.cards[1].reaction).toBeNull();
    expect(withReaction(after, "card-2", null).cards[1].reaction).toBeNull();
    expect(withReaction(after, "card-9", "like")).toEqual(after);
  });

  it("goes to the next card without an answer, and knows when every card has one", () => {
    expect(nextOpen(batchWith(null, null, null).cards)).toBe(0);
    // A student who comes back goes on where they stopped.
    expect(nextOpen(batchWith("like", "dislike", null, null).cards)).toBe(2);
    expect(nextOpen(batchWith("like", null, "dislike", null).cards, 1)).toBe(3);
    // After the last card it looks from the start again: a card that was skipped still comes.
    expect(nextOpen(batchWith(null, "like", "dislike").cards, 2)).toBe(0);
    expect(nextOpen(batchWith("like", "dislike").cards, 1)).toBe(-1);
    expect(nextOpen([])).toBe(-1);
  });

  it("reads a drag to the right as a like, to the left as a dislike, and a short drag as nothing", () => {
    expect(swipeReaction(150, 400)).toBe("like");
    expect(swipeReaction(-150, 400)).toBe("dislike");
    expect(swipeReaction(40, 400)).toBeNull();
    expect(swipeReaction(-40, 400)).toBeNull();
    expect(swipeReaction(0, 400)).toBeNull();
  });

  it("asks for about a third of the card, within reach on a phone and not too far on a wide screen", () => {
    expect(swipeThreshold(400)).toBe(120);
    expect(swipeThreshold(320)).toBe(96);
    expect(swipeThreshold(900)).toBe(140);
    expect(swipeThreshold(120)).toBe(60);
  });

  it("reads the answer of the recommend function after a like", () => {
    expect(readReactionAnswer({ ok: true, card: { id: "card-1", reaction: "like" } })).toEqual({ ok: true });
    expect(readReactionAnswer({ ok: false, code: "not_found" })).toEqual({ ok: false, code: "not_found" });
    expect(readReactionAnswer(null)).toEqual({ ok: false, code: "failed" });
    expect(readReactionAnswer("<html>")).toEqual({ ok: false, code: "failed" });
  });
});
