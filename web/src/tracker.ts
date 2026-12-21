// The tracker: the programmes a student saved, and how far they are with each. There are four
// stages and no others (PLAN.md, section 1): saved, applied, in process and finished. The fourth
// came on 21 December 2026, so that every programme a student finishes becomes a bridge. A like
// puts a programme in "saved". The student moves it along by hand, because applying happens on
// the programme's own website and the guide can't see that.
//
// The rows live in the shortlist table. The database puts a programme there when a card gets a
// like (supabase/migrations/20261213140928_shortlist.sql), and allows the four stages
// (20261221163741_tracker_finished.sql). The website only moves a programme to another stage and
// takes it off (data.ts).

import { deadlineText, safeLink } from "./cards";

export const STAGES = ["saved", "applied", "in_process", "finished"] as const;
export type Stage = (typeof STAGES)[number];

// A programme on the tracker.
export type Tracked = {
  id: string;
  name: string;
  organisation: string | null;
  // The type as the programmes database has it, for example "Volunteering". The tracker shows it
  // in the student's language.
  type: string;
  // The last day to apply, as 2027-02-01. Not every programme has one.
  deadline?: string;
  // The programme's own page.
  url?: string;
  // The copy of the programme's logo in the storage bucket "logos".
  logo?: string;
  stage: Stage;
};

// A row of the shortlist table with its programme, as the database gives it.
export type TrackedRow = {
  id: string;
  stage: string;
  programme: {
    name: string;
    host: string | null;
    type: string;
    url: string | null;
    deadline_status: string;
    next_deadline: string | null;
    logo?: { path: string | null } | null; // from public.programme_logos, made at the sync
  } | null;
};

// What the tracker shows of a row. A deadline is only shown while it is still ahead, and only a
// real web address becomes a link. Null when the row can't be shown.
export function readTracked(row: TrackedRow, today: string): Tracked | null {
  const { programme } = row;
  if (!programme || !STAGES.includes(row.stage as Stage)) return null;
  const deadline = deadlineText(programme, today).date;
  const url = safeLink(programme.url);
  return {
    id: row.id,
    name: programme.name,
    organisation: programme.host,
    type: programme.type,
    ...(deadline ? { deadline } : {}),
    ...(url ? { url } : {}),
    ...(programme.logo?.path ? { logo: programme.logo.path } : {}),
    stage: row.stage as Stage,
  };
}

// The stage after this one, or null at the last stage.
export function nextStage(stage: Stage): Stage | null {
  return STAGES[STAGES.indexOf(stage) + 1] ?? null;
}

// The stage before this one, or null at the first stage.
export function previousStage(stage: Stage): Stage | null {
  return STAGES[STAGES.indexOf(stage) - 1] ?? null;
}

// The programmes of one stage, in the order they were put on the tracker.
export function inStage(items: Tracked[], stage: Stage): Tracked[] {
  return items.filter((item) => item.stage === stage);
}

// Puts one programme in another stage. The others stay as they are.
export function moveTo(items: Tracked[], id: string, stage: Stage): Tracked[] {
  return items.map((item) => (item.id === id ? { ...item, stage } : item));
}

// Takes one programme off the tracker.
export function takeOff(items: Tracked[], id: string): Tracked[] {
  return items.filter((item) => item.id !== id);
}
