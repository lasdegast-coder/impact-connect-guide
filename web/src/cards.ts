// The recommendation cards as the recommend function gives them (the same shapes as in
// supabase/functions/recommend/handler.ts), and the small pieces of logic the cards screen
// needs. Nothing in this file talks to the network, so everything here can be tested directly.

import type { TextKey } from "./i18n";

// Something the student ruled out, as a tag of the programmes database, with the student's own
// sentence it rests on.
export type Exclusion = { kind: "type" | "field" | "way" | "costs"; value: string; avoid: string };

export const FILTER_NAMES = ["language", "location", "hours", "paid", "avoid"] as const;
export type FilterName = (typeof FILTER_NAMES)[number];

// The hard filters that were used. `removed` says how many programmes each one took out.
export type BatchFilters = {
  languages: string[];
  locations: string[];
  hours_per_week: number | null;
  paid_only: boolean;
  exclusions: Exclusion[];
  removed: Record<FilterName, number>;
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
  location: string;
  location_details: string | null;
  hours_per_week: string | null;
  duration: string | null;
  costs: string;
  costs_details: string | null;
  languages: string[];
  deadline_status: string;
  next_deadline: string | null; // as 2027-02-01
};

// One reason why the programme fits, with the student's own words it rests on.
export type WhyLine = { text: string; point_id: string; quote: string | null };

// What a student can say about a card. A like puts the programme on the shortlist.
export type Reaction = "like" | "dislike";

export type Card = {
  id: string;
  position: number;
  reaction: Reaction | null; // empty until the student answers
  closed: boolean; // closed for this year: shown as something for next year
  programme: CardProgramme;
  why: WhyLine[];
};

export type Batch = {
  id: string;
  batch_number: number;
  created_at: string;
  filters: BatchFilters;
  total: number; // programmes in the database
  candidates: number; // programmes that passed the hard filters
  cards: Card[];
};

export type CardsResult = { ok: true; batch: Batch } | { ok: false; code: string };

// Reads the answer of the recommend function. Anything that isn't a batch counts as a failure.
export function readCardsAnswer(body: unknown): CardsResult {
  const answer = (body ?? {}) as { ok?: unknown; code?: unknown; batch?: Partial<Batch> | null };
  if (answer.ok === true && answer.batch && Array.isArray(answer.batch.cards) && typeof answer.batch.filters === "object") {
    return { ok: true, batch: answer.batch as Batch };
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

// The same batch with the answer on one card changed. Null takes the answer back.
export function withReaction(batch: Batch, cardId: string, reaction: Reaction | null): Batch {
  return { ...batch, cards: batch.cards.map((card) => (card.id === cardId ? { ...card, reaction } : card)) };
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
    filters.paid_only || filters.exclusions.length > 0;
}

// The friendly text for what can go wrong while the cards are made.
const ERROR_TEXTS: Record<string, TextKey> = {
  not_signed_in: "errorSignedOut",
  connection: "errorConnection",
  busy: "cardsErrorBusy",
  daily_limit: "cardsErrorDailyLimit",
  not_confirmed: "cardsErrorNotConfirmed",
  not_presented: "cardsErrorNotConfirmed",
  ended: "errorEnded",
};

export function cardsErrorKey(code: string): TextKey {
  return ERROR_TEXTS[code] ?? "cardsErrorFailed";
}
