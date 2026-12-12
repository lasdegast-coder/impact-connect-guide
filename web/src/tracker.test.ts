import { describe, expect, it } from "vitest";
import { inStage, moveTo, nextStage, previousStage, STAGES, takeOff, type Tracked } from "./tracker";

const items: Tracked[] = [
  { id: "p1", name: "Climate challenge", organisation: "Example", kind: "Challenge", stage: "saved" },
  { id: "p2", name: "Circular traineeship", organisation: "Example", kind: "Traineeship", stage: "saved" },
  { id: "p3", name: "Energy fellowship", organisation: "Example", kind: "Fellowship", stage: "applied" },
];
const names = (list: Tracked[]) => list.map((item) => item.id);

describe("the stages", () => {
  it("are saved, applied and in process, and no others", () => {
    expect(STAGES).toEqual(["saved", "applied", "in_process"]);
  });

  it("follow each other in that order", () => {
    expect(nextStage("saved")).toBe("applied");
    expect(nextStage("applied")).toBe("in_process");
    expect(previousStage("in_process")).toBe("applied");
    expect(previousStage("applied")).toBe("saved");
  });

  it("stop at both ends", () => {
    expect(nextStage("in_process")).toBeNull();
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
