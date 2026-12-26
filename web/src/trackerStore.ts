// What the tracker screen holds and what the student does on it, without anything of the screen
// itself, so it can be tested on its own. useTracker.ts connects it to the screen.
//
// The rules:
// - The programmes are read from the database each time the tracker opens, so a programme that
//   just got a like is there.
// - A move or a removal shows at once and is saved behind the scenes, one after the other, so
//   two quick changes arrive in the order they were made.
// - The programmes of earlier conversations are read along with it. Putting one on the tracker
//   shows once it is saved, because only the database knows its new row. Throwing them all away
//   shows at once, like a removal.
// - When a change can't be saved the student is told, and the tracker goes back to what the
//   database holds. Nothing is shown as saved that isn't.

import type { Backend } from "./backend";
import { type Earlier, moveTo, notOnTracker, type Stage, takeOff, type Tracked } from "./tracker";

export type TrackerState = {
  status: "loading" | "ready" | "error";
  items: Tracked[];
  earlier: Earlier[]; // from closed conversations, without what is on the tracker
  keeping: string[]; // the programmes of `earlier` that are on their way to the tracker
  unsaved: boolean; // true after a change that could not be saved
};

export const EMPTY_TRACKER: TrackerState = { status: "loading", items: [], earlier: [], keeping: [], unsaved: false };

export type TrackerStore = {
  state(): TrackerState;
  open(): Promise<void>; // called each time the tracker opens, and for "try again"
  move(id: string, stage: Stage): void;
  remove(id: string): void;
  keep(item: Earlier): void;
  discard(): void;
  saved(): Promise<void>; // done when every change so far was saved or given up on
  stop(): void; // nothing is passed on after this
};

export function trackerStore(
  backend: Pick<Backend, "loadTracker" | "moveTracked" | "removeTracked" | "loadEarlier" | "keepEarlier" | "discardEarlier">,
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
  // something while it was reading, it reads again: otherwise the tracker would jump back. So when
  // it shows what it found, nothing is on its way any more, also not to the tracker.
  async function read(): Promise<void> {
    const mine = ++reads;
    try {
      let items: Tracked[];
      let all: Earlier[];
      let seen: number;
      do {
        seen = changes;
        await saving;
        [items, all] = await Promise.all([backend.loadTracker(userId), backend.loadEarlier(userId)]);
      } while (seen !== changes);
      if (mine === reads) set({ ...state, status: "ready", items, earlier: notOnTracker(all, items), keeping: [] });
    } catch {
      if (mine === reads) set({ ...state, status: "error", keeping: [] });
    }
  }

  function change(next: (now: TrackerState) => Partial<TrackerState>, save: () => Promise<void>): void {
    changes += 1;
    set({ ...state, ...next(state), unsaved: false });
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
    move: (id, stage) => change(({ items }) => ({ items: moveTo(items, id, stage) }), () => backend.moveTracked(id, stage)),
    // A programme of an earlier conversation goes back to the earlier ones when it is taken off,
    // so the page is read again after that.
    remove: (id) =>
      change(({ items }) => ({ items: takeOff(items, id) }), async () => {
        await backend.removeTracked(id);
        void read();
      }),
    keep(item) {
      if (state.keeping.includes(item.programmeId)) return;
      change(({ keeping }) => ({ keeping: [...keeping, item.programmeId] }), async () => {
        await backend.keepEarlier(item);
        void read();
      });
    },
    discard: () => change(() => ({ earlier: [] }), () => backend.discardEarlier(userId)),
    saved: () => saving,
    stop() {
      stopped = true;
    },
  };
}
