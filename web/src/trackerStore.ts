// What the tracker screen holds and what the student does on it, without anything of the screen
// itself, so it can be tested on its own. useTracker.ts connects it to the screen.
//
// The rules:
// - The programmes are read from the database each time the tracker opens, so a programme that
//   just got a like is there.
// - A move or a removal shows at once and is saved behind the scenes, one after the other, so
//   two quick changes arrive in the order they were made.
// - When a change can't be saved the student is told, and the tracker goes back to what the
//   database holds. Nothing is shown as saved that isn't.

import type { Backend } from "./backend";
import { moveTo, type Stage, takeOff, type Tracked } from "./tracker";

export type TrackerState = {
  status: "loading" | "ready" | "error";
  items: Tracked[];
  unsaved: boolean; // true after a move or a removal that could not be saved
};

export const EMPTY_TRACKER: TrackerState = { status: "loading", items: [], unsaved: false };

export type TrackerStore = {
  state(): TrackerState;
  open(): Promise<void>; // called each time the tracker opens, and for "try again"
  move(id: string, stage: Stage): void;
  remove(id: string): void;
  saved(): Promise<void>; // done when every change so far was saved or given up on
  stop(): void; // nothing is passed on after this
};

export function trackerStore(
  backend: Pick<Backend, "loadTracker" | "moveTracked" | "removeTracked">,
  userId: string,
  onChange: (state: TrackerState) => void,
): TrackerStore {
  let state = EMPTY_TRACKER;
  let saving: Promise<void> = Promise.resolve();
  let changes = 0; // the student's changes so far
  let reads = 0; // only the newest read may show what it found
  let stopped = false;

  const set = (next: TrackerState) => {
    state = next;
    if (!stopped) onChange(state);
  };

  // Reads the tracker after the changes that are still on their way. When the student changed
  // something while it was reading, it reads again: otherwise the tracker would jump back.
  async function read(): Promise<void> {
    const mine = ++reads;
    try {
      let items: Tracked[];
      let seen: number;
      do {
        seen = changes;
        await saving;
        items = await backend.loadTracker(userId);
      } while (seen !== changes);
      if (mine === reads) set({ ...state, status: "ready", items });
    } catch {
      if (mine === reads) set({ ...state, status: "error" });
    }
  }

  function change(next: (items: Tracked[]) => Tracked[], save: () => Promise<void>): void {
    changes += 1;
    set({ ...state, items: next(state.items), unsaved: false });
    saving = saving.then(save).catch(() => {
      set({ ...state, unsaved: true });
      void read();
    });
  }

  return {
    state: () => state,
    open() {
      // What was on the screen last time stays there while the newest rows are fetched.
      set({ ...state, status: state.status === "ready" ? "ready" : "loading", unsaved: false });
      return read();
    },
    move: (id, stage) => change((items) => moveTo(items, id, stage), () => backend.moveTracked(id, stage)),
    remove: (id) => change((items) => takeOff(items, id), () => backend.removeTracked(id)),
    saved: () => saving,
    stop() {
      stopped = true;
    },
  };
}
