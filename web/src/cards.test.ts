import { describe, expect, it } from "vitest";
import recommendSource from "../../supabase/functions/recommend/handler.ts?raw";
import rulesSource from "../../supabase/functions/_shared/recommendations.ts?raw";
import vocabularySource from "../../supabase/functions/sync/vocabulary.ts?raw";
import saveCountsMigration from "../../supabase/migrations/20261226121805_save_counts.sql?raw";
import {
  aboutText,
  allCards,
  type Batch,
  type Card,
  cardsErrorKey,
  COSTS_TEXTS,
  deadlineText,
  FILTER_NAMES,
  hasFilters,
  hoursText,
  inLanguage,
  LANGUAGE_TEXTS,
  LEVEL_TEXTS,
  LONG_TEXT,
  MAX_REASON_LENGTH,
  SAVED_BY_MINIMUM,
  moreAbout,
  moreOffer,
  nextOpen,
  PLACE_TEXTS,
  readCardsAnswer,
  readReactionAnswer,
  safeLink,
  shortened,
  studyFilterText,
  swipeReaction,
  swipeThreshold,
  REASON_CHOICES,
  TYPE_TEXTS,
  withoutReason,
  withReaction,
  withReason,
  WHO_CAN_JOIN_TEXTS,
} from "./cards";
import { TEXTS } from "./i18n";
import translateSource from "../../supabase/functions/sync/translate.ts?raw";
import cardsSource from "./cards.ts?raw";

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
  study_stage: null,
  exclusions: [],
  removed: { language: 0, location: 0, hours: 0, paid: 0, study: 0, avoid: 0 },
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

  it("shows how many students saved a programme from the same number on as the recommend function and the database", () => {
    expect(SAVED_BY_MINIMUM).toBe(5);
    expect(recommendSource).toContain(`export const SAVED_BY_MINIMUM = ${SAVED_BY_MINIMUM};`);
    expect(saveCountsMigration).toContain(`having count(*) >= ${SAVED_BY_MINIMUM};`);
  });

  it("has a text for every way the recommend function can refuse", () => {
    const codes = [...recommendSource.matchAll(/refuse\([^,]+, "([a-z_]+)"\)/g)].map((match) => match[1]);
    expect(codes).toContain("not_confirmed");
    expect(codes).toContain("daily_limit");
    // The two ways "show more" can be refused.
    expect(codes).toContain("not_answered");
    expect(codes).toContain("nothing_left");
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
    const batch = {
      id: "b1", batch_number: 1, created_at: "2026-12-12T12:00:00Z", filters, total: 154, candidates: 0, cards: [],
      earlier: [], left: 0, analysis_changed: false,
    };
    expect(readCardsAnswer({ ok: true, batch })).toEqual({ ok: true, batch });
    expect(readCardsAnswer({ ok: false, code: "busy" })).toEqual({ ok: false, code: "busy" });
    expect(readCardsAnswer({ ok: true })).toEqual({ ok: false, code: "failed" });
    expect(readCardsAnswer({ ok: true, batch: { cards: "none" } })).toEqual({ ok: false, code: "failed" });
    expect(readCardsAnswer(null)).toEqual({ ok: false, code: "failed" });
  });

  it("reads a batch after show more with the earlier cards and what is left", () => {
    const earlier = batchWith("like", "dislike").cards;
    const batch = { ...batchWith(null), id: "b2", batch_number: 2, earlier, left: 21, analysis_changed: true };
    expect(readCardsAnswer({ ok: true, batch })).toEqual({ ok: true, batch });
  });

  it("fills in what a recommend function from before show more doesn't say", () => {
    const { earlier: _earlier, left: _left, analysis_changed: _changed, ...old } = batchWith(null, null, null);
    const result = readCardsAnswer({ ok: true, batch: old });
    // 28 programmes passed the filters and 3 are on the cards.
    expect(result).toEqual({ ok: true, batch: { ...old, earlier: [], left: 25, analysis_changed: false } });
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
  return {
    id: "batch-1", batch_number: 1, created_at: "2026-12-12T12:00:00.000Z", filters, total: 154, candidates: 28, cards,
    earlier: [], left: 28 - cards.length, analysis_changed: false,
  };
}

// The batch after "show more": the cards with `earlier` answers came first, then these.
function secondBatch(earlier: Card["reaction"][], newest: Card["reaction"][], left = 18): Batch {
  const cards = newest.map((reaction, index) => ({ id: `new-${index + 1}`, position: index + 1, reaction }) as Card);
  return { ...batchWith(...earlier), id: "batch-2", batch_number: 2, earlier: batchWith(...earlier).cards, cards, left };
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

  it("also changes an answer on a card of an earlier batch", () => {
    const before = secondBatch(["like", "dislike"], [null, null]);
    const after = withReaction(before, "card-2", "like");
    expect(after.earlier.map((card) => card.reaction)).toEqual(["like", "like"]);
    expect(after.cards).toEqual(before.cards);
    expect(before.earlier[1].reaction).toBe("dislike");
    expect(withReaction(after, "new-1", "dislike").cards.map((card) => card.reaction)).toEqual(["dislike", null]);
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

describe("show more", () => {
  it("makes the shortlist from every card that was shown, the earlier ones first", () => {
    expect(allCards(batchWith("like", null)).map((card) => card.id)).toEqual(["card-1", "card-2"]);
    expect(allCards(secondBatch(["like", "dislike"], [null])).map((card) => card.id)).toEqual(["card-1", "card-2", "new-1"]);
  });

  it("is only offered once every card has a like or a dislike", () => {
    expect(moreOffer(batchWith("like", null, "dislike"))).toBe("answer_first");
    expect(moreOffer(batchWith("like", "dislike"))).toBe("more");
    expect(moreOffer(secondBatch(["like", "dislike"], ["like", null]))).toBe("answer_first");
    expect(moreOffer(secondBatch(["like", "dislike"], ["dislike", "dislike"]))).toBe("more");
    // A card of an earlier batch whose answer was taken back counts too.
    expect(moreOffer(secondBatch(["like", null], ["like"]))).toBe("answer_first");
  });

  it("says honestly when everything that fits was shown", () => {
    expect(moreOffer({ ...batchWith("like", "dislike"), left: 0 })).toBe("none");
    expect(moreOffer(secondBatch(["like"], ["dislike"], 0))).toBe("none");
  });

  it("offers a new search after the analysis changed, whatever was left before", () => {
    expect(moreOffer({ ...batchWith("like", "dislike"), left: 0, analysis_changed: true })).toBe("again");
    expect(moreOffer({ ...batchWith("like", "dislike"), left: 12, analysis_changed: true })).toBe("again");
    // Not before every card has an answer.
    expect(moreOffer({ ...batchWith("like", null), analysis_changed: true })).toBe("answer_first");
  });

  it("has its own text for the two ways show more can be refused", () => {
    expect(cardsErrorKey("not_answered")).toBe("cardsErrorNotAnswered");
    expect(cardsErrorKey("nothing_left")).toBe("moreNoneText");
  });
});

describe("more about a programme", () => {
  const base = {
    id: "X", name: "X", type: "Volunteering", host: null, url: null, main_field: "Nature & Biodiversity",
    location: "Utrecht", location_details: null, hours_per_week: null, duration: null, costs: "Free",
    costs_details: null, languages: ["Dutch"], deadline_status: "Open", next_deadline: null,
  };

  it("shows the full description only when the card shows the one-liner", () => {
    expect(moreAbout({ ...base, one_liner: "Kort.", description: "Lang verhaal." })[0]).toEqual({ name: "cardsAboutFull", text: "Lang verhaal." });
    expect(moreAbout({ ...base, one_liner: null, description: "Lang verhaal." })).toEqual([]);
    expect(moreAbout({ ...base, one_liner: "Zelfde.", description: "Zelfde." })).toEqual([]);
  });

  it("lists the Catalogue's tags and leaves out what is empty", () => {
    const parts = moreAbout({
      ...base, one_liner: null, description: null, good_fit_for: " Students who like fieldwork. ",
      topics: ["rewilding", " "], ways_of_contributing: [], skills: ["teamwork", "gis"], deadline_details: "",
    });
    expect(parts).toEqual([
      { name: "cardsForWhom", text: "Students who like fieldwork." },
      { name: "cardsTopics", text: "rewilding" },
      { name: "cardsSkills", text: "teamwork, gis" },
    ]);
  });

  it("has a text for every experience level of the Catalogue", () => {
    expect(Object.keys(LEVEL_TEXTS)).toEqual(["1", "2", "3"]);
  });
});

describe("why a programme was not for the student", () => {
  it("allows as many letters as the recommend function", () => {
    expect(recommendSource).toContain(`export const MAX_REASON_LENGTH = ${MAX_REASON_LENGTH};`);
  });

  it("has every quick answer in both languages", () => {
    for (const key of REASON_CHOICES) {
      expect(TEXTS.nl[key]).toBeTruthy();
      expect(TEXTS.en[key]).toBeTruthy();
    }
  });

  it("keeps a reason on a dislike only", () => {
    const card = (id: string, reaction: "like" | "dislike" | null) => ({
      id, position: 1, reaction, closed: false, why: [],
      programme: {
        id, name: id, type: "Volunteering", host: null, one_liner: null, description: null, url: null,
        main_field: "Nature & Biodiversity", location: "Utrecht", location_details: null, hours_per_week: null,
        duration: null, costs: "Free", costs_details: null, languages: ["Dutch"], deadline_status: "Open", next_deadline: null,
      },
    });
    const batch = {
      batch_number: 2, total: 2, candidates: 2, left: 0, analysis_changed: false,
      filters: { languages: [], locations: [], exclusions: [], removed: {}, seen: 0 },
      cards: [card("A", "dislike")], earlier: [card("B", "like")],
    } as unknown as Parameters<typeof withReason>[0];

    const given = withReason(batch, "A", "Te ver weg.");
    expect(given.cards[0].dislike_reason).toBe("Te ver weg.");
    // Not on a like.
    expect(withReason(given, "B", "Iets.").earlier[0].dislike_reason).toBeUndefined();
    // Changing the dislike into a like takes the reason away, as on the server.
    expect(withReaction(given, "A", "like").cards[0].dislike_reason).toBeNull();
    expect(withReaction(given, "A", "dislike").cards[0].dislike_reason).toBe("Te ver weg.");

    // "Show more" asks only about the cards put aside without a reason.
    expect(withoutReason(batch.cards).map((one) => one.id)).toEqual(["A"]);
    expect(withoutReason(given.cards)).toEqual([]);
    expect(withoutReason(withReaction(batch, "A", "like").cards)).toEqual([]);
    expect(withoutReason(withReason(batch, "A", "  ").cards).map((one) => one.id)).toEqual(["A"]);
  });
});

describe("a programme in the student's language", () => {
  const programme = {
    id: "SUM-01", name: "Water Summer School", type: "Summer school", host: "Example University",
    one_liner: "Two weeks of fieldwork.", description: null, url: null, main_field: "Water & Oceans", location: "Netherlands",
    location_details: "Wageningen", hours_per_week: null, duration: "2 weeks", costs: "Costs money", costs_details: "EUR 350",
    languages: ["English"], deadline_status: "Open", next_deadline: null, topics: ["delta", "drought"], skills: [],
    translation: {
      language: "nl" as const,
      texts: { one_liner: "Twee weken veldwerk.", duration: "2 weken", topics: ["delta", "droogte"], costs_details: "", description: "Iets anders." },
    },
  };

  it("shows the translation to a student who reads that language, and the original on request", () => {
    const dutch = inLanguage(programme, "nl");
    expect([dutch.translated, dutch.shown]).toEqual([true, true]);
    expect(dutch.programme.one_liner).toBe("Twee weken veldwerk.");
    expect(dutch.programme.duration).toBe("2 weken");
    expect(dutch.programme.topics).toEqual(["delta", "droogte"]);
    // The name and the organisation are never translated. An empty translated text keeps the
    // original, and a text the original doesn't have is not added.
    expect([dutch.programme.name, dutch.programme.host]).toEqual(["Water Summer School", "Example University"]);
    expect(dutch.programme.costs_details).toBe("EUR 350");
    expect(dutch.programme.description).toBeNull();

    const original = inLanguage(programme, "nl", true);
    expect([original.translated, original.shown, original.programme.one_liner]).toEqual([true, false, "Two weeks of fieldwork."]);
    const english = inLanguage(programme, "en");
    expect([english.translated, english.shown, english.programme]).toEqual([false, false, programme]);
    expect(inLanguage({ ...programme, translation: null }, "nl").translated).toBe(false);
  });

  it("keeps a list of tags when the translation has a different number of them", () => {
    const shorter = { ...programme, translation: { language: "nl" as const, texts: { topics: ["delta"] } } };
    expect(inLanguage(shorter, "nl").programme.topics).toEqual(["delta", "drought"]);
  });

  it("uses the same texts as the sync translates", () => {
    const listed = (source: string, name: string) =>
      (new RegExp(`const ${name} = \\[([^\\]]*)\\]`).exec(source)?.[1].match(/"[^"]+"/g) ?? []).map((value) => value.slice(1, -1));
    expect(listed(cardsSource, "TRANSLATED_TEXTS")).toEqual(listed(translateSource, "TRANSLATED_TEXTS"));
    expect(listed(cardsSource, "TRANSLATED_LISTS")).toEqual(listed(translateSource, "TRANSLATED_LISTS"));
    expect(listed(cardsSource, "TRANSLATED_TEXTS").length).toBe(7);
  });
});

describe("who can join and the study filter", () => {
  it("has a text for every limit the sheet can set", () => {
    const values = listIn(vocabularySource, "WHO_CAN_JOIN");
    expect(values.length).toBe(5);
    expect(Object.keys(WHO_CAN_JOIN_TEXTS).sort()).toEqual(values.filter((value) => value !== "Anyone").sort());
    for (const key of Object.values(WHO_CAN_JOIN_TEXTS)) {
      expect(TEXTS.nl[key]).toBeTruthy();
      expect(TEXTS.en[key]).toBeTruthy();
    }
  });

  it("says what the study filter left out, also for a batch from before who can join existed", () => {
    expect(studyFilterText(filters)).toBeNull();
    expect(hasFilters(filters)).toBe(false);
    expect(studyFilterText({ ...filters, study_stage: "bachelor" })).toBe("cardsFilterStudyBachelor");
    expect(studyFilterText({ ...filters, study_stage: "master" })).toBe("cardsFilterStudyMaster");
    expect(studyFilterText({ ...filters, study_stage: "not_a_student" })).toBe("cardsFilterStudyNone");
    expect(hasFilters({ ...filters, study_stage: "master" })).toBe(true);
    const older = { ...filters, study_stage: undefined, not_a_student: true };
    expect(studyFilterText(older)).toBe("cardsFilterStudyValue");
  });
});
