import { describe, expect, it } from "vitest";
import recommendSource from "../../supabase/functions/recommend/handler.ts?raw";
import rulesSource from "../../supabase/functions/_shared/recommendations.ts?raw";
import vocabularySource from "../../supabase/functions/sync/vocabulary.ts?raw";
import {
  aboutText,
  type Batch,
  cardsErrorKey,
  COSTS_TEXTS,
  deadlineText,
  FILTER_NAMES,
  hasFilters,
  hoursText,
  LANGUAGE_TEXTS,
  LONG_TEXT,
  PLACE_TEXTS,
  readCardsAnswer,
  safeLink,
  shortened,
  TYPE_TEXTS,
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
