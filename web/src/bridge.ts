// The bridge of Impact Connect's logo, and the bridge that builds itself while the student waits
// for the cards (components/BridgeBuilding.tsx), with three arches under one deck as on the brand
// board. This file holds the shapes, the order and the times, so they can be tested.

// The bridge as it is in the logo, measured on 21 December 2026 on the logo file in the team's
// Drive (logo-lockup-donker.png) and drawn 124 wide. The arch is not half a circle: it is the top
// of a tall ellipse whose middle lies under the ground, so it rises a little steeper than a
// circle. Its piers stand straight on the outside, and the inside of the arch runs down to the
// ground. Every bridge on the website is drawn from these numbers.
export const LOGO = {
  width: 124,
  height: 82,
  deck: 9.29, // how thick the deck is
  keystone: { x: 56.5, y: 19.08, width: 11, height: 5.4 }, // the small block on top of the arch
  pierTop: 56.56, // where the piers start
  ground: 81.79,
  outer: { rx: 67.19, ry: 93.35 }, // the outside of the arch
  inner: { rx: 57.91, ry: 83.92 }, // the inside of the arch
  outerAtPierTop: 10.69, // how far in the outside of the arch meets the top of a pier
  innerAtGround: 9.38, // how far in the inside of the arch meets the ground
  arch: { rx: 62.55, ry: 88.64, thickness: 9.43 }, // the line through the middle of the arch
  archFoot: 4.55, // how far in that line meets the ground
};

// The arch with its two piers, as one shape.
export function archPath(x: number = 0): string {
  const { width, ground, pierTop, outer, inner, outerAtPierTop: top, innerAtGround: foot } = LOGO;
  return [
    `M ${x} ${ground} L ${x} ${pierTop} L ${x + top} ${pierTop}`,
    `A ${outer.rx} ${outer.ry} 0 0 1 ${round(x + width - top)} ${pierTop}`,
    `L ${x + width} ${pierTop} L ${x + width} ${ground} L ${round(x + width - foot)} ${ground}`,
    `A ${inner.rx} ${inner.ry} 0 0 0 ${round(x + foot)} ${ground} Z`,
  ].join(" ");
}

export const SPANS = 3;

// Two arches next to each other stand on one pier: the next arch starts where the inside of the
// one before meets the ground, so neither stands in the other's opening. Every next arch adds
// PITCH, and PIER is how much two arches share.
export const PIER = LOGO.innerAtGround;
export const PITCH = round(LOGO.width - PIER);
export const HEIGHT = LOGO.height;

export function bridgeWidth(spans: number = SPANS): number {
  return round(PITCH * spans + PIER);
}

// A pier under the waiting bridge, as the corners of its shape. A pier between two arches is the
// right pier of the one and the left pier of the next together: a little wider at the top than
// at the ground, as in the logo.
export function pierPoints(index: number, spans: number = SPANS): string {
  const at = index * PITCH;
  const { pierTop, ground, outerAtPierTop: top } = LOGO;
  const left = index > 0 ? at + PIER - top : at;
  const right = index < spans ? at + top : at + PIER;
  return `${round(left)},${pierTop} ${round(right)},${pierTop} ${round(at + PIER)},${ground} ${round(at)},${ground}`;
}

// The line through the middle of one arch, in two halves from the feet to a little past the
// top, so the arch can be drawn from both sides at once and no seam shows where they meet.
export function archHalves(x: number = 0): { left: string; right: string; whole: string } {
  const { width, ground, arch, archFoot: foot } = LOGO;
  const past = 1.86;
  const top = round(ground + Math.sqrt(1 - ((width / 2 - foot) / arch.rx) ** 2) * arch.ry - Math.sqrt(1 - (past / arch.rx) ** 2) * arch.ry);
  const radii = `${arch.rx} ${arch.ry} 0 0`;
  return {
    left: `M ${round(x + foot)} ${ground} A ${radii} 1 ${round(x + width / 2 + past)} ${top}`,
    right: `M ${round(x + width - foot)} ${ground} A ${radii} 0 ${round(x + width / 2 - past)} ${top}`,
    whole: `M ${round(x + foot)} ${ground} A ${radii} 1 ${round(x + width - foot)} ${ground}`,
  };
}

// Seconds each piece takes, and the breath between two pieces. The first seconds belong to
// the three lines above the bridge, then three arches take about 27 seconds. The real search
// took 25 to 35 seconds on the test project on 12 December 2026, so the bridge is about
// finished when the cards come.
export const BUILD = { start: 2.4, pier: 1.4, arch: 4, keystone: 0.7, deck: 1.8, gap: 0.2 };

export type PieceKind = "pier" | "arch" | "keystone" | "deck";
export type Piece = { kind: PieceKind; index: number; start: number; duration: number };

// The order of building, as a mason would do it: the two piers, then the arch from both sides
// to the middle, then the keystone that locks it, then the deck over it. After that the next
// arch, which only needs one new pier.
export function buildOrder(spans: number = SPANS): Piece[] {
  const pieces: Piece[] = [];
  let at = BUILD.start;
  const place = (kind: PieceKind, index: number, duration: number, gap: number = BUILD.gap) => {
    pieces.push({ kind, index, start: tenth(at), duration });
    at += duration + gap;
  };
  for (let span = 0; span < spans; span += 1) {
    if (span === 0) place("pier", 0, BUILD.pier);
    place("pier", span + 1, BUILD.pier);
    place("arch", span, BUILD.arch, 0);
    place("keystone", span, BUILD.keystone);
    place("deck", span, BUILD.deck);
  }
  return pieces;
}

// The moment the last piece is in place, in seconds.
export function buildTime(pieces: Piece[]): number {
  return tenth(Math.max(0, ...pieces.map((piece) => piece.start + piece.duration)));
}

function tenth(seconds: number): number {
  return Math.round(seconds * 10) / 10;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
