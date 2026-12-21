// The rules of the recommendation cards, in code. Nothing here calls Claude or the database, so
// every rule can be tested directly (recommendations_test.ts).
//
// - Hard filters come first: language, place, hours, paid or unpaid, and what the student ruled
//   out. A programme that fails one is never a candidate, whatever Claude would think of it.
// - Claude only chooses among the candidates. A chosen programme that isn't a candidate is dropped.
// - Every why-line rests on one point of the confirmed analysis. A why-line that doesn't name an
//   existing point is dropped, and a card without a valid why-line is dropped with it.
// - How many cards a batch holds is a fixed rule, not Claude's judgement.
//
// The database checks the why-lines a second time (public.check_recommendation in the
// recommendations migration).

import { COSTS, FIELDS, TYPES, WAYS_OF_CONTRIBUTING, WHO_CAN_JOIN } from "../sync/vocabulary.ts";
import type { Point, Practical, STUDY_STAGES } from "./analysis.ts";
import { hasContactDetails } from "./contact_details.ts";

// A programme as the cards need it. The columns come from public.programmes.
export type Programme = {
  id: string;
  name: string;
  type: string;
  host: string | null;
  description: string | null;
  one_liner: string | null;
  url: string | null;
  duration: string | null;
  location_details: string | null;
  costs_details: string | null;
  deadline_details: string | null;
  main_field: string;
  other_fields: string[];
  topics: string[];
  ways_of_contributing: string[];
  skills: string[];
  experience_level: number;
  hours_per_week: string | null;
  costs: string;
  languages: string[];
  location: string;
  deadline_status: string;
  next_deadline: string | null;
  good_fit_for: string;
  who_can_join?: (typeof WHO_CAN_JOIN)[number] | null; // only once the team checked it in the sheet
};

export const PROGRAMME_COLUMNS = [
  "id", "name", "type", "host", "description", "one_liner", "url", "duration", "location_details",
  "costs_details", "deadline_details", "main_field", "other_fields", "topics", "ways_of_contributing",
  "skills", "experience_level", "hours_per_week", "costs", "languages", "location", "deadline_status",
  "next_deadline", "good_fit_for", "who_can_join",
].join(",");


// What the student ruled out -----------------------------------------------------------------------

// The student's "what I don't want" is free text. It can only be a hard filter where it maps onto
// one of the fixed tags of a programme. Each exclusion keeps the sentence it rests on, so the
// website can show the student what was left out and why.
export const EXCLUSION_KINDS = ["type", "field", "way", "costs"] as const;
export type ExclusionKind = (typeof EXCLUSION_KINDS)[number];
export type Exclusion = { kind: ExclusionKind; value: string; avoid: string };

export const EXCLUSION_VALUES: Record<ExclusionKind, readonly string[]> = {
  type: TYPES,
  field: FIELDS,
  way: WAYS_OF_CONTRIBUTING,
  costs: COSTS,
};
export const MAX_EXCLUSIONS = 8;

// Reads Claude's translation of the avoid list. Kept are only exclusions with a known kind, a
// value from that kind's fixed list, and the number of an existing sentence of the student.
export function checkExclusions(input: unknown, avoid: string[]): Exclusion[] {
  const list = (input as { exclusions?: unknown })?.exclusions;
  if (!Array.isArray(list)) return [];
  const kept: Exclusion[] = [];
  for (const item of list) {
    const { kind, value, avoid: number } = (item ?? {}) as { kind?: unknown; value?: unknown; avoid?: unknown };
    if (typeof kind !== "string" || !(EXCLUSION_KINDS as readonly string[]).includes(kind)) continue;
    if (typeof value !== "string" || !EXCLUSION_VALUES[kind as ExclusionKind].includes(value)) continue;
    if (typeof number !== "number" || !Number.isInteger(number) || number < 1 || number > avoid.length) continue;
    if (kept.some((exclusion) => exclusion.kind === kind && exclusion.value === value)) continue;
    kept.push({ kind: kind as ExclusionKind, value, avoid: avoid[number - 1] });
    if (kept.length === MAX_EXCLUSIONS) break;
  }
  return kept;
}


// The hard filters -----------------------------------------------------------------------------------

// The filters of one student. An empty list or null means: the student didn't say, so nothing is
// filtered on it.
export type Filters = {
  languages: string[]; // the languages the student can take part in
  locations: string[]; // where it can take place: Utrecht, Netherlands, Online, International
  hours_per_week: number | null; // the hours a week the student has
  paid_only: boolean; // it has to be paid
  // Whether the student studies, and what. Null when they didn't say: then nothing is filtered on it.
  study_stage: StudyStage | null;
  exclusions: Exclusion[];
};
export type StudyStage = (typeof STUDY_STAGES)[number];

// Programme types that need a place at a university, whatever the sheet says about who can join.
export const NEEDS_ENROLMENT = ["Minor / exchange"];

// Who can join (a column the team checks in the Catalogue), and the study stages it leaves out.
// "Students and recent graduates" leaves nobody out: someone who doesn't study may have just
// graduated, and the guide can't tell.
const LEFT_OUT_BY_WHO_CAN_JOIN: Record<(typeof WHO_CAN_JOIN)[number], readonly StudyStage[]> = {
  "Anyone": [],
  "Students only": ["not_a_student"],
  "Bachelor students only": ["master", "not_a_student"],
  "Master students only": ["bachelor", "not_a_student"],
  "Students and recent graduates": [],
};

// True when the student's study stage rules the programme out.
export function studyRulesOut(programme: Pick<Programme, "type" | "who_can_join">, stage: StudyStage | null): boolean {
  if (stage === null) return false;
  if (stage === "not_a_student" && NEEDS_ENROLMENT.includes(programme.type)) return true;
  const who = programme.who_can_join;
  return who ? (LEFT_OUT_BY_WHO_CAN_JOIN[who] ?? []).includes(stage) : false;
}

export function filtersFor(practical: Practical, exclusions: Exclusion[]): Filters {
  return {
    languages: practical.languages ?? [],
    locations: practical.locations ?? [],
    hours_per_week: typeof practical.hours_per_week === "number" ? practical.hours_per_week : null,
    paid_only: practical.paid === "paid_only",
    study_stage: practical.study_stage ?? null,
    exclusions,
  };
}

// The order in which the filters are tried. A programme counts with the first one it fails.
export const FILTER_NAMES = ["language", "location", "hours", "paid", "study", "avoid"] as const;
export type FilterName = (typeof FILTER_NAMES)[number];

// The hours a week a programme asks, when the sheet says so clearly:
// - a plain number or range: "8", "2-4", "8-16 hours", "15-20 hours (8-10 weeks)"
// - full-time for months or a year, or without a period: a full working week
// Everything else gives null: "flexible", "varies", an empty cell, and "full-time (2 weeks)",
// which is a short period (a summer school) and not hours a week next to a study.
export const FULL_TIME_HOURS = 40;

export function weeklyHours(text: string | null): { min: number; max: number } | null {
  const value = text ?? "";
  if (/^\s*full-time(?:\s*\((?:about\s+)?[\d.,-]+\s*(?:months?|years?)\))?\s*$/i.test(value)) {
    return { min: FULL_TIME_HOURS, max: FULL_TIME_HOURS };
  }
  const match = /^\s*(\d{1,2})(?:\s*-\s*(\d{1,2}))?(?:\s*hours?)?\s*(?:\([^()]*\))?\s*$/i.exec(value);
  if (!match) return null;
  const min = Number(match[1]);
  const max = match[2] === undefined ? min : Number(match[2]);
  return max < min ? null : { min, max };
}

// Where a programme takes place against where the student can be. Place only takes out what the
// student ruled out:
// - Abroad needs the student's yes.
// - Online can be done from anywhere, so it never drops out on place.
// - In the Netherlands, a student who named the Netherlands gets everything. That is the usual
//   case: for a student most of the country is within reach, and the guide only records Utrecht
//   on its own when the student says it has to be in or near Utrecht. Then only Utrecht passes.
//   The sheet can't tell a national programme from one in another city (both say "Netherlands"),
//   so that student loses the national ones too.
// - A programme that is partly in the Netherlands and partly online needs the Netherlands.
function placeFits(location: string, accepted: string[]): boolean {
  switch (location) {
    case "Utrecht":
      return accepted.includes("Utrecht") || accepted.includes("Netherlands");
    case "Netherlands":
    case "Netherlands and online":
      return accepted.includes("Netherlands");
    case "Online":
      return true;
    case "International":
      return accepted.includes("International");
    default:
      return false; // a value we don't know never passes a place filter
  }
}

function excluded(programme: Programme, exclusions: Exclusion[]): boolean {
  const values = (kind: ExclusionKind) => exclusions.filter((item) => item.kind === kind).map((item) => item.value);
  if (values("type").includes(programme.type)) return true;
  if (values("field").includes(programme.main_field)) return true;
  if (values("costs").includes(programme.costs)) return true;
  // A way of contributing rules a programme out only when the programme offers nothing else.
  const ways = values("way");
  return programme.ways_of_contributing.length > 0 && programme.ways_of_contributing.every((way) => ways.includes(way));
}

// The first hard filter a programme fails, or null when it passes all of them.
export function failedFilter(programme: Programme, filters: Filters): FilterName | null {
  // "English and Dutch" in the sheet means the student can take part in either language.
  if (filters.languages.length > 0 && !programme.languages.some((language) => filters.languages.includes(language))) {
    return "language";
  }
  if (filters.locations.length > 0 && !placeFits(programme.location, filters.locations)) return "location";
  // Only clear hours a week can be too much. Unclear hours pass, and Claude weighs them.
  const hours = weeklyHours(programme.hours_per_week);
  if (filters.hours_per_week !== null && hours !== null && hours.min > filters.hours_per_week) return "hours";
  if (filters.paid_only && programme.costs !== "Paid") return "paid";
  if (studyRulesOut(programme, filters.study_stage)) return "study";
  if (excluded(programme, filters.exclusions)) return "avoid";
  return null;
}

export type Selection = {
  candidates: Programme[];
  // How many programmes each filter took out, counted with the first filter they failed.
  removed: Record<FilterName, number>;
};

export function selectCandidates(programmes: Programme[], filters: Filters): Selection {
  const removed: Record<FilterName, number> = { language: 0, location: 0, hours: 0, paid: 0, study: 0, avoid: 0 };
  const candidates: Programme[] = [];
  for (const programme of programmes) {
    const failed = failedFilter(programme, filters);
    if (failed === null) candidates.push(programme);
    else removed[failed] += 1;
  }
  return { candidates, removed };
}

// How many cards a batch holds: five, or eight in the first batch when more than twenty programmes
// pass the filters (PLAN.md, section 4), and never more than there are candidates.
export const BATCH_SIZE = 5;
export const LARGE_FIRST_BATCH_SIZE = 8;
export const LARGE_FIRST_BATCH_FROM = 21;

export function batchSize(candidates: number, batchNumber: number): number {
  const size = batchNumber === 1 && candidates >= LARGE_FIRST_BATCH_FROM ? LARGE_FIRST_BATCH_SIZE : BATCH_SIZE;
  return Math.min(size, candidates);
}

// Closed for this year. The card is still shown, marked "for next year".
export function isClosed(programme: Pick<Programme, "deadline_status">): boolean {
  return programme.deadline_status === "Closed";
}


// The cards Claude chose --------------------------------------------------------------------------

export type Why = { text: string; point_id: string };
export type ChosenCard = { programme_id: string; why: Why[] };

export const MAX_WHY_LINES = 3;
export const MAX_WHY_LENGTH = 300;

// Reads Claude's choice and keeps only what holds up: a programme that is a candidate, once, with
// at least one why-line that names an existing point of the analysis. `dropped` says what was left
// out and why, for the log. It holds ids and reasons only, never text.
export function checkCards(
  input: unknown,
  candidates: Programme[],
  points: Pick<Point, "id">[],
  size: number,
): { cards: ChosenCard[]; dropped: string[] } {
  const list = (input as { cards?: unknown })?.cards;
  const cards: ChosenCard[] = [];
  const dropped: string[] = [];
  if (!Array.isArray(list)) return { cards, dropped: ["the answer holds no list of cards"] };
  const candidateIds = new Set(candidates.map((programme) => programme.id));
  const pointIds = new Set(points.map((point) => point.id));

  for (const item of list) {
    if (cards.length === size) {
      dropped.push("more cards than asked for");
      break;
    }
    const { programme_id: id, why: lines } = (item ?? {}) as { programme_id?: unknown; why?: unknown };
    if (typeof id !== "string" || !candidateIds.has(id)) {
      dropped.push("a programme that is not a candidate");
      continue;
    }
    if (cards.some((card) => card.programme_id === id)) {
      dropped.push(`${id}: chosen twice`);
      continue;
    }
    const why: Why[] = [];
    for (const line of Array.isArray(lines) ? lines : []) {
      const { text, point_id: pointId } = (line ?? {}) as { text?: unknown; point_id?: unknown };
      const sentence = typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
      if (sentence === "" || sentence.length > MAX_WHY_LENGTH || hasContactDetails(sentence)) continue;
      if (typeof pointId !== "string" || !pointIds.has(pointId)) continue;
      why.push({ text: sentence, point_id: pointId });
      if (why.length === MAX_WHY_LINES) break;
    }
    if (why.length === 0) {
      dropped.push(`${id}: no why-line that rests on the analysis`);
      continue;
    }
    cards.push({ programme_id: id, why });
  }
  return { cards, dropped };
}
