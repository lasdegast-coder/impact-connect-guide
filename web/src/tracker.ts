// The tracker: the programmes a student saved, and how far they are with each. There are three
// stages and no others, on purpose (PLAN.md, section 1): saved, applied, in process. A like puts
// a programme in "saved". The student moves it along by hand, because applying happens on the
// programme's own website and the guide can't see that.
//
// For now the tracker only holds something on the demo page. A like is kept on the
// recommendation card (cards.ts). Filling the real tracker from the likes is a later step of
// phase 3.

export const STAGES = ["saved", "applied", "in_process"] as const;
export type Stage = (typeof STAGES)[number];

// A programme on the tracker.
export type Tracked = {
  id: string;
  name: string;
  organisation: string;
  kind: string;
  // The last day to apply, as 2027-02-01. Not every programme has one.
  deadline?: string;
  // The programme's own page.
  url?: string;
  stage: Stage;
};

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
