import { describe, expect, it } from "vitest";
import { archHalves, archPath, bridgeWidth, buildOrder, buildTime, LOGO, type Piece, type PieceKind, PIER, pierPoints, PITCH, SPANS } from "./bridge";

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
    expect(bridgeWidth()).toBe(353.24);
  });

  it("has the shape of the bridge in the logo", () => {
    const { width, ground, pierTop, outer, inner, outerAtPierTop, innerAtGround, arch } = LOGO;
    // Both edges of the arch belong to ellipses with the same middle, under the ground.
    const middle = (rx: number, ry: number, half: number, y: number) => y + Math.sqrt(1 - (half / rx) ** 2) * ry;
    const outerMiddle = middle(outer.rx, outer.ry, width / 2 - outerAtPierTop, pierTop);
    const innerMiddle = middle(inner.rx, inner.ry, width / 2 - innerAtGround, ground);
    expect(Math.abs(outerMiddle - innerMiddle)).toBeLessThan(0.1);
    // The arch is as thick at its top as the deck, and taller than half a circle would be.
    expect(innerMiddle - inner.ry - (outerMiddle - outer.ry)).toBeCloseTo(arch.thickness, 1);
    expect(outer.ry).toBeGreaterThan(outer.rx);
    // The line through the middle lies halfway between the two edges.
    expect(arch.rx).toBeCloseTo((outer.rx + inner.rx) / 2, 1);
    expect(arch.ry).toBeCloseTo((outer.ry + inner.ry) / 2, 1);
    expect(archPath()).toMatch(/^M 0 81\.79 L 0 56\.56 L 10\.69 56\.56 A 67\.19 93\.35 0 0 1 113\.31 56\.56 .* Z$/);
    expect(archHalves().whole).toBe("M 4.55 81.79 A 62.55 88.64 0 0 1 119.45 81.79");
  });

  it("puts two arches on one pier without either standing in the other's opening", () => {
    // The next arch starts exactly where the inside of the one before meets the ground.
    expect(PITCH + PIER).toBe(LOGO.width);
    expect(PIER).toBe(LOGO.innerAtGround);
    expect(pierPoints(0)).toBe("0,56.56 10.69,56.56 9.38,81.79 0,81.79");
    expect(pierPoints(1)).toBe("113.31,56.56 125.31,56.56 124,81.79 114.62,81.79");
    expect(pierPoints(SPANS)).toBe("342.55,56.56 353.24,56.56 353.24,81.79 343.86,81.79");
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
