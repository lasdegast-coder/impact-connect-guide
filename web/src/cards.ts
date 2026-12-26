// The recommendation cards as the recommend function gives them (the same shapes as in
// supabase/functions/recommend/handler.ts), and the small pieces of logic the cards screen
// needs. Nothing in this file talks to the network, so everything here can be tested directly.

import type { Language, TextKey } from "./i18n";

// Something the student ruled out, as a tag of the programmes database, with the student's own
// sentence it rests on.
export type Exclusion = { kind: "type" | "field" | "way" | "costs"; value: string; avoid: string };

export const FILTER_NAMES = ["language", "location", "hours", "paid", "study", "avoid"] as const;
export type FilterName = (typeof FILTER_NAMES)[number];

// The hard filters that were used. `removed` says how many programmes each one took out. `seen`
// is only there from the second batch on: how many of the programmes that passed the filters
// the student had already been shown.
export type BatchFilters = {
  languages: string[];
  locations: string[];
  hours_per_week: number | null;
  paid_only: boolean;
  // Whether the student studies, and what. From 21 December 2026 (stage 3), together with who can
  // join. A batch from before that day has `not_a_student` instead, or neither.
  study_stage?: "bachelor" | "master" | "not_a_student" | null;
  not_a_student?: boolean;
  exclusions: Exclusion[];
  removed: Record<FilterName, number>; // "study" is missing in a batch from before 21 December 2026
  seen?: number;
};

// Everything on a card about the programme comes from the programmes database.
export type CardProgramme = {
  id: string;
  name: string;
  type: string;
  host: string | null;
  one_liner: string | null;
  description: string | null;
  url: string | null;
  main_field: string;
  other_fields?: string[]; // at most two more fields. Missing from an older recommend function.
  location: string;
  location_details: string | null;
  hours_per_week: string | null;
  duration: string | null;
  costs: string;
  costs_details: string | null;
  languages: string[];
  deadline_status: string;
  next_deadline: string | null; // as 2027-02-01
  // For "More about this programme". Missing from an older recommend function.
  deadline_details?: string | null; // how to sign up, as the team wrote it
  topics?: string[];
  ways_of_contributing?: string[];
  skills?: string[];
  experience_level?: number; // 1 any bachelor student, 2 second year and up, 3 advanced bachelor or master
  good_fit_for?: string;
  // From the sync (21 December 2026). Missing from an older recommend function.
  who_can_join?: string | null; // only once the team checked it in the sheet
  logo_path?: string | null; // the copy of the logo in the storage bucket "logos"
  translation?: { language: Language; texts: Record<string, unknown> } | null; // the free text in the other language
  // Added on 26 December 2026. Missing from an older recommend function.
  saved_by?: number | null; // how many students have it on their tracker, only from five on
};

// A card says how many students saved a programme only from this many on, so nobody can be
// recognised. The recommend function gives no smaller number, and the website checks it again.
export const SAVED_BY_MINIMUM = 5;

// The free texts the sync translates (supabase/functions/sync/translate.ts). The name of the
// programme and of its organisation stay as they are.
const TRANSLATED_TEXTS = ["description", "one_liner", "good_fit_for", "duration", "location_details", "costs_details", "deadline_details"] as const;
const TRANSLATED_LISTS = ["topics", "skills"] as const;

// The programme as this student reads it. When the sync made a translation into the student's
// language, its texts take the place of the original ones, unless the student asked for the
// original. `translated` says whether the student can switch, `shown` whether the translation is
// what they see now.
export function inLanguage(
  programme: CardProgramme,
  language: Language,
  original = false,
): { programme: CardProgramme; translated: boolean; shown: boolean } {
  const translation = programme.translation;
  if (!translation || translation.language !== language) return { programme, translated: false, shown: false };
  if (original) return { programme, translated: true, shown: false };
  const result: CardProgramme = { ...programme };
  for (const key of TRANSLATED_TEXTS) {
    const value = translation.texts[key];
    if (programme[key] && typeof value === "string" && value.trim() !== "") result[key] = value;
  }
  for (const key of TRANSLATED_LISTS) {
    const value = translation.texts[key];
    const before = programme[key] ?? [];
    if (Array.isArray(value) && value.length === before.length && value.every((tag) => typeof tag === "string")) {
      result[key] = value as string[];
    }
  }
  return { programme: result, translated: true, shown: true };
}

// Who can join, as the team checked it. "Anyone" is not shown: it is what a student expects.
export const WHO_CAN_JOIN_TEXTS: Record<string, TextKey> = {
  "Students only": "whoStudents",
  "Bachelor students only": "whoBachelor",
  "Master students only": "whoMaster",
  "Students and recent graduates": "whoGraduates",
};

// The study filter as the filter summary shows it, or null when the search didn't use one.
export function studyFilterText(filters: BatchFilters): TextKey | null {
  if (filters.study_stage === "not_a_student") return "cardsFilterStudyNone";
  if (filters.study_stage === "bachelor") return "cardsFilterStudyBachelor";
  if (filters.study_stage === "master") return "cardsFilterStudyMaster";
  if (filters.not_a_student === true) return "cardsFilterStudyValue";
  return null;
}

// One reason why the programme fits, with the student's own words it rests on.
export type WhyLine = { text: string; point_id: string; quote: string | null };

// What a student can say about a card. A like puts the programme on the shortlist.
export type Reaction = "like" | "dislike";

export type Card = {
  id: string;
  position: number;
  reaction: Reaction | null; // empty until the student answers
  dislike_reason?: string | null; // why it was not for them, in their own words: only on a dislike
  closed: boolean; // closed for this year: shown as something for next year
  programme: CardProgramme;
  why: WhyLine[];
};

// The newest batch of cards of a conversation. After "show more" the cards of the batches
// before it come along in `earlier`, so the shortlist stays whole.
export type Batch = {
  id: string;
  batch_number: number;
  created_at: string;
  filters: BatchFilters;
  total: number; // programmes in the database
  candidates: number; // programmes that passed the hard filters
  cards: Card[];
  earlier: Card[]; // the cards of earlier batches
  left: number; // programmes that passed the filters and were not shown yet
  // True when the student confirmed another version of the analysis since these cards were
  // chosen. `left` was counted with the old one then.
  analysis_changed: boolean;
};

export type CardsResult = { ok: true; batch: Batch } | { ok: false; code: string };

// Reads the answer of the recommend function. Anything that isn't a batch counts as a failure.
export function readCardsAnswer(body: unknown): CardsResult {
  const answer = (body ?? {}) as { ok?: unknown; code?: unknown; batch?: Partial<Batch> | null };
  if (answer.ok === true && answer.batch && Array.isArray(answer.batch.cards) && typeof answer.batch.filters === "object") {
    const batch = answer.batch as Batch;
    // A recommend function from before "show more" gives one batch and nothing about the rest.
    return {
      ok: true,
      batch: {
        ...batch,
        earlier: Array.isArray(batch.earlier) ? batch.earlier : [],
        left: typeof batch.left === "number" ? batch.left : Math.max(0, batch.candidates - batch.cards.length),
        analysis_changed: batch.analysis_changed === true,
      },
    };
  }
  return { ok: false, code: typeof answer.code === "string" ? answer.code : "failed" };
}

export type ReactionResult = { ok: true } | { ok: false; code: string };

// Reads the answer of the recommend function after a like or dislike.
export function readReactionAnswer(body: unknown): ReactionResult {
  const answer = (body ?? {}) as { ok?: unknown; code?: unknown };
  if (answer.ok === true) return { ok: true };
  return { ok: false, code: typeof answer.code === "string" ? answer.code : "failed" };
}

// The same batch with the answer on one card changed. Null takes the answer back. The card can
// be one of an earlier batch: on the shortlist every choice can be undone.
export function withReaction(batch: Batch, cardId: string, reaction: Reaction | null): Batch {
  // A reason belongs to a dislike only, like on the server.
  const change = (cards: Card[]) =>
    cards.map((card) =>
      card.id === cardId ? { ...card, reaction, dislike_reason: reaction === "dislike" ? card.dislike_reason : null } : card,
    );
  return { ...batch, cards: change(batch.cards), earlier: change(batch.earlier) };
}

// Why a programme was not for the student: at most this many letters, the same as on the server
// (MAX_REASON_LENGTH in recommend/handler.ts).
export const MAX_REASON_LENGTH = 300;

// The quick answers to "what didn't fit?". The student can also write their own.
export const REASON_CHOICES: TextKey[] = ["reasonTopic", "reasonKind", "reasonTime", "reasonPlace"];

// The cards the student put aside without saying why. "Show more" asks about these first.
export function withoutReason(cards: Card[]): Card[] {
  return cards.filter((card) => card.reaction === "dislike" && !card.dislike_reason?.trim());
}

// The same batch with the reason on one disliked card changed. Null takes it away.
export function withReason(batch: Batch, cardId: string, reason: string | null): Batch {
  const change = (cards: Card[]) =>
    cards.map((card) => (card.id === cardId && card.reaction === "dislike" ? { ...card, dislike_reason: reason } : card));
  return { ...batch, cards: change(batch.cards), earlier: change(batch.earlier) };
}

// Every card the student was shown in this conversation, in the order they were shown. This is
// what the shortlist is made of.
export function allCards(batch: Batch): Card[] {
  return [...batch.earlier, ...batch.cards];
}

// What the shortlist can offer under the last card:
// - "answer_first": a card has no like or dislike yet. The next batch is chosen with those.
// - "again": the student changed and confirmed the analysis since. A new search is worth it,
//   whatever the count of what is left says.
// - "more": there are programmes that fit and were not shown yet.
// - "none": everything that fits was shown. That is said honestly.
export type MoreOffer = "answer_first" | "again" | "more" | "none";

export function moreOffer(batch: Batch): MoreOffer {
  if (allCards(batch).some((card) => card.reaction === null)) return "answer_first";
  if (batch.analysis_changed) return "again";
  return batch.left > 0 ? "more" : "none";
}

// The card to show after the one at `from`: the next card without an answer, looking onwards
// first and then from the start. Without `from` it is the first card without an answer.
// -1 when every card has an answer.
export function nextOpen(cards: Card[], from = -1): number {
  for (let step = 1; step <= cards.length; step++) {
    const index = (from + step) % cards.length;
    if (cards[index].reaction === null) return index;
  }
  return -1;
}

// How far a card has to be dragged sideways, in pixels, before letting go counts as an answer:
// about a third of the card, and never so far that a phone screen can't reach it.
export function swipeThreshold(width: number): number {
  return Math.max(60, Math.min(140, Math.round(width * 0.3)));
}

// What letting go of a dragged card means. To the right is a like, to the left a dislike, and
// a short drag is nothing: the card goes back to its place.
export function swipeReaction(distance: number, width: number): Reaction | null {
  if (Math.abs(distance) < swipeThreshold(width)) return null;
  return distance > 0 ? "like" : "dislike";
}

// The fixed values of the programmes database and the text the website shows for each. The lists
// themselves live in supabase/functions/sync/vocabulary.ts, and a test checks that every value
// has a text here.
export const TYPE_TEXTS: Record<string, TextKey> = {
  "Fellowship / programme": "typeFellowship",
  "Network / community": "typeNetwork",
  "Course / training": "typeCourse",
  "Student consultancy": "typeConsultancy",
  "Paid job / traineeship": "typePaidJob",
  "Competition / challenge": "typeCompetition",
  "Volunteering": "typeVolunteering",
  "Youth organisation": "typeYouth",
  "Summer school": "typeSummerSchool",
  "Minor / exchange": "typeMinor",
};

export const COSTS_TEXTS: Record<string, TextKey> = {
  "Free": "costsFree",
  "Costs money": "costsCostsMoney",
  "Paid": "costsPaid",
  "Free (prize money)": "costsPrize",
};

export const PLACE_TEXTS: Record<string, TextKey> = {
  "Utrecht": "valueUtrecht",
  "Netherlands": "valueInNetherlands",
  "Online": "valueOnline",
  "International": "valueInternational",
  "Netherlands and online": "valueNetherlandsAndOnline",
};

export const LANGUAGE_TEXTS: Record<string, TextKey> = { Dutch: "valueDutch", English: "valueEnglish" };

// Who a programme is meant for, by the experience level in the Catalogue
// (skills/add-programme-to-database/SKILL.md).
export const LEVEL_TEXTS: Record<number, TextKey> = { 1: "cardsLevel1", 2: "cardsLevel2", 3: "cardsLevel3" };

// What "More about this programme" holds: the full description when the card shows the one-liner,
// and the Catalogue's tags. Empty parts are left out, so an empty list means: no such block.
export function moreAbout(programme: CardProgramme): { name: TextKey; text: string }[] {
  const parts: { name: TextKey; text: string }[] = [];
  const description = (programme.description ?? "").trim();
  if (programme.one_liner && description && description !== programme.one_liner.trim()) {
    parts.push({ name: "cardsAboutFull", text: description });
  }
  if (programme.good_fit_for?.trim()) parts.push({ name: "cardsForWhom", text: programme.good_fit_for.trim() });
  const list = (items: string[] | undefined) => (items ?? []).map((item) => item.trim()).filter(Boolean).join(", ");
  if (list(programme.ways_of_contributing)) parts.push({ name: "cardsWays", text: list(programme.ways_of_contributing) });
  if (list(programme.topics)) parts.push({ name: "cardsTopics", text: list(programme.topics) });
  if (list(programme.skills)) parts.push({ name: "cardsSkills", text: list(programme.skills) });
  if (programme.deadline_details?.trim()) parts.push({ name: "cardsSignUp", text: programme.deadline_details.trim() });
  return parts;
}

// What the card says about the programme: the one-liner when the sheet has one, otherwise the
// description.
export function aboutText(programme: Pick<CardProgramme, "one_liner" | "description">): string {
  return (programme.one_liner ?? programme.description ?? "").trim();
}

// From this length on the card shows the start of the text with "Read more".
export const LONG_TEXT = 280;

// The start of a long text, cut at the end of a word.
export function shortened(text: string): string {
  if (text.length <= LONG_TEXT) return text;
  const cut = text.slice(0, LONG_TEXT);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), LONG_TEXT - 40)).replace(/[\s,.:]+$/, "")}…`;
}

// Only a real web address becomes a link.
export function safeLink(url: string | null): string | null {
  return url && /^https?:\/\//i.test(url.trim()) ? url.trim() : null;
}

// The hours as the card shows them. The sheet holds them as free text. A plain number or range
// becomes "2-4 hours a week", the two common words get a translation, and everything else is
// shown as the team wrote it. Null when the sheet says nothing.
export function hoursText(hours: string | null): { key: TextKey; hours?: string } | { text: string } | null {
  const value = (hours ?? "").trim();
  if (value === "") return null;
  const plain = /^(\d{1,2}(?:\s*-\s*\d{1,2})?)(?:\s*hours?)?$/i.exec(value);
  if (plain) return { key: "cardsHoursPerWeek", hours: plain[1].replace(/\s+/g, "") };
  if (/^flexible$/i.test(value)) return { key: "cardsHoursFlexible" };
  if (/^varies$/i.test(value)) return { key: "cardsHoursVaries" };
  return { text: value };
}

// What the card says about applying. A date is only shown while it is still ahead.
export function deadlineText(
  programme: Pick<CardProgramme, "deadline_status" | "next_deadline">,
  today: string, // as 2026-12-12
): { key: TextKey; date: string | null } {
  if (programme.deadline_status === "Closed") return { key: "cardsDeadlineClosed", date: null };
  if (programme.next_deadline && programme.next_deadline >= today) return { key: "cardsDeadlineDate", date: programme.next_deadline };
  if (programme.deadline_status === "Open") return { key: "cardsDeadlineOpen", date: null };
  if (programme.deadline_status === "Rolling") return { key: "cardsDeadlineRolling", date: null };
  if (programme.deadline_status === "Not announced") return { key: "cardsDeadlineNotAnnounced", date: null };
  return { key: "cardsDeadlineUnknown", date: null };
}

// True when the student gave at least one practical point or ruled something out.
export function hasFilters(filters: BatchFilters): boolean {
  return filters.languages.length > 0 || filters.locations.length > 0 || filters.hours_per_week !== null ||
    filters.paid_only || studyFilterText(filters) !== null || filters.exclusions.length > 0;
}

// The friendly text for what can go wrong while the cards are made.
const ERROR_TEXTS: Record<string, TextKey> = {
  not_signed_in: "errorSignedOut",
  connection: "errorConnection",
  busy: "cardsErrorBusy",
  out_of_budget: "cardsErrorOutOfBudget",
  daily_limit: "cardsErrorDailyLimit",
  not_confirmed: "cardsErrorNotConfirmed",
  not_presented: "cardsErrorNotConfirmed",
  ended: "errorEnded",
  not_answered: "cardsErrorNotAnswered",
  nothing_left: "moreNoneText",
  contact_details: "errorContactDetails", // in a reason with a dislike
};

export function cardsErrorKey(code: string): TextKey {
  return ERROR_TEXTS[code] ?? "cardsErrorFailed";
}
