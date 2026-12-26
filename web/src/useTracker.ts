// Connects the tracker screen to the tracker's state (trackerStore.ts). The programmes are read
// again each time the tracker opens.

import { useEffect, useRef, useState } from "react";
import type { Backend } from "./backend";
import type { Earlier, Stage } from "./tracker";
import { EMPTY_TRACKER, type TrackerState, type TrackerStore, trackerStore } from "./trackerStore";

export type Tracker = TrackerState & {
  move(id: string, stage: Stage): void;
  remove(id: string): void;
  keep(item: Earlier): void;
  discard(): void;
  retry(): void;
};

export function useTracker(userId: string | null, backend: Backend, open: boolean): Tracker {
  const [state, setState] = useState<TrackerState>(EMPTY_TRACKER);
  const store = useRef<TrackerStore | null>(null);

  // One store per signed-in student.
  useEffect(() => {
    setState(EMPTY_TRACKER);
    if (!userId) {
      store.current = null;
      return;
    }
    const made = trackerStore(backend, userId, setState);
    store.current = made;
    return () => made.stop();
  }, [userId, backend]);

  useEffect(() => {
    if (open) void store.current?.open();
  }, [open, userId, backend]);

  return {
    ...state,
    move: (id, stage) => store.current?.move(id, stage),
    remove: (id) => store.current?.remove(id),
    keep: (item) => store.current?.keep(item),
    discard: () => store.current?.discard(),
    retry: () => void store.current?.open(),
  };
}
