// The rules of the analysis, in code. Nothing here calls Claude or the database, so every rule
// can be tested directly (analysis_test.ts).
//
// - A point is one sentence plus the student's literal words. A quote that isn't word for word
//   in one of the student's own chat messages is dropped, whatever the guide wrote.
// - A point never holds contact details.
// - A correction by the student replaces the sentence and keeps the original quote.
// - Structured values the recommendations will filter on (hours, language, place, paid) are
//   only saved when a quoted point backs them.
//
// The database checks the first two rules again when an analysis is saved
// (public.check_analysis in the conversation tables migration).

import { FIELDS } from "../sync/vocabulary.ts";
import { hasContactDetails } from "./contact_details.ts";

export const ROUTES = ["island", "land", "on_track"] as const;
export type Route = (typeof ROUTES)[number];

export const CATEGORIES = [
  "enjoy", // what you enjoy
  "energy", // what gives you energy
  "strengths", // what you're good at
  "experience", // what you've done (study, work, volunteering), also from a CV
  "sectors", // a field you lean to, as a hypothesis
  "opportunity_type", // paid work, volunteering, a summer school, a youth organisation, ...
  "time", // how much time, and when
  "practical", // level, language, location, paid or unpaid
  "avoid", // what you don't want
  "archetype", // the work-preferences summary (island route only)
  "doubt", // a doubt or an open choice, kept as a doubt
] as const;
export type Category = (typeof CATEGORIES)[number];

export const PRACTICAL_LANGUAGES = ["Dutch", "English"] as const;
export const PRACTICAL_LOCATIONS = ["Utrecht", "Netherlands", "Online", "International"] as const;
export const PAID_OPTIONS = ["paid_only", "unpaid_ok"] as const;
// Where the student stands in their studies. Someone who is not a student (any more) can't take a
// minor or an exchange: those need a place at a university.
export const STUDY_STAGES = ["bachelor", "master", "not_a_student"] as const;

export const MAX_POINTS = 40;
export const MAX_SECTORS = 3;
export const MAX_POINT_LENGTH = 300;
export const MAX_QUOTE_LENGTH = 500;
export const MAX_CORRECTION_LENGTH = 500;
const MAX_SHORT_TEXT_LENGTH = 120;
const MAX_OPEN_QUESTIONS = 6;
const MAX_OPEN_QUESTION_LENGTH = 200;
const MAX_HOURS_PER_WEEK = 80;

export type Point = {
  id: string;
  category: Category;
  text: string; // one sentence, written by the guide
  quote: string; // the student's literal words
  source: "message" | "cv";
  message_id: string | null; // the chat message the quote comes from (null for a CV quote)
  field: string | null; // for "sectors": which of the 13 fields
  corrected_text: string | null; // the student's own wording, if they corrected the point
  corrected_at: string | null;
};

export type Practical = {
  hours_per_week?: number;
  period?: string;
  languages?: string[];
  locations?: string[];
  paid?: (typeof PAID_OPTIONS)[number];
  study_level?: string;
  study_stage?: (typeof STUDY_STAGES)[number];
};

// The parts of an analysis that change from version to version.
export type AnalysisDraft = {
  points: Point[];
  practical_constraints: Practical;
  avoid: string[];
  open_questions: string[];
};

export type Analysis = AnalysisDraft & {
  id: string;
  conversation_id: string;
  version: number;
  route: Route;
  written_by: "guide" | "student";
  confirmed_at: string | null;
  created_at: string;
};

export type StudentMessage = { id: string; text: string };

export function emptyDraft(): AnalysisDraft {
  return { points: [], practical_constraints: {}, avoid: [], open_questions: [] };
}


// Finding a quote ---------------------------------------------------------------------------------

const SINGLE_QUOTES = "‘’‚‛′`´";
const DOUBLE_QUOTES = "“”„‟″«»";
const DASHES = "‐‑‒–—―";

// Folding makes two texts comparable where only the typing differs: capitals, the kind of quote
// mark or dash, and the amount of white space. Words are never changed. `origin` remembers, for
// every character of the folded text, where it sits in the original.
function fold(text: string): { folded: string; origin: number[] } {
  let folded = "";
  const origin: number[] = [];
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    let piece: string;
    if (/\s/.test(character) || character === "​") piece = " ";
    else if (SINGLE_QUOTES.includes(character)) piece = "'";
    else if (DOUBLE_QUOTES.includes(character)) piece = '"';
    else if (DASHES.includes(character)) piece = "-";
    else piece = character.toLowerCase();
    for (let part = 0; part < piece.length; part++) {
      if (piece[part] === " " && (folded === "" || folded.endsWith(" "))) continue;
      folded += piece[part];
      origin.push(index);
    }
  }
  return { folded, origin };
}

// The guide sometimes wraps a quote in quote marks or ends it with dots. Those are not part of
// what the student typed, so the search also tries the quote without them.
function withoutEdges(folded: string): string {
  return folded.replace(/^["'.… ]+/, "").replace(/["'.… ]+$/, "");
}

export type FoundQuote = { message_id: string; quote: string };

// Looks for the quote in the student's messages, newest first. The answer holds the student's
// text exactly as typed (cut from the message itself), so what is saved and shown is always
// literal. A quote that joins two fragments, or changes a word, is not found.
export function findQuote(quote: string, messages: StudentMessage[]): FoundQuote | null {
  const whole = fold(quote).folded.trim();
  // A quote needs at least two letters or digits. "..." or "!" on its own says nothing.
  const needles = [...new Set([whole, withoutEdges(whole)])]
    .filter((needle) => /[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(needle));
  for (const needle of needles) {
    for (let index = messages.length - 1; index >= 0; index--) {
      const message = messages[index];
      const { folded, origin } = fold(message.text);
      const at = folded.indexOf(needle);
      if (at === -1) continue;
      const start = origin[at];
      let end = origin[at + needle.length - 1] + 1;
      // Don't cut an emoji in half.
      const last = message.text.charCodeAt(end - 1);
      if (last >= 0xd800 && last <= 0xdbff && end < message.text.length) end += 1;
      return { message_id: message.id, quote: message.text.slice(start, end) };
    }
  }
  return null;
}

function sameWords(a: string, b: string): boolean {
  return fold(a).folded.trim() === fold(b).folded.trim();
}


// What the guide sends -----------------------------------------------------------------------------

export type PointInput = { category: string; text: string; quote: string; field: string | null };

export type PracticalInput = {
  hours_per_week: number | null;
  period: string | null;
  languages: string[];
  locations: string[];
  paid: string | null;
  study_level: string | null;
  study_stage?: string | null; // may be missing in an older call: then nothing is said about it
};

export type UpdateInput = {
  add_points: PointInput[];
  replace_points: (PointInput & { id: string })[];
  remove_point_ids: string[];
  practical: PracticalInput | null;
  open_questions: string[] | null;
  present: boolean;
  // True when the student asked for the analysis themself or wants to stop. See tooEarlyForAnalysis.
  student_wants_it_now: boolean;
};

// Checks the shape of a tool call by hand. The answer is the input, or a sentence that says
// what is wrong with it (which goes back to the guide so it can try again).
export function readUpdateInput(input: unknown): UpdateInput | string {
  if (!isObject(input)) return "The input must be an object.";
  const lists = ["add_points", "replace_points", "remove_point_ids"] as const;
  for (const key of lists) {
    if (!Array.isArray(input[key])) return `"${key}" must be a list (use an empty list for none).`;
  }
  const readPoint = (value: unknown, needsId: boolean): string | null => {
    if (!isObject(value)) return "Every point must be an object.";
    for (const key of ["category", "text", "quote"]) {
      if (typeof value[key] !== "string") return `Every point needs "${key}" as text.`;
    }
    if (value.field !== null && typeof value.field !== "string") return `"field" must be text or null.`;
    if (needsId && typeof value.id !== "string") return `Every replaced point needs its "id".`;
    return null;
  };
  for (const point of input.add_points as unknown[]) {
    const problem = readPoint(point, false);
    if (problem) return problem;
  }
  for (const point of input.replace_points as unknown[]) {
    const problem = readPoint(point, true);
    if (problem) return problem;
  }
  if (!(input.remove_point_ids as unknown[]).every((id) => typeof id === "string")) {
    return `"remove_point_ids" must be a list of point ids.`;
  }
  const practical = input.practical;
  if (practical !== null) {
    if (!isObject(practical)) return `"practical" must be an object or null.`;
    const hours = practical.hours_per_week;
    if (hours !== null && typeof hours !== "number") return `"hours_per_week" must be a number or null.`;
    for (const key of ["period", "paid", "study_level"]) {
      if (practical[key] !== null && typeof practical[key] !== "string") return `"${key}" must be text or null.`;
    }
    const stage = practical.study_stage;
    if (stage !== undefined && stage !== null && typeof stage !== "string") return `"study_stage" must be text or null.`;
    for (const key of ["languages", "locations"]) {
      const list = practical[key];
      if (!Array.isArray(list) || !list.every((item) => typeof item === "string")) {
        return `"${key}" must be a list (use an empty list when unknown).`;
      }
    }
  }
  const questions = input.open_questions;
  if (questions !== null && !(Array.isArray(questions) && questions.every((item) => typeof item === "string"))) {
    return `"open_questions" must be a list of texts or null.`;
  }
  if (typeof input.present !== "boolean") return `"present" must be true or false.`;
  if (typeof input.student_wants_it_now !== "boolean") return `"student_wants_it_now" must be true or false.`;
  return input as unknown as UpdateInput;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}


// Applying an update --------------------------------------------------------------------------------

export type DropReason =
  | "unknown_category"
  | "empty_text"
  | "text_too_long"
  | "empty_quote"
  | "quote_too_long"
  | "quote_not_found"
  | "contact_details"
  | "unknown_field"
  | "too_many_sectors"
  | "too_many_points"
  | "duplicate"
  | "unknown_point"
  | "corrected_by_student"
  | "locked_after_confirmation"
  | "not_backed_by_a_point"
  | "invalid_value";

const DROP_EXPLANATIONS: Record<DropReason, string> = {
  unknown_category: "The category does not exist.",
  empty_text: "The sentence is empty.",
  text_too_long: `The sentence is longer than ${MAX_POINT_LENGTH} characters. Keep it to one sentence.`,
  empty_quote: "There is no quote.",
  quote_too_long: `The quote is longer than ${MAX_QUOTE_LENGTH} characters. Quote the part that matters.`,
  quote_not_found:
    "The quote is not word for word in one of the student's own chat messages. Quote one continuous " +
    "fragment exactly as the student typed it, or leave the point out.",
  contact_details: "It holds an email address or a phone number.",
  unknown_field: "A point in the category sectors needs one of the 13 fields, spelled as in the list.",
  too_many_sectors: `There are already ${MAX_SECTORS} sectors. Replace or remove one first.`,
  too_many_points: `The analysis already holds ${MAX_POINTS} points.`,
  duplicate: "The same point is already in the analysis.",
  unknown_point: "There is no point with this id.",
  corrected_by_student: "The student corrected this point. Their wording stays.",
  locked_after_confirmation:
    "The student confirmed the analysis. Points change again only after the student says something new in the chat.",
  not_backed_by_a_point:
    "Not saved: first record a point with the student's quote (category time for hours and period, " +
    "category practical for the others).",
  invalid_value: "The value is not one of the allowed values.",
};

export type Dropped = { what: string; reason: DropReason; explanation: string };

export type UpdateReport = {
  added: { id: string; category: Category }[];
  replaced: string[];
  removed: string[];
  dropped: Dropped[];
  changed: boolean; // false when the update left the analysis exactly as it was
};

export type UpdateOptions = {
  // The version number the new analysis will get. New point ids are built from it, so an id is
  // never used twice in a conversation.
  nextVersion: number;
  // True right after the student confirmed: points stay as they are.
  pointsLocked?: boolean;
};

export function applyUpdate(
  current: AnalysisDraft,
  input: UpdateInput,
  messages: StudentMessage[],
  options: UpdateOptions,
): { draft: AnalysisDraft; report: UpdateReport } {
  let points = current.points.map((point) => ({ ...point }));
  const report: UpdateReport = { added: [], replaced: [], removed: [], dropped: [], changed: false };
  const drop = (what: string, reason: DropReason) => {
    report.dropped.push({ what, reason, explanation: DROP_EXPLANATIONS[reason] });
  };
  const cvQuotes = current.points.filter((point) => point.source === "cv").map((point) => point.quote);

  // Checks one point from the guide. Returns the point as it may be saved, or the reason it is dropped.
  const check = (given: PointInput, others: Point[]): Omit<Point, "id"> | DropReason => {
    const category = given.category as Category;
    if (!CATEGORIES.includes(category)) return "unknown_category";
    const text = given.text.trim();
    if (text === "") return "empty_text";
    if (text.length > MAX_POINT_LENGTH) return "text_too_long";
    if (given.quote.trim() === "") return "empty_quote";
    if (given.quote.length > MAX_QUOTE_LENGTH) return "quote_too_long";

    let source: Point["source"] = "message";
    let messageId: string | null = null;
    let quote: string;
    const found = findQuote(given.quote, messages);
    if (found) {
      quote = found.quote;
      messageId = found.message_id;
    } else {
      // A point may keep resting on the words of an earlier CV point.
      const fromCv = cvQuotes.find((cvQuote) => sameWords(cvQuote, given.quote));
      if (!fromCv) return "quote_not_found";
      quote = fromCv;
      source = "cv";
    }
    if (hasContactDetails(text) || hasContactDetails(quote)) return "contact_details";

    let field: string | null = null;
    if (category === "sectors") {
      field = FIELDS.find((known) => sameWords(known, given.field ?? "")) ?? null;
      if (!field) return "unknown_field";
      if (others.filter((point) => point.category === "sectors").length >= MAX_SECTORS) return "too_many_sectors";
    }
    if (others.some((point) => point.category === category && sameWords(point.text, text))) return "duplicate";
    return { category, text, quote, source, message_id: messageId, field, corrected_text: null, corrected_at: null };
  };

  for (const id of input.remove_point_ids) {
    if (options.pointsLocked) drop(`remove ${id}`, "locked_after_confirmation");
    else if (!points.some((point) => point.id === id)) drop(`remove ${id}`, "unknown_point");
    else {
      points = points.filter((point) => point.id !== id);
      report.removed.push(id);
    }
  }

  for (const given of input.replace_points) {
    const what = `replace ${given.id}`;
    const position = points.findIndex((point) => point.id === given.id);
    if (options.pointsLocked) drop(what, "locked_after_confirmation");
    else if (position === -1) drop(what, "unknown_point");
    else if (points[position].corrected_text !== null) drop(what, "corrected_by_student");
    else {
      const checked = check(given, points.filter((_, index) => index !== position));
      if (typeof checked === "string") drop(what, checked);
      else {
        points[position] = { id: given.id, ...checked };
        report.replaced.push(given.id);
      }
    }
  }

  let number = 0;
  for (const given of input.add_points) {
    const what = `add "${given.text.slice(0, 60)}"`;
    if (options.pointsLocked) drop(what, "locked_after_confirmation");
    else if (points.length >= MAX_POINTS) drop(what, "too_many_points");
    else {
      const checked = check(given, points);
      if (typeof checked === "string") drop(what, checked);
      else {
        number += 1;
        const id = `v${options.nextVersion}p${number}`;
        points.push({ id, ...checked });
        report.added.push({ id, category: checked.category });
      }
    }
  }

  const practical = mergePractical(current.practical_constraints, input.practical, points, drop);

  let openQuestions = current.open_questions;
  if (input.open_questions !== null) {
    openQuestions = [];
    for (const question of input.open_questions.map((item) => item.trim()).filter(Boolean)) {
      if (hasContactDetails(question)) drop("an open question", "contact_details");
      else if (question.length > MAX_OPEN_QUESTION_LENGTH || openQuestions.length >= MAX_OPEN_QUESTIONS) {
        drop("an open question", "invalid_value");
      } else openQuestions.push(question);
    }
  }

  const draft: AnalysisDraft = {
    points,
    practical_constraints: practical,
    avoid: avoidList(points),
    open_questions: openQuestions,
  };
  report.changed = fingerprint(draft) !== fingerprint({ ...current, avoid: avoidList(current.points) });
  return { draft, report };
}

function fingerprint(draft: AnalysisDraft): string {
  return JSON.stringify([draft.points, draft.practical_constraints, draft.avoid, draft.open_questions]);
}

// The values the recommendations will filter on. A new value replaces the old one, and null or an
// empty list leaves it as it was. A value is only saved when a quoted point backs it, so that a
// filter can never appear that the student didn't say anything about.
function mergePractical(
  current: Practical,
  input: PracticalInput | null,
  points: Point[],
  drop: (what: string, reason: DropReason) => void,
): Practical {
  const next: Practical = { ...current };
  if (input === null) return next;
  const backedBy = (category: Category) => points.some((point) => point.category === category);
  const shortText = (value: string | null): string | null | "invalid" => {
    const text = (value ?? "").trim();
    if (text === "") return null;
    if (text.length > MAX_SHORT_TEXT_LENGTH || hasContactDetails(text)) return "invalid";
    return text;
  };
  const save = (key: keyof Practical, value: unknown, category: Category) => {
    if (backedBy(category)) (next as Record<string, unknown>)[key] = value;
    else drop(`practical.${key}`, "not_backed_by_a_point");
  };

  if (input.hours_per_week !== null) {
    const hours = input.hours_per_week;
    if (Number.isInteger(hours) && hours >= 1 && hours <= MAX_HOURS_PER_WEEK) save("hours_per_week", hours, "time");
    else drop("practical.hours_per_week", "invalid_value");
  }
  const period = shortText(input.period);
  if (period === "invalid") drop("practical.period", "invalid_value");
  else if (period !== null) save("period", period, "time");

  const pick = (given: string[], allowed: readonly string[], key: "languages" | "locations") => {
    if (given.length === 0) return;
    const known = allowed.filter((value) => given.some((item) => sameWords(item, value)));
    if (known.length !== new Set(given.map((item) => fold(item).folded.trim())).size) {
      drop(`practical.${key}`, "invalid_value");
      return;
    }
    // Utrecht is in the Netherlands. Next to "Netherlands" it adds nothing, so it is left out.
    // That way Utrecht in the saved list always means: it has to be in or near Utrecht.
    const wide = key === "locations" && known.includes("Netherlands");
    save(key, wide ? known.filter((value) => value !== "Utrecht") : known, "practical");
  };
  pick(input.languages, PRACTICAL_LANGUAGES, "languages");
  pick(input.locations, PRACTICAL_LOCATIONS, "locations");

  if (input.paid !== null) {
    const paid = PAID_OPTIONS.find((option) => option === input.paid);
    if (paid) save("paid", paid, "practical");
    else drop("practical.paid", "invalid_value");
  }
  const level = shortText(input.study_level);
  if (level === "invalid") drop("practical.study_level", "invalid_value");
  else if (level !== null) save("study_level", level, "practical");

  if (input.study_stage !== undefined && input.study_stage !== null) {
    const stage = STUDY_STAGES.find((option) => option === input.study_stage);
    if (stage) save("study_stage", stage, "practical");
    else drop("practical.study_stage", "invalid_value");
  }

  return next;
}

// What the student doesn't want, as a plain list: the sentences of the "avoid" points, in the
// student's own wording where they corrected one.
function avoidList(points: Point[]): string[] {
  return points.filter((point) => point.category === "avoid").map((point) => point.corrected_text ?? point.text);
}


// A correction by the student ------------------------------------------------------------------------

export type CorrectionProblem = "unknown_point" | "empty" | "too_long" | "contact_details";

// The search preferences as the student sets them by hand on the website: what the programme
// search filters on, and when and what they study. Null or an empty list means: nothing said, so
// nothing is filtered on it. The last three may be left out of a request: then they stay as they
// were.
export type PreferencesInput = {
  hours_per_week: number | null;
  languages: string[];
  locations: string[];
  paid: (typeof PAID_OPTIONS)[number] | null;
  period?: string | null;
  study_level?: string | null;
  study_stage?: (typeof STUDY_STAGES)[number] | null;
};

// Reads the preferences out of a request. Anything that isn't one of the known values gives null,
// so nothing the website didn't offer can become a filter.
export function parsePreferences(value: unknown): PreferencesInput | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const given = value as Record<string, unknown>;
  const hours = given.hours_per_week ?? null;
  if (hours !== null && !(Number.isInteger(hours) && (hours as number) >= 1 && (hours as number) <= MAX_HOURS_PER_WEEK)) {
    return null;
  }
  const list = (items: unknown, allowed: readonly string[]): string[] | null => {
    if (!Array.isArray(items) || !items.every((item) => allowed.includes(item as string))) return null;
    // In the fixed order of the known values, and each value once.
    return allowed.filter((item) => items.includes(item));
  };
  const languages = list(given.languages ?? [], PRACTICAL_LANGUAGES);
  const locations = list(given.locations ?? [], PRACTICAL_LOCATIONS);
  if (languages === null || locations === null) return null;
  const paid = given.paid ?? null;
  if (paid !== null && !PAID_OPTIONS.some((option) => option === paid)) return null;
  // A short text of the student's own: trimmed, empty is nothing, never contact details.
  const text = (key: string): string | null | undefined | "invalid" => {
    if (!(key in given)) return undefined;
    const value = given[key];
    if (value === null) return null;
    if (typeof value !== "string") return "invalid";
    const typed = value.trim();
    if (typed === "") return null;
    return typed.length > MAX_SHORT_TEXT_LENGTH || hasContactDetails(typed) ? "invalid" : typed;
  };
  const period = text("period");
  const level = text("study_level");
  if (period === "invalid" || level === "invalid") return null;
  const stage = given.study_stage;
  if (stage !== undefined && stage !== null && !STUDY_STAGES.some((option) => option === stage)) return null;
  return {
    hours_per_week: hours as number | null,
    languages,
    // Utrecht is in the Netherlands, so next to "Netherlands" it adds nothing (see mergePractical).
    locations: locations.includes("Netherlands") ? locations.filter((item) => item !== "Utrecht") : locations,
    paid: paid as PreferencesInput["paid"],
    ...(period !== undefined ? { period } : {}),
    ...(level !== undefined ? { study_level: level } : {}),
    ...(stage !== undefined ? { study_stage: stage as PreferencesInput["study_stage"] } : {}),
  };
}

// The student sets the search preferences themself. These are their own choices, made on the
// website, so they need no quote and they replace what the guide took from the conversation. The
// points stay as they were. `changed` says whether anything is different, so that saving the same
// values twice makes no new version.
export function applyPreferences(
  current: AnalysisDraft,
  input: PreferencesInput,
): { draft: AnalysisDraft; changed: boolean } {
  const before = current.practical_constraints;
  const next: Practical = { ...before };
  if (input.hours_per_week === null) delete next.hours_per_week;
  else next.hours_per_week = input.hours_per_week;
  if (input.languages.length === 0) delete next.languages;
  else next.languages = input.languages;
  if (input.locations.length === 0) delete next.locations;
  else next.locations = input.locations;
  if (input.paid === null) delete next.paid;
  else next.paid = input.paid;
  for (const key of ["period", "study_level", "study_stage"] as const) {
    const value = input[key];
    if (value === undefined) continue;
    if (value === null) delete next[key];
    else (next as Record<string, unknown>)[key] = value;
  }
  const shown = (practical: Practical) =>
    JSON.stringify([
      practical.hours_per_week ?? null,
      practical.languages ?? [],
      practical.locations ?? [],
      practical.paid ?? null,
      practical.period ?? null,
      practical.study_level ?? null,
      practical.study_stage ?? null,
    ]);
  return {
    draft: {
      points: current.points.map((point) => ({ ...point })),
      practical_constraints: next,
      avoid: [...current.avoid],
      open_questions: [...current.open_questions],
    },
    changed: shown(before) !== shown(next),
  };
}

// The student rewrites a point in their own words. The sentence changes. The quote it rested on
// stays, so the screen can show "you said ... and corrected it to ...".
export function applyCorrection(
  current: AnalysisDraft,
  pointId: string,
  newText: string,
  now: Date,
): { draft: AnalysisDraft } | { problem: CorrectionProblem } {
  const text = newText.trim();
  if (!current.points.some((point) => point.id === pointId)) return { problem: "unknown_point" };
  if (text === "") return { problem: "empty" };
  if (text.length > MAX_CORRECTION_LENGTH) return { problem: "too_long" };
  if (hasContactDetails(text)) return { problem: "contact_details" };
  const points = current.points.map((point) =>
    point.id === pointId ? { ...point, corrected_text: text, corrected_at: now.toISOString() } : { ...point }
  );
  return {
    draft: {
      points,
      practical_constraints: { ...current.practical_constraints },
      avoid: avoidList(points),
      open_questions: [...current.open_questions],
    },
  };
}


// Experience from a CV -------------------------------------------------------------------------------

export type ExperienceCandidate = { text: string; quote: string };

// Points the guide took from a CV or pasted experience. The same rules as in the chat: the quote
// must be word for word in the text the student gave, and no point holds contact details.
// `experienceText` is used here and then thrown away. It is never saved.
export function checkExperiencePoints(candidates: ExperienceCandidate[], experienceText: string): Point[] {
  const source: StudentMessage[] = [{ id: "experience", text: experienceText }];
  const points: Point[] = [];
  for (const candidate of candidates) {
    if (points.length >= 8) break;
    const text = candidate.text.trim();
    if (text === "" || text.length > MAX_POINT_LENGTH || candidate.quote.length > MAX_QUOTE_LENGTH) continue;
    const found = findQuote(candidate.quote, source);
    if (!found) continue;
    if (hasContactDetails(text) || hasContactDetails(found.quote)) continue;
    if (points.some((point) => sameWords(point.text, text))) continue;
    points.push({
      id: `v1p${points.length + 1}`,
      category: "experience",
      text,
      quote: found.quote,
      source: "cv",
      message_id: null,
      field: null,
      corrected_text: null,
      corrected_at: null,
    });
  }
  return points;
}


// Enough for an analysis, and enough to offer it -------------------------------------------------------

export const ELEMENTS = [
  "energy", // a point about what gives energy, or what the student enjoys
  "strengths_or_experience",
  "sectors_or_opportunity_type",
  "time", // hours a week, or the period
  "paid_or_unpaid",
  "language",
  "location",
] as const;
export type Element = (typeof ELEMENTS)[number];

// What the analysis still lacks of the minimum (PLAN.md, section 4). An empty list means that an
// analysis can be shown. It does not mean that the guide should offer it: see untouchedSubjects.
export function missingElements(draft: AnalysisDraft): Element[] {
  const has = (...categories: Category[]) => draft.points.some((point) => categories.includes(point.category));
  const practical = draft.practical_constraints;
  const missing: Element[] = [];
  if (!has("energy", "enjoy")) missing.push("energy");
  if (!has("strengths", "experience")) missing.push("strengths_or_experience");
  if (!has("sectors", "opportunity_type")) missing.push("sectors_or_opportunity_type");
  if (practical.hours_per_week === undefined && !practical.period) missing.push("time");
  if (!practical.paid) missing.push("paid_or_unpaid");
  if (!practical.languages?.length) missing.push("language");
  if (!practical.locations?.length) missing.push("location");
  return missing;
}

// How many answers a student gives before the guide can show the analysis on its own initiative,
// on the island and land routes. With fewer answers an analysis is a handful of labels: the guide
// hasn't built a picture of the student yet. Before this number the analysis is only shown when
// the student asked for it or wants to stop (the guide says so with student_wants_it_now). The
// on-track route is short on purpose, and an analysis that was on screen before can always be
// shown again.
export const MIN_ANSWERS_BEFORE_ANALYSIS = 10;

// A student who writes long answers tells as much in six answers as another in ten, and the team's
// testers found the question round too long for them. So the floor is six answers once the
// student's answers together are this long (letters and spaces, about 330 words).
export const MIN_ANSWERS_WHEN_LONG = 6;
export const LONG_ANSWERS_LENGTH = 2000;

// How many answers this student has to give before the guide can show the analysis on its own.
export function answersNeeded(answersLength: number): number {
  return answersLength >= LONG_ANSWERS_LENGTH ? MIN_ANSWERS_WHEN_LONG : MIN_ANSWERS_BEFORE_ANALYSIS;
}

export function tooEarlyForAnalysis(route: Route, answersGiven: number, shownBefore: boolean, answersLength = 0): boolean {
  return route !== "on_track" && !shownBefore && answersGiven < answersNeeded(answersLength);
}

// The subjects a conversation has to touch before the guide offers the analysis, on top of the
// minimum. With only the minimum an analysis is a list of labels: it tells the student what they
// already knew and gives the programme search little to choose on. Code can only see whether a
// subject came up at all. Whether the guide went deep enough on it is up to the instructions and
// the test set.
export const SUBJECTS = ["what_they_are_good_at", "direction", "kind_of_opportunity", "what_they_dont_want"] as const;
export type Subject = (typeof SUBJECTS)[number];

export function untouchedSubjects(draft: AnalysisDraft, route: Route): Subject[] {
  // The on-track route is short on purpose: this student asked to go to the programmes.
  if (route === "on_track") return [];
  const has = (...categories: Category[]) => draft.points.some((point) => categories.includes(point.category));
  const untouched: Subject[] = [];
  if (!has("strengths")) untouched.push("what_they_are_good_at");
  // A direction is a field as a hypothesis, or a doubt between fields.
  if (!has("sectors", "doubt")) untouched.push("direction");
  if (!has("opportunity_type")) untouched.push("kind_of_opportunity");
  if (!has("avoid")) untouched.push("what_they_dont_want");
  return untouched;
}
