import { describe, expect, it } from "vitest";
import migration from "../../supabase/migrations/20261221163741_tracker_finished.sql?raw";
import {
  type EarlierRow,
  inStage,
  moveTo,
  nextStage,
  notOnTracker,
  previousStage,
  readEarlier,
  readTracked,
  STAGES,
  takeOff,
  type Tracked,
  type TrackedRow,
} from "./tracker";

const items: Tracked[] = [
  { id: "p1", programmeId: "CHA-01", name: "Climate challenge", organisation: "Example", type: "Competition / challenge", stage: "saved" },
  { id: "p2", programmeId: "TRA-01", name: "Circular traineeship", organisation: "Example", type: "Traineeship", stage: "saved" },
  { id: "p3", programmeId: "FEL-01", name: "Energy fellowship", organisation: null, type: "Fellowship", stage: "applied" },
];
const names = (list: Tracked[]) => list.map((item) => item.id);

describe("the stages", () => {
  it("are saved, applied, in process and finished, and no others", () => {
    expect(STAGES).toEqual(["saved", "applied", "in_process", "finished"]);
  });

  it("are the same as the ones the database allows", () => {
    const allowed = migration.match(/check \(stage in \(([^)]*)\)\)/)?.[1] ?? "";
    expect([...allowed.matchAll(/'([a-z_]+)'/g)].map((match) => match[1])).toEqual([...STAGES]);
  });

  it("follow each other in that order", () => {
    expect(nextStage("saved")).toBe("applied");
    expect(nextStage("applied")).toBe("in_process");
    expect(nextStage("in_process")).toBe("finished");
    expect(previousStage("finished")).toBe("in_process");
    expect(previousStage("in_process")).toBe("applied");
    expect(previousStage("applied")).toBe("saved");
  });

  it("stop at both ends", () => {
    expect(nextStage("finished")).toBeNull();
    expect(previousStage("saved")).toBeNull();
  });
});

describe("the tracker", () => {
  it("shows the programmes of one stage, in the order they were added", () => {
    expect(names(inStage(items, "saved"))).toEqual(["p1", "p2"]);
    expect(names(inStage(items, "applied"))).toEqual(["p3"]);
    expect(inStage(items, "in_process")).toEqual([]);
  });

  it("moves one programme to another stage and leaves the rest", () => {
    const moved = moveTo(items, "p1", "applied");
    expect(names(inStage(moved, "saved"))).toEqual(["p2"]);
    expect(names(inStage(moved, "applied"))).toEqual(["p1", "p3"]);
  });

  it("can move a programme back", () => {
    expect(names(inStage(moveTo(items, "p3", "saved"), "saved"))).toEqual(["p1", "p2", "p3"]);
  });

  it("takes one programme off", () => {
    expect(names(takeOff(items, "p2"))).toEqual(["p1", "p3"]);
  });

  it("changes nothing for a programme that isn't on it", () => {
    expect(moveTo(items, "nope", "applied")).toEqual(items);
    expect(takeOff(items, "nope")).toEqual(items);
  });

  it("never changes the list it was given", () => {
    moveTo(items, "p1", "in_process");
    takeOff(items, "p1");
    expect(items[0].stage).toBe("saved");
    expect(items).toHaveLength(3);
  });
});

describe("a row of the database", () => {
  const row: TrackedRow = {
    id: "row-1",
    stage: "applied",
    programme: { id: "CHA-01", name: "Climate challenge", host: "Example", type: "Competition / challenge", url: "https://example.org/challenge", deadline_status: "Open", next_deadline: "2027-02-01" },
  };
  const today = "2026-12-13";

  it("becomes what the tracker shows", () => {
    expect(readTracked(row, today)).toEqual({
      id: "row-1",
      programmeId: "CHA-01",
      name: "Climate challenge",
      organisation: "Example",
      type: "Competition / challenge",
      deadline: "2027-02-01",
      url: "https://example.org/challenge",
      stage: "applied",
    });
  });

  it("keeps the logo the sync found, when there is one", () => {
    const withLogo = { ...row, programme: { ...row.programme!, logo: { path: "IDP-01-0123456789ab.png" } } };
    expect(readTracked(withLogo, today)?.logo).toBe("IDP-01-0123456789ab.png");
    expect(readTracked({ ...row, programme: { ...row.programme!, logo: null } }, today)?.logo).toBeUndefined();
    expect(readTracked(row, today)?.logo).toBeUndefined();
  });

  it("shows a deadline only while it is still ahead", () => {
    expect(readTracked(row, "2027-02-01")?.deadline).toBe("2027-02-01");
    expect(readTracked(row, "2027-02-02")?.deadline).toBeUndefined();
    expect(readTracked({ ...row, programme: { ...row.programme!, next_deadline: null } }, today)?.deadline).toBeUndefined();
    expect(readTracked({ ...row, programme: { ...row.programme!, deadline_status: "Closed" } }, today)?.deadline).toBeUndefined();
  });

  it("only makes a link of a real web address", () => {
    expect(readTracked({ ...row, programme: { ...row.programme!, url: "javascript:alert(1)" } }, today)?.url).toBeUndefined();
    expect(readTracked({ ...row, programme: { ...row.programme!, url: null } }, today)?.url).toBeUndefined();
  });

  it("can do without an organisation", () => {
    expect(readTracked({ ...row, programme: { ...row.programme!, host: null } }, today)?.organisation).toBeNull();
  });

  it("is left out when its programme is gone or its stage is not one of the four", () => {
    expect(readTracked({ ...row, programme: null }, today)).toBeNull();
    expect(readTracked({ ...row, stage: "rejected" }, today)).toBeNull();
  });
});

describe("the programmes of earlier conversations", () => {
  const today = "2026-12-26";
  const row = (id: string, programme: string, reaction: EarlierRow["reaction"] = null): EarlierRow => ({
    id,
    conversation_id: "closed",
    reaction,
    programme: { id: programme, name: `Programme ${programme}`, host: null, type: "Volunteering", url: "https://example.org", deadline_status: "Rolling", next_deadline: null },
  });

  it("show each programme once, with its newest card", () => {
    const found = readEarlier([row("new", "A", "like"), row("other", "B"), row("old", "A", "dislike")], today);
    expect(found.map((item) => [item.cardId, item.programmeId, item.reaction])).toEqual([["new", "A", "like"], ["other", "B", null]]);
    expect(found[0].url).toBe("https://example.org");
  });

  it("have what was not for the student at the end", () => {
    expect(readEarlier([row("1", "A", "dislike"), row("2", "B"), row("3", "C", "like")], today).map((item) => item.programmeId)).toEqual(["B", "C", "A"]);
  });

  it("leave out a programme that is gone, and what is on the tracker", () => {
    expect(readEarlier([{ ...row("1", "A"), programme: null }], today)).toEqual([]);
    const found = readEarlier([row("1", "CHA-01"), row("2", "B")], today);
    expect(notOnTracker(found, items).map((item) => item.programmeId)).toEqual(["B"]);
  });
});
