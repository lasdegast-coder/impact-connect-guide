import { describe, expect, it } from "vitest";
import type { Earlier, Stage, Tracked } from "./tracker";
import { type TrackerState, trackerStore } from "./trackerStore";

const programme = (id: string, stage: Stage = "saved"): Tracked => ({ id, programmeId: `P-${id}`, name: `Programme ${id}`, organisation: "Example", type: "Volunteering", stage });
const before = (id: string): Earlier => ({ cardId: `card-${id}`, conversationId: "closed", reaction: null, programmeId: `P-${id}`, name: `Programme ${id}`, organisation: "Example", type: "Volunteering" });

// A pretend database with a tracker in it. `fail` makes the next save or read fail, and `hold`
// makes reads wait until `release` is called, to see what happens in the meantime.
function pretend(rows: Tracked[], earlier: Earlier[] = []) {
  const database = {
    rows,
    earlier,
    calls: [] as string[],
    failSave: false,
    failRead: false,
    hold: null as Promise<void> | null,
  };
  const backend = {
    loadTracker: async () => {
      database.calls.push("read");
      const found = database.rows.map((row) => ({ ...row }));
      if (database.hold) await database.hold;
      if (database.failRead) throw new Error("no connection");
      return found;
    },
    moveTracked: async (id: string, stage: Stage) => {
      database.calls.push(`move ${id} to ${stage}`);
      if (database.failSave) throw new Error("no connection");
      database.rows = database.rows.map((row) => (row.id === id ? { ...row, stage } : row));
    },
    removeTracked: async (id: string) => {
      database.calls.push(`remove ${id}`);
      if (database.failSave) throw new Error("no connection");
      database.rows = database.rows.filter((row) => row.id !== id);
    },
    loadEarlier: async () => database.earlier.map((item) => ({ ...item })),
    keepEarlier: async (item: Earlier) => {
      database.calls.push(`keep ${item.programmeId}`);
      if (database.failSave) throw new Error("no connection");
      database.rows = [...database.rows, programme(item.programmeId.slice(2))];
    },
    discardEarlier: async () => {
      database.calls.push("discard");
      if (database.failSave) throw new Error("no connection");
      database.earlier = [];
    },
  };
  const seen: TrackerState[] = [];
  const store = trackerStore(backend, "student-1", (state) => seen.push(state));
  return { database, store, seen };
}

const stages = (state: TrackerState) => state.items.map((item) => `${item.id}:${item.stage}`);
// Lets everything that is on its way finish.
const settle = async () => {
  for (let turn = 0; turn < 20; turn++) await Promise.resolve();
};

describe("opening the tracker", () => {
  it("starts with loading and then shows what the database holds", async () => {
    const { store, seen } = pretend([programme("a"), programme("b", "applied")]);
    expect(store.state().status).toBe("loading");
    await store.open();
    expect(store.state().status).toBe("ready");
    expect(stages(store.state())).toEqual(["a:saved", "b:applied"]);
    expect(seen.at(-1)).toBe(store.state());
  });

  it("reads again each time, so a programme that just got a like is there", async () => {
    const { database, store } = pretend([programme("a")]);
    await store.open();
    database.rows = [...database.rows, programme("b")];
    const again = store.open();
    expect(store.state().status).toBe("ready"); // the programmes stay on the screen meanwhile
    expect(stages(store.state())).toEqual(["a:saved"]);
    await again;
    expect(stages(store.state())).toEqual(["a:saved", "b:saved"]);
  });

  it("says so when the tracker can't be read, and reads again when asked", async () => {
    const { database, store } = pretend([programme("a")]);
    database.failRead = true;
    await store.open();
    expect(store.state().status).toBe("error");
    database.failRead = false;
    await store.open();
    expect(store.state().status).toBe("ready");
    expect(stages(store.state())).toEqual(["a:saved"]);
  });

  it("passes nothing on after it was stopped", async () => {
    const { store, seen } = pretend([programme("a")]);
    store.stop();
    await store.open();
    expect(seen).toEqual([]);
  });
});

describe("moving a programme and taking it off", () => {
  it("shows a move at once and saves it", async () => {
    const { database, store } = pretend([programme("a"), programme("b")]);
    await store.open();
    store.move("a", "applied");
    expect(stages(store.state())).toEqual(["a:applied", "b:saved"]);
    await store.saved();
    expect(database.rows.find((row) => row.id === "a")?.stage).toBe("applied");
    expect(store.state().unsaved).toBe(false);
  });

  it("shows a removal at once and saves it", async () => {
    const { database, store } = pretend([programme("a"), programme("b")]);
    await store.open();
    store.remove("a");
    expect(stages(store.state())).toEqual(["b:saved"]);
    await store.saved();
    expect(database.rows.map((row) => row.id)).toEqual(["b"]);
  });

  it("saves quick changes in the order they were made", async () => {
    const { database, store } = pretend([programme("a"), programme("b")]);
    await store.open();
    store.move("a", "applied");
    store.move("a", "in_process");
    store.remove("b");
    expect(stages(store.state())).toEqual(["a:in_process"]);
    await store.saved();
    expect(database.calls.filter((call) => call !== "read")).toEqual(["move a to applied", "move a to in_process", "remove b"]);
    expect(database.rows).toEqual([programme("a", "in_process")]);
  });

  it("tells the student when a change wasn't saved, and goes back to what the database holds", async () => {
    const { database, store } = pretend([programme("a"), programme("b")]);
    await store.open();
    database.failSave = true;
    store.move("a", "applied");
    expect(stages(store.state())).toEqual(["a:applied", "b:saved"]);
    await store.saved();
    await settle();
    expect(store.state().unsaved).toBe(true);
    expect(store.state().status).toBe("ready");
    expect(stages(store.state())).toEqual(["a:saved", "b:saved"]);
  });

  it("takes the message away at the next change and when the tracker opens again", async () => {
    const { database, store } = pretend([programme("a")]);
    await store.open();
    database.failSave = true;
    store.remove("a");
    await store.saved();
    await settle();
    expect(store.state().unsaved).toBe(true);
    expect(stages(store.state())).toEqual(["a:saved"]);

    database.failSave = false;
    store.move("a", "applied");
    expect(store.state().unsaved).toBe(false);
    await store.saved();
    expect(database.rows).toEqual([programme("a", "applied")]);

    database.failSave = true;
    store.move("a", "saved");
    await store.saved();
    await settle();
    expect(store.state().unsaved).toBe(true);
    await store.open();
    expect(store.state().unsaved).toBe(false);
  });

  it("keeps a later change that was saved when an earlier one was not", async () => {
    const { database, store } = pretend([programme("a"), programme("b")]);
    await store.open();
    database.failSave = true;
    store.move("a", "applied");
    await Promise.resolve(); // the first save is on its way and will fail
    database.failSave = false;
    store.remove("b");
    await store.saved();
    await settle();
    expect(store.state().unsaved).toBe(true);
    expect(stages(store.state())).toEqual(["a:saved"]);
    expect(database.rows).toEqual([programme("a")]);
  });

  it("doesn't jump back when the student changes something while the tracker is being read", async () => {
    const { database, store } = pretend([programme("a")]);
    await store.open();
    let release = () => {};
    database.hold = new Promise<void>((done) => {
      release = done;
    });
    const reading = store.open(); // this read sees "saved" and then has to wait
    await settle();
    store.move("a", "applied");
    database.hold = null;
    release();
    await reading;
    expect(stages(store.state())).toEqual(["a:applied"]);
    expect(database.rows).toEqual([programme("a", "applied")]);
  });

  it("says so when the tracker can't be read after a change that wasn't saved", async () => {
    const { database, store } = pretend([programme("a")]);
    await store.open();
    database.failSave = true;
    database.failRead = true;
    store.move("a", "applied");
    await store.saved();
    await settle();
    expect(store.state().status).toBe("error");
    database.failRead = false;
    database.failSave = false;
    await store.open();
    expect(stages(store.state())).toEqual(["a:saved"]);
  });
});

describe("programmes of earlier conversations", () => {
  const names = (state: TrackerState) => state.earlier.map((item) => item.programmeId);

  it("shows the ones that are not on the tracker", async () => {
    const { store } = pretend([programme("a")], [before("a"), before("b")]);
    await store.open();
    expect(names(store.state())).toEqual(["P-b"]);
  });

  it("puts one on the tracker, and shows it there once it is saved", async () => {
    const { store } = pretend([programme("a")], [before("b"), before("c")]);
    await store.open();
    store.keep(store.state().earlier[0]);
    expect(store.state().keeping).toEqual(["P-b"]);
    expect(stages(store.state())).toEqual(["a:saved"]);
    await store.saved();
    await settle();
    expect(stages(store.state())).toEqual(["a:saved", "b:saved"]);
    expect(names(store.state())).toEqual(["P-c"]);
    expect(store.state().keeping).toEqual([]);
  });

  it("asks once when the button is pressed twice", async () => {
    const { database, store } = pretend([], [before("b")]);
    await store.open();
    store.keep(store.state().earlier[0]);
    store.keep(store.state().earlier[0]);
    await store.saved();
    await settle();
    expect(database.calls.filter((call) => call.startsWith("keep"))).toEqual(["keep P-b"]);
  });

  it("gets a programme back that is taken off the tracker", async () => {
    const { store } = pretend([programme("a")], [before("a")]);
    await store.open();
    expect(names(store.state())).toEqual([]);
    store.remove("a");
    await store.saved();
    await settle();
    expect(stages(store.state())).toEqual([]);
    expect(names(store.state())).toEqual(["P-a"]);
  });

  it("throws them all away at once, and leaves the tracker as it is", async () => {
    const { database, store } = pretend([programme("a", "applied")], [before("b"), before("c")]);
    await store.open();
    store.discard();
    expect(names(store.state())).toEqual([]);
    await store.saved();
    expect(database.earlier).toEqual([]);
    expect(stages(store.state())).toEqual(["a:applied"]);
  });

  it("says so when that wasn't saved, and shows them again", async () => {
    const { database, store } = pretend([], [before("b")]);
    await store.open();
    database.failSave = true;
    store.discard();
    await store.saved();
    await settle();
    expect(store.state().unsaved).toBe(true);
    expect(names(store.state())).toEqual(["P-b"]);
    store.keep(store.state().earlier[0]);
    await store.saved();
    await settle();
    expect(store.state().unsaved).toBe(true);
    expect(store.state().keeping).toEqual([]);
    expect(names(store.state())).toEqual(["P-b"]);
  });
});
