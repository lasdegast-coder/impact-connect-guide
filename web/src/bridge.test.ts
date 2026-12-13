import { describe, expect, it } from "vitest";
import { bridgeWidth, buildOrder, buildTime, type Piece, type PieceKind, SPANS } from "./bridge";

const pieces = buildOrder();
const find = (kind: PieceKind, index: number): Piece => {
  const piece = pieces.find((one) => one.kind === kind && one.index === index);
  if (!piece) throw new Error(`no ${kind} ${index}`);
  return piece;
};
const end = (piece: Piece) => piece.start + piece.duration;

describe("the bridge on the waiting screen", () => {
  it("has three arches under one deck, on four piers", () => {
    expect(SPANS).toBe(3);
    expect(pieces.filter((piece) => piece.kind === "arch")).toHaveLength(3);
    expect(pieces.filter((piece) => piece.kind === "keystone")).toHaveLength(3);
    expect(pieces.filter((piece) => piece.kind === "deck")).toHaveLength(3);
    expect(pieces.filter((piece) => piece.kind === "pier")).toHaveLength(4);
    expect(bridgeWidth()).toBe(352);
  });

  it("is built one piece at a time", () => {
    for (let index = 1; index < pieces.length; index += 1) {
      expect(pieces[index].start).toBeGreaterThanOrEqual(end(pieces[index - 1]) - 0.05);
    }
  });

  it("puts nothing on something that is not there yet", () => {
    for (let span = 0; span < SPANS; span += 1) {
      const arch = find("arch", span);
      expect(arch.start).toBeGreaterThanOrEqual(end(find("pier", span)));
      expect(arch.start).toBeGreaterThanOrEqual(end(find("pier", span + 1)));
      expect(find("keystone", span).start).toBeGreaterThanOrEqual(end(arch) - 0.05);
      expect(find("deck", span).start).toBeGreaterThanOrEqual(end(find("keystone", span)));
    }
  });

  it("goes from left to right", () => {
    expect(find("deck", 0).start).toBeLessThan(find("pier", 2).start);
    expect(find("deck", 1).start).toBeLessThan(find("pier", 3).start);
  });

  it("takes about as long as the real search, between 20 and 35 seconds", () => {
    expect(buildTime(pieces)).toBeGreaterThan(20);
    expect(buildTime(pieces)).toBeLessThan(35);
  });

  it("can have another number of arches", () => {
    expect(buildOrder(1).map((piece) => piece.kind)).toEqual(["pier", "pier", "arch", "keystone", "deck"]);
    expect(buildTime([])).toBe(0);
  });
});
