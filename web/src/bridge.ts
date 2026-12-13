// The bridge that builds itself while the student waits for the cards
// (components/BridgeBuilding.tsx). It is the bridge from Impact Connect's logo
// (components/BridgeMark.tsx), with three arches under one deck as on the brand board. This file
// holds the sizes, the order and the times, so they can be tested.

export const SPANS = 3;

// One arch of the logo is 124 wide and 82 high, with a pier of 10 at each side. Two arches next
// to each other stand on the same pier, so every next arch adds 114.
export const PIER = 10;
export const PITCH = 114;
export const HEIGHT = 82;

export function bridgeWidth(spans: number = SPANS): number {
  return PITCH * spans + PIER;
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
