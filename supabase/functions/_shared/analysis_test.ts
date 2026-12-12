import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  type AnalysisDraft,
  applyCorrection,
  applyUpdate,
  checkExperiencePoints,
  emptyDraft,
  findQuote,
  MAX_SECTORS,
  missingElements,
  type PointInput,
  readUpdateInput,
  type UpdateInput,
  untouchedSubjects,
} from "./analysis.ts";

const messages = [
  { id: "m1", text: "Ik vergat de tijd toen ik met boeren\nover een droogtekaart praatte." },
  { id: "m2", text: "I think maybe water? Not sure. I have about 8 hours a week, and unpaid is fine." },
  { id: "m3", text: "Liever geen groot bedrijf – dat past niet bij mij 🙂 en ‘alleen achter een scherm’ ook niet." },
];

function update(changes: Partial<UpdateInput>): UpdateInput {
  return {
    add_points: [],
    replace_points: [],
    remove_point_ids: [],
    practical: null,
    open_questions: null,
    present: false,
    student_wants_it_now: false,
    ...changes,
  };
}

function point(category: string, text: string, quote: string, field: string | null = null): PointInput {
  return { category, text, quote, field };
}

function apply(current: AnalysisDraft, changes: Partial<UpdateInput>, nextVersion = 1, pointsLocked = false) {
  return applyUpdate(current, update(changes), messages, { nextVersion, pointsLocked });
}

// Finding quotes ------------------------------------------------------------------------------------

Deno.test("a quote is found word for word and says which message it comes from", () => {
  assertEquals(findQuote("I have about 8 hours a week", messages), {
    message_id: "m2",
    quote: "I have about 8 hours a week",
  });
});

Deno.test("capitals, line breaks and the kind of quote mark or dash don't matter, and the saved quote is the student's own typing", () => {
  assertEquals(findQuote("ik vergat de tijd toen ik met boeren over een droogtekaart praatte", messages)?.quote, "Ik vergat de tijd toen ik met boeren\nover een droogtekaart praatte");
  assertEquals(findQuote("Liever geen groot bedrijf - dat past niet bij mij", messages)?.quote, "Liever geen groot bedrijf – dat past niet bij mij");
  assertEquals(findQuote("'alleen achter een scherm'", messages)?.quote, "‘alleen achter een scherm’");
});

Deno.test("quote marks or dots the guide put around a quote are not part of it", () => {
  assertEquals(findQuote('"unpaid is fine..."', messages)?.quote, "unpaid is fine");
  assertEquals(findQuote("“Not sure.”", messages)?.quote, "Not sure");
});

Deno.test("a quote with a changed word, a translation or two joined fragments is not found", () => {
  assertEquals(findQuote("I have about 10 hours a week", messages), null);
  assertEquals(findQuote("I forgot the time when I talked with farmers", messages), null);
  assertEquals(findQuote("I think maybe water ... unpaid is fine", messages), null);
  assertEquals(findQuote("I think maybe water? unpaid is fine", messages), null);
});

Deno.test("a quote needs real words", () => {
  assertEquals(findQuote("?", messages), null);
  assertEquals(findQuote("...", messages), null);
  assertEquals(findQuote("", messages), null);
});

Deno.test("an emoji at the end of a quote is not cut in half", () => {
  assertEquals(findQuote("dat past niet bij mij 🙂", messages)?.quote, "dat past niet bij mij 🙂");
});

// Updates by the guide ------------------------------------------------------------------------------

Deno.test("a point with a literal quote is saved, with the message it comes from", () => {
  const { draft, report } = apply(emptyDraft(), {
    add_points: [point("energy", "Je krijgt energie van praten met boeren over kaarten.", "ik vergat de tijd toen ik met boeren")],
  });
  assertEquals(report.added, [{ id: "v1p1", category: "energy" }]);
  assertEquals(report.dropped, []);
  assert(report.changed);
  assertEquals(draft.points[0], {
    id: "v1p1",
    category: "energy",
    text: "Je krijgt energie van praten met boeren over kaarten.",
    quote: "Ik vergat de tijd toen ik met boeren",
    source: "message",
    message_id: "m1",
    field: null,
    corrected_text: null,
    corrected_at: null,
  });
});

Deno.test("a point whose quote the student never typed is dropped, and the reason goes back to the guide", () => {
  const { draft, report } = apply(emptyDraft(), {
    add_points: [
      point("strengths", "You are a natural leader.", "I love leading teams"),
      point("doubt", "You're curious about water, but not sure yet.", "I think maybe water? Not sure."),
    ],
  });
  assertEquals(draft.points.map((saved) => saved.category), ["doubt"]);
  assertEquals(report.dropped.map((item) => item.reason), ["quote_not_found"]);
  assert(report.dropped[0].explanation.includes("word for word"));
});

Deno.test("a point without a quote, without a sentence, or with an unknown category is dropped", () => {
  const { draft, report } = apply(emptyDraft(), {
    add_points: [
      point("energy", "You like maps.", "   "),
      point("energy", "  ", "I think maybe water"),
      point("hobbies", "You like maps.", "I think maybe water"),
      point("energy", "x".repeat(301), "I think maybe water"),
    ],
  });
  assertEquals(draft.points, []);
  assertEquals(report.dropped.map((item) => item.reason), ["empty_quote", "empty_text", "unknown_category", "text_too_long"]);
  assertEquals(report.changed, false);
});

Deno.test("a point with an email address or phone number is dropped", () => {
  const withContact = [...messages, { id: "m4", text: "Mail me op anna@example.com of bel 06 12 34 56 78, ik werk graag buiten." }];
  const { draft, report } = applyUpdate(emptyDraft(), update({
    add_points: [
      point("enjoy", "Je werkt graag buiten.", "Mail me op anna@example.com of bel 06 12 34 56 78, ik werk graag buiten."),
      point("enjoy", "Je werkt graag buiten, bereikbaar op 06 12 34 56 78.", "ik werk graag buiten"),
      point("enjoy", "Je werkt graag buiten.", "ik werk graag buiten"),
    ],
  }), withContact, { nextVersion: 1 });
  assertEquals(report.dropped.map((item) => item.reason), ["contact_details", "contact_details"]);
  assertEquals(draft.points.map((saved) => saved.quote), ["ik werk graag buiten"]);
});

Deno.test("a sector needs one of the 13 fields, and there are at most three", () => {
  const sector = (field: string | null) => point("sectors", `Je bent nieuwsgierig naar ${field}.`, "I think maybe water", field);
  const { draft, report } = apply(emptyDraft(), {
    add_points: [
      sector("water & oceans"),
      sector("Space travel"),
      sector(null),
      sector("Food & Agriculture"),
      sector("Policy & Governance"),
      sector("Climate & Energy"),
    ],
  });
  assertEquals(draft.points.map((saved) => saved.field), ["Water & Oceans", "Food & Agriculture", "Policy & Governance"]);
  assertEquals(draft.points.length, MAX_SECTORS);
  assertEquals(report.dropped.map((item) => item.reason), ["unknown_field", "unknown_field", "too_many_sectors"]);
});

Deno.test("points can be replaced and removed by id, and ids are never used twice", () => {
  const first = apply(emptyDraft(), {
    add_points: [
      point("doubt", "You're curious about water.", "I think maybe water"),
      point("time", "You have about 8 hours a week.", "about 8 hours a week"),
    ],
  }).draft;
  const { draft, report } = apply(first, {
    replace_points: [
      { id: "v1p1", ...point("sectors", "Water is a direction you want to test.", "I think maybe water? Not sure.", "Water & Oceans") },
      { id: "v9p9", ...point("energy", "Unknown.", "I think maybe water") },
    ],
    remove_point_ids: ["v1p2", "nope"],
    add_points: [point("practical", "Unpaid is fine for you.", "unpaid is fine")],
  }, 2);
  assertEquals(draft.points.map((saved) => saved.id), ["v1p1", "v2p1"]);
  assertEquals(draft.points[0].category, "sectors");
  assertEquals(report.replaced, ["v1p1"]);
  assertEquals(report.removed, ["v1p2"]);
  assertEquals(report.dropped.map((item) => item.reason), ["unknown_point", "unknown_point"]);
});

Deno.test("the same point is not saved twice, and an update that changes nothing is reported as such", () => {
  const first = apply(emptyDraft(), { add_points: [point("time", "You have about 8 hours a week.", "about 8 hours a week")] }).draft;
  const { draft, report } = apply(first, { add_points: [point("time", "you have about 8 hours a week.", "8 hours a week")] }, 2);
  assertEquals(draft.points.length, 1);
  assertEquals(report.dropped.map((item) => item.reason), ["duplicate"]);
  assertEquals(report.changed, false);
});

Deno.test("filter values are only saved when a quoted point backs them", () => {
  const practical = { hours_per_week: 8, period: null, languages: ["English"], locations: [], paid: "unpaid_ok", study_level: null };
  const without = apply(emptyDraft(), { practical });
  assertEquals(without.draft.practical_constraints, {});
  assertEquals(without.report.dropped.map((item) => item.reason), ["not_backed_by_a_point", "not_backed_by_a_point", "not_backed_by_a_point"]);

  const withPoints = apply(emptyDraft(), {
    add_points: [
      point("time", "You have about 8 hours a week.", "about 8 hours a week"),
      point("practical", "Unpaid is fine for you.", "unpaid is fine"),
    ],
    practical,
  });
  assertEquals(withPoints.draft.practical_constraints, { hours_per_week: 8, languages: ["English"], paid: "unpaid_ok" });
  assertEquals(withPoints.report.dropped, []);
});

Deno.test("Utrecht next to the Netherlands is left out, so Utrecht on its own always means tied to Utrecht", () => {
  const place = point("practical", "Unpaid is fine for you.", "unpaid is fine");
  const practical = { hours_per_week: null, period: null, languages: [], paid: null, study_level: null };
  const wide = apply(emptyDraft(), { add_points: [place], practical: { ...practical, locations: ["Utrecht", "Netherlands", "Online"] } }).draft;
  assertEquals(wide.practical_constraints.locations, ["Netherlands", "Online"]);
  const tied = apply(emptyDraft(), { add_points: [place], practical: { ...practical, locations: ["Utrecht", "Online"] } }).draft;
  assertEquals(tied.practical_constraints.locations, ["Utrecht", "Online"]);
});

Deno.test("filter values outside the allowed ones are refused, and null leaves a value as it was", () => {
  const base = apply(emptyDraft(), {
    add_points: [
      point("time", "You have about 8 hours a week.", "about 8 hours a week"),
      point("practical", "Unpaid is fine for you.", "unpaid is fine"),
    ],
    practical: { hours_per_week: 8, period: "during the year", languages: ["English", "Dutch"], locations: ["Utrecht"], paid: "unpaid_ok", study_level: null },
  }).draft;
  const { draft, report } = apply(base, {
    practical: { hours_per_week: 400, period: null, languages: ["Klingon"], locations: [], paid: "whatever", study_level: "call 0612345678" },
  }, 2);
  assertEquals(draft.practical_constraints, base.practical_constraints);
  assertEquals(draft.practical_constraints.languages, ["Dutch", "English"]);
  assertEquals(report.dropped.map((item) => item.what), ["practical.hours_per_week", "practical.languages", "practical.paid", "practical.study_level"]);
});

Deno.test("what the student doesn't want is kept as its own list", () => {
  const { draft } = apply(emptyDraft(), { add_points: [point("avoid", "Je wilt niet bij een groot bedrijf werken.", "Liever geen groot bedrijf")] });
  assertEquals(draft.avoid, ["Je wilt niet bij een groot bedrijf werken."]);
});

Deno.test("open questions replace the earlier list, and null leaves it", () => {
  const first = apply(emptyDraft(), { open_questions: ["Direct impact or long-term policy?", "  "] }).draft;
  assertEquals(first.open_questions, ["Direct impact or long-term policy?"]);
  assertEquals(apply(first, { open_questions: null }, 2).draft.open_questions, ["Direct impact or long-term policy?"]);
  assertEquals(apply(first, { open_questions: [] }, 2).draft.open_questions, []);
});

Deno.test("after the student confirmed, points stay as they are, but filter values can still change", () => {
  const first = apply(emptyDraft(), { add_points: [point("time", "You have about 8 hours a week.", "about 8 hours a week")] }).draft;
  const { draft, report } = apply(first, {
    add_points: [point("practical", "Unpaid is fine for you.", "unpaid is fine")],
    remove_point_ids: ["v1p1"],
    practical: { hours_per_week: 8, period: null, languages: [], locations: [], paid: null, study_level: null },
  }, 2, true);
  assertEquals(draft.points, first.points);
  assertEquals(draft.practical_constraints, { hours_per_week: 8 });
  assertEquals(report.dropped.map((item) => item.reason), ["locked_after_confirmation", "locked_after_confirmation"]);
});

Deno.test("a tool call in the wrong shape is refused with a sentence that says what is wrong", () => {
  assertEquals(typeof readUpdateInput(null), "string");
  assertEquals(typeof readUpdateInput({ add_points: [] }), "string");
  assertEquals(typeof readUpdateInput(update({ add_points: [{ category: "energy", text: "x" } as PointInput] })), "string");
  assertEquals(typeof readUpdateInput({ ...update({}), present: "yes" }), "string");
  assertEquals(typeof readUpdateInput({ ...update({}), student_wants_it_now: undefined }), "string");
  assertEquals(typeof readUpdateInput(update({ add_points: [point("energy", "a", "b")] })), "object");
});

// Corrections by the student ------------------------------------------------------------------------

Deno.test("a correction replaces the sentence and keeps the original quote", () => {
  const first = apply(emptyDraft(), { add_points: [point("avoid", "Je wilt niet bij een groot bedrijf werken.", "Liever geen groot bedrijf")] }).draft;
  const result = applyCorrection(first, "v1p1", "  Groot mag, als het team maar klein is.  ", new Date("2026-12-10T10:00:00Z"));
  assert("draft" in result);
  assertEquals(result.draft.points[0].text, "Je wilt niet bij een groot bedrijf werken.");
  assertEquals(result.draft.points[0].quote, "Liever geen groot bedrijf");
  assertEquals(result.draft.points[0].corrected_text, "Groot mag, als het team maar klein is.");
  assertEquals(result.draft.points[0].corrected_at, "2026-12-10T10:00:00.000Z");
  assertEquals(result.draft.avoid, ["Groot mag, als het team maar klein is."]);
  // The analysis the correction started from is left untouched.
  assertEquals(first.points[0].corrected_text, null);
});

Deno.test("a correction carries nothing over from the version it started from but the analysis itself", () => {
  const first = apply(emptyDraft(), { add_points: [point("time", "You have about 8 hours a week.", "about 8 hours a week")] }).draft;
  const saved = { ...first, id: "analysis-1", version: 1, created_at: "2026-12-10T10:00:00Z", confirmed_at: "2026-12-10T10:05:00Z" };
  const result = applyCorrection(saved, "v1p1", "More like 12.", new Date());
  assert("draft" in result);
  assertEquals(Object.keys(result.draft).sort(), ["avoid", "open_questions", "points", "practical_constraints"]);
});

Deno.test("an empty correction, one for an unknown point, or one with contact details is refused", () => {
  const first = apply(emptyDraft(), { add_points: [point("time", "You have about 8 hours a week.", "about 8 hours a week")] }).draft;
  const at = new Date();
  assertEquals(applyCorrection(first, "v1p1", "   ", at), { problem: "empty" });
  assertEquals(applyCorrection(first, "v7p7", "More like 12.", at), { problem: "unknown_point" });
  assertEquals(applyCorrection(first, "v1p1", "x".repeat(501), at), { problem: "too_long" });
  assertEquals(applyCorrection(first, "v1p1", "Bel me op 0612345678.", at), { problem: "contact_details" });
});

Deno.test("the guide can't rewrite a point the student corrected, but it can remove it", () => {
  const first = apply(emptyDraft(), { add_points: [point("time", "You have about 8 hours a week.", "about 8 hours a week")] }).draft;
  const corrected = applyCorrection(first, "v1p1", "More like 12 hours.", new Date());
  assert("draft" in corrected);
  const replaced = apply(corrected.draft, { replace_points: [{ id: "v1p1", ...point("time", "You have 8 hours.", "8 hours a week") }] }, 3);
  assertEquals(replaced.report.dropped.map((item) => item.reason), ["corrected_by_student"]);
  assertEquals(replaced.draft.points[0].corrected_text, "More like 12 hours.");
  assertEquals(apply(corrected.draft, { remove_point_ids: ["v1p1"] }, 3).draft.points, []);
});

// Experience from a CV ------------------------------------------------------------------------------

Deno.test("points from a CV need a literal quote from the CV and never hold contact details", () => {
  const cv = "Anna Jansen\n[removed]\nStage bij Waterschap Rijnland (2025): meetcampagne grondwater opgezet.\nBestuurslid studievereniging, bereikbaar via 06 1234 5678.";
  const points = checkExperiencePoints([
    { text: "Je liep stage bij een waterschap, waar je een meetcampagne opzette.", quote: "Stage bij Waterschap Rijnland (2025): meetcampagne grondwater opgezet." },
    { text: "Je was bestuurslid van je studievereniging.", quote: "Bestuurslid studievereniging, bereikbaar via 06 1234 5678." },
    { text: "Je werkte bij Shell.", quote: "Werkstudent bij Shell" },
  ], cv);
  assertEquals(points.length, 1);
  assertEquals(points[0].source, "cv");
  assertEquals(points[0].category, "experience");
  assertEquals(points[0].message_id, null);
  assertEquals(points[0].id, "v1p1");
});

Deno.test("a later point can keep resting on the words of a CV point", () => {
  const cvPoints = checkExperiencePoints([{ text: "Je liep stage bij een waterschap.", quote: "Stage bij Waterschap Rijnland" }], "Stage bij Waterschap Rijnland (2025)");
  const { draft, report } = apply({ ...emptyDraft(), points: cvPoints }, {
    add_points: [point("strengths", "Je hebt praktijkervaring met water.", "stage bij waterschap rijnland")],
  }, 2);
  assertEquals(report.dropped, []);
  assertEquals(draft.points[1].source, "cv");
  assertEquals(draft.points[1].message_id, null);
});

// Enough for an analysis, and enough to offer it ----------------------------------------------------

Deno.test("the minimum lists what the analysis still lacks", () => {
  assertEquals(missingElements(emptyDraft()), ["energy", "strengths_or_experience", "sectors_or_opportunity_type", "time", "paid_or_unpaid", "language", "location"]);
  const full = apply(emptyDraft(), {
    add_points: [
      point("energy", "Je krijgt energie van praten met boeren.", "ik vergat de tijd"),
      point("experience", "Je werkte met een droogtekaart.", "over een droogtekaart praatte"),
      point("sectors", "Water is a hypothesis.", "I think maybe water", "Water & Oceans"),
      point("time", "You have about 8 hours a week.", "about 8 hours a week"),
      point("practical", "Unpaid is fine for you.", "unpaid is fine"),
    ],
    practical: { hours_per_week: 8, period: null, languages: ["Dutch"], locations: ["Utrecht", "Online"], paid: "unpaid_ok", study_level: null },
  }).draft;
  assertEquals(missingElements(full), []);

  // The minimum is there, but the conversation only has labels: three subjects never came up.
  assertEquals(untouchedSubjects(emptyDraft(), "land"), ["what_they_are_good_at", "direction", "kind_of_opportunity", "what_they_dont_want"]);
  assertEquals(untouchedSubjects(full, "land"), ["what_they_are_good_at", "kind_of_opportunity", "what_they_dont_want"]);
  assertEquals(untouchedSubjects(full, "island"), ["what_they_are_good_at", "kind_of_opportunity", "what_they_dont_want"]);
  // The on-track route is short on purpose.
  assertEquals(untouchedSubjects(emptyDraft(), "on_track"), []);

  const deep = apply(full, {
    add_points: [
      point("strengths", "Je legt makkelijk contact met boeren.", "met boeren"),
      point("opportunity_type", "Unpaid work is an option for you.", "unpaid is fine"),
      point("avoid", "Je wilt niet bij een groot bedrijf werken.", "Liever geen groot bedrijf"),
    ],
  }).draft;
  assertEquals(untouchedSubjects(deep, "land"), []);

  // On the island route a doubt between fields counts as having talked about the direction.
  const undecided = apply(emptyDraft(), { add_points: [point("doubt", "You're not sure about water yet.", "I think maybe water? Not sure")] }).draft;
  assertEquals(untouchedSubjects(undecided, "island").includes("direction"), false);
});
