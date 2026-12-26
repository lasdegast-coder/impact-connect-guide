import { assertEquals } from "jsr:@std/assert@1";
import {
  batchSize,
  checkCards,
  checkExclusions,
  failedFilter,
  type Filters,
  filtersFor,
  isClosed,
  selectCandidates,
  type StudyStage,
  studyRulesOut,
  weeklyHours,
} from "./recommendations.ts";
import { programme } from "./test_programme.ts";

const noFilters: Filters = { languages: [], locations: [], hours_per_week: null, paid_only: false, study_stage: null, exclusions: [] };

Deno.test("a student who said nothing practical gets no filters", () => {
  assertEquals(filtersFor({}, []), noFilters);
  assertEquals(failedFilter(programme(), noFilters), null);
  assertEquals(
    filtersFor({ hours_per_week: 8, languages: ["Dutch"], locations: ["Utrecht"], paid: "paid_only" }, []),
    { languages: ["Dutch"], locations: ["Utrecht"], hours_per_week: 8, paid_only: true, study_stage: null, exclusions: [] },
  );
  assertEquals(filtersFor({ paid: "unpaid_ok" }, []).paid_only, false);
});

Deno.test("language: the student must be able to take part in one of the programme's languages", () => {
  const english: Filters = { ...noFilters, languages: ["English"] };
  assertEquals(failedFilter(programme({ languages: ["Dutch"] }), english), "language");
  assertEquals(failedFilter(programme({ languages: ["English"] }), english), null);
  // "English and Dutch" in the sheet means either language is enough.
  assertEquals(failedFilter(programme({ languages: ["English", "Dutch"] }), english), null);
  assertEquals(failedFilter(programme({ languages: ["English"] }), { ...noFilters, languages: ["Dutch"] }), "language");
});

Deno.test("place: nothing in the Netherlands drops out, unless the student is tied to Utrecht, and abroad needs a yes", () => {
  const places = (...locations: string[]): Filters => ({ ...noFilters, locations });
  // The usual student: anywhere in the Netherlands is fine. Only abroad drops out.
  for (const location of ["Utrecht", "Netherlands", "Netherlands and online", "Online"]) {
    assertEquals(failedFilter(programme({ location }), places("Netherlands")), null);
  }
  assertEquals(failedFilter(programme({ location: "International" }), places("Netherlands")), "location");
  assertEquals(failedFilter(programme({ location: "International" }), places("Netherlands", "Online")), "location");
  assertEquals(failedFilter(programme({ location: "International" }), places("Netherlands", "International")), null);
  // A student who said it has to be in or near Utrecht. Online can be done from anywhere.
  assertEquals(failedFilter(programme({ location: "Utrecht" }), places("Utrecht")), null);
  assertEquals(failedFilter(programme({ location: "Online" }), places("Utrecht")), null);
  assertEquals(failedFilter(programme({ location: "Netherlands" }), places("Utrecht")), "location");
  assertEquals(failedFilter(programme({ location: "Netherlands and online" }), places("Utrecht")), "location");
  assertEquals(failedFilter(programme({ location: "International" }), places("Utrecht")), "location");
  // A student who only wants to go abroad.
  assertEquals(failedFilter(programme({ location: "Utrecht" }), places("International")), "location");
  assertEquals(failedFilter(programme({ location: "Online" }), places("International")), null);
  // Partly in the Netherlands is not something for a student who can only take part online.
  assertEquals(failedFilter(programme({ location: "Netherlands and online" }), places("Online")), "location");
  assertEquals(failedFilter(programme({ location: "Online" }), places("Online")), null);
  assertEquals(failedFilter(programme({ location: "International" }), places("International")), null);
  assertEquals(failedFilter(programme({ location: "Somewhere new" }), places("Netherlands")), "location");
});

Deno.test("hours: only clear hours a week can be too much", () => {
  assertEquals(weeklyHours("8"), { min: 8, max: 8 });
  assertEquals(weeklyHours("2-4"), { min: 2, max: 4 });
  assertEquals(weeklyHours("8-16 hours"), { min: 8, max: 16 });
  assertEquals(weeklyHours("15-20 hours (8-10 weeks)"), { min: 15, max: 20 });
  // Full-time for months or a year, or without a period, is a full working week.
  for (const fullTime of ["full-time", "Full-time (5 months)", "full-time (4 months)", "full-time (1 year)"]) {
    assertEquals(weeklyHours(fullTime), { min: 40, max: 40 }, fullTime);
  }
  // The values of the sheet that say nothing clear about hours a week, as they are written there.
  for (const unclear of [null, "", "flexible", "varies", "full-time (1 week)", "full-time (2 weeks)", "full-time (1-2 weeks)",
    "full-time (about 1.5 weeks)", "full-time (4-8 weeks)", "full-time (3 or 8 days)", "varies (mostly full-time)",
    "1+ days/week", "2 up to full-time", "0-4 (regional team) or 16 (national board)", "minor (10 weeks)",
    "40-hour camp plus 40 hours volunteering", "1 evening", "a few (1 year)", "16-8"]) {
    assertEquals(weeklyHours(unclear), null, String(unclear));
  }

  const eightHours: Filters = { ...noFilters, hours_per_week: 8 };
  assertEquals(failedFilter(programme({ hours_per_week: "8-16" }), eightHours), null);
  assertEquals(failedFilter(programme({ hours_per_week: "10-15" }), eightHours), "hours");
  assertEquals(failedFilter(programme({ hours_per_week: "16-20" }), eightHours), "hours");
  assertEquals(failedFilter(programme({ hours_per_week: "full-time (5 months)" }), eightHours), "hours");
  assertEquals(failedFilter(programme({ hours_per_week: "full-time (5 months)" }), { ...noFilters, hours_per_week: 40 }), null);
  // Unclear hours pass. A summer school of two weeks is not "more than 8 hours a week".
  assertEquals(failedFilter(programme({ hours_per_week: "full-time (2 weeks)" }), eightHours), null);
  assertEquals(failedFilter(programme({ hours_per_week: null }), eightHours), null);
  assertEquals(failedFilter(programme({ hours_per_week: "flexible" }), eightHours), null);
});

Deno.test("paid: a student who needs to be paid only gets paid programmes", () => {
  const paidOnly: Filters = { ...noFilters, paid_only: true };
  assertEquals(failedFilter(programme({ costs: "Paid" }), paidOnly), null);
  for (const costs of ["Free", "Costs money", "Free (prize money)"]) {
    assertEquals(failedFilter(programme({ costs }), paidOnly), "paid", costs);
    assertEquals(failedFilter(programme({ costs }), noFilters), null, costs);
  }
});

Deno.test("what the student ruled out only counts where it maps onto a fixed tag", () => {
  const avoid = ["Ik wil geen zomerschool.", "Liever geen beleid.", "Ik ga niet betalen om mee te doen."];
  const exclusions = checkExclusions({
    exclusions: [
      { avoid: 1, kind: "type", value: "Summer school" },
      { avoid: 2, kind: "field", value: "Policy & Governance" },
      { avoid: 2, kind: "way", value: "Policy & Advocacy" },
      { avoid: 3, kind: "costs", value: "Costs money" },
      { avoid: 1, kind: "type", value: "Summer school" }, // twice
      { avoid: 1, kind: "type", value: "Big corporate" }, // not one of the types
      { avoid: 1, kind: "field", value: "Summer school" }, // a type given as a field
      { avoid: 4, kind: "type", value: "Volunteering" }, // a sentence the student never said
      { avoid: 0, kind: "type", value: "Volunteering" },
      { avoid: 1, kind: "size", value: "Volunteering" },
      "nonsense",
    ],
  }, avoid);
  assertEquals(exclusions, [
    { kind: "type", value: "Summer school", avoid: avoid[0] },
    { kind: "field", value: "Policy & Governance", avoid: avoid[1] },
    { kind: "way", value: "Policy & Advocacy", avoid: avoid[1] },
    { kind: "costs", value: "Costs money", avoid: avoid[2] },
  ]);
  assertEquals(checkExclusions(null, avoid), []);
  assertEquals(checkExclusions({ exclusions: "none" }, avoid), []);

  const filters: Filters = { ...noFilters, exclusions };
  assertEquals(failedFilter(programme({ type: "Summer school" }), filters), "avoid");
  assertEquals(failedFilter(programme({ main_field: "Policy & Governance" }), filters), "avoid");
  // Another field of the programme is not its main field.
  assertEquals(failedFilter(programme({ other_fields: ["Policy & Governance"] }), filters), null);
  assertEquals(failedFilter(programme({ costs: "Costs money" }), filters), "avoid");
  // A way of contributing rules a programme out only when the programme offers nothing else.
  assertEquals(failedFilter(programme({ ways_of_contributing: ["Policy & Advocacy"] }), filters), "avoid");
  assertEquals(failedFilter(programme({ ways_of_contributing: ["Policy & Advocacy", "Hands-on & Fieldwork"] }), filters), null);
  assertEquals(failedFilter(programme({ ways_of_contributing: [] }), filters), null);
});

Deno.test("the candidates are what passes, and each filter is counted", () => {
  const filters: Filters = { languages: ["Dutch", "English"], locations: ["Utrecht"], hours_per_week: 8, paid_only: false, study_stage: null, exclusions: [] };
  const { candidates, removed } = selectCandidates([
    programme({ id: "VOL-01" }),
    programme({ id: "VOL-02", location: "Netherlands" }),
    programme({ id: "VOL-03", hours_per_week: "16-20" }),
    programme({ id: "VOL-04", languages: ["English"], hours_per_week: "full-time (1 week)" }),
    // Fails on place and on hours. It counts with the first one.
    programme({ id: "VOL-05", location: "International", hours_per_week: "16-20" }),
  ], filters);
  assertEquals(candidates.map((candidate) => candidate.id), ["VOL-01", "VOL-04"]);
  assertEquals(removed, { language: 0, location: 2, hours: 1, paid: 0, study: 0, avoid: 0 });
});

Deno.test("a batch holds five cards, or eight in the first batch when more than twenty programmes fit", () => {
  assertEquals(batchSize(0, 1), 0);
  assertEquals(batchSize(3, 1), 3);
  assertEquals(batchSize(5, 1), 5);
  assertEquals(batchSize(20, 1), 5);
  assertEquals(batchSize(21, 1), 8);
  assertEquals(batchSize(60, 1), 8);
  assertEquals(batchSize(60, 2), 5);
  assertEquals(batchSize(4, 2), 4);
});

Deno.test("a closed programme is marked, not hidden", () => {
  assertEquals(isClosed(programme({ deadline_status: "Closed" })), true);
  assertEquals(isClosed(programme({ deadline_status: "Rolling" })), false);
  assertEquals(failedFilter(programme({ deadline_status: "Closed" }), noFilters), null);
});

Deno.test("only cards that hold up are kept", () => {
  const candidates = [programme({ id: "VOL-01" }), programme({ id: "VOL-02" }), programme({ id: "VOL-03" })];
  const points = [{ id: "p1" }, { id: "p2" }];
  const line = (text: string, point_id: string) => ({ text, point_id });
  const { cards, dropped } = checkCards({
    cards: [
      { programme_id: "VOL-02", why: [line("  Je werkt graag\n buiten met een groep. ", "p1"), line("Je hebt 8 uur per week.", "p2")] },
      { programme_id: "SUM-99", why: [line("Dit programma bestaat niet.", "p1")] }, // not a candidate
      { programme_id: "VOL-02", why: [line("Nog een keer.", "p1")] }, // twice
      { programme_id: "VOL-03", why: [line("Je bent een geboren leider.", "p9")] }, // a point that isn't in the analysis
      {
        programme_id: "VOL-01",
        why: [
          line("", "p1"),
          line("Mail naar anna@example.org voor meer.", "p1"), // contact details
          line("x".repeat(301), "p1"), // too long
          line("Je organiseert graag.", "p2"),
          { text: 12, point_id: "p1" },
        ],
      },
      null,
    ],
  }, candidates, points, 5);
  assertEquals(cards, [
    { programme_id: "VOL-02", why: [line("Je werkt graag buiten met een groep.", "p1"), line("Je hebt 8 uur per week.", "p2")] },
    { programme_id: "VOL-01", why: [line("Je organiseert graag.", "p2")] },
  ]);
  assertEquals(dropped, [
    "a programme that is not a candidate",
    "VOL-02: chosen twice",
    "VOL-03: no why-line that rests on the analysis",
    "a programme that is not a candidate",
  ]);
});

Deno.test("never more cards than the batch holds, and never more than three why-lines", () => {
  const candidates = ["VOL-01", "VOL-02", "VOL-03"].map((id) => programme({ id }));
  const why = [1, 2, 3, 4].map((number) => ({ text: `Zin ${number}.`, point_id: "p1" }));
  const { cards, dropped } = checkCards(
    { cards: candidates.map((candidate) => ({ programme_id: candidate.id, why })) },
    candidates,
    [{ id: "p1" }],
    2,
  );
  assertEquals(cards.map((card) => card.programme_id), ["VOL-01", "VOL-02"]);
  assertEquals(cards[0].why.length, 3);
  assertEquals(dropped, ["more cards than asked for"]);
  assertEquals(checkCards("nothing", candidates, [{ id: "p1" }], 2), { cards: [], dropped: ["the answer holds no list of cards"] });
});

Deno.test("a student who doesn't study gets no minors or exchanges, and a student who does still gets them", () => {
  assertEquals(filtersFor({ study_stage: "not_a_student" }, []).study_stage, "not_a_student");
  assertEquals(filtersFor({ study_stage: "master" }, []).study_stage, "master");
  assertEquals(filtersFor({}, []).study_stage, null);
  const minor = programme({ id: "MIN-01", type: "Minor / exchange" });
  const course = programme({ id: "CRS-01", type: "Course / training" });
  const notStudying: Filters = { ...noFilters, study_stage: "not_a_student" };
  assertEquals(failedFilter(minor, { ...noFilters, study_stage: "bachelor" }), null);
  assertEquals(failedFilter(minor, notStudying), "study");
  assertEquals(failedFilter(course, notStudying), null);
  assertEquals(failedFilter(minor, noFilters), null);
  const { candidates, removed } = selectCandidates([minor, course], notStudying);
  assertEquals([candidates.map((item) => item.id), removed.study], [["CRS-01"], 1]);
});

Deno.test("who can join, once the team checked it, rules out the study stages it doesn't take", () => {
  const masters = programme({ id: "MAS-01", who_can_join: "Master students only" });
  const bachelors = programme({ id: "BAC-01", who_can_join: "Bachelor students only" });
  const students = programme({ id: "STU-01", who_can_join: "Students only" });
  const graduates = programme({ id: "GRA-01", who_can_join: "Students and recent graduates" });
  const anyone = programme({ id: "ANY-01", who_can_join: "Anyone" });
  const unchecked = programme({ id: "UNC-01", who_can_join: null });
  const all = [masters, bachelors, students, graduates, anyone, unchecked];
  const passing = (stage: StudyStage | null) =>
    all.filter((item) => failedFilter(item, { ...noFilters, study_stage: stage }) === null).map((item) => item.id);

  assertEquals(passing("bachelor"), ["BAC-01", "STU-01", "GRA-01", "ANY-01", "UNC-01"]);
  assertEquals(passing("master"), ["MAS-01", "STU-01", "GRA-01", "ANY-01", "UNC-01"]);
  // Someone who doesn't study may have just graduated, so "students and recent graduates" stays.
  assertEquals(passing("not_a_student"), ["GRA-01", "ANY-01", "UNC-01"]);
  // A student who didn't say whether they study is never filtered on it.
  assertEquals(passing(null), all.map((item) => item.id));
  // A minor needs a place at a university, even when the team marked it "Anyone".
  assertEquals(studyRulesOut({ type: "Minor / exchange", who_can_join: "Anyone" }, "not_a_student"), true);
});
