import type { CSSProperties } from "react";
import { bridgeWidth, buildOrder, buildTime, HEIGHT, PIER, type PieceKind, PITCH, SPANS } from "../bridge";

// The bridge from Impact Connect's logo, built piece by piece while the student waits: piers,
// arch, keystone, deck, and then the next arch. The whole bridge is there from the start as a
// faint plan, so the student sees what is being built. When it is finished and the wait goes
// on, the yellow deck breathes quietly.
//
// The shapes are the ones of BridgeMark.tsx, repeated three times under one deck as on the
// brand board. The order and the times are in bridge.ts. It is decoration: screen readers skip
// it and hear the text under it. With "reduce motion" on, the bridge stands there finished.
const ORDER = buildOrder();
const FINISHED = buildTime(ORDER);
const WIDTH = bridgeWidth();
const ARCHES = Array.from({ length: SPANS }, (_, index) => index);
const PIERS = Array.from({ length: SPANS + 1 }, (_, index) => index);

// When a piece starts and how long it takes.
function timing(kind: PieceKind, index: number): CSSProperties {
  const piece = ORDER.find((one) => one.kind === kind && one.index === index);
  return piece ? { animationDelay: `${piece.start}s`, animationDuration: `${piece.duration}s` } : {};
}

// The arch of the logo is a ring between the circles of 49 and 57.5 around a middle on the
// ground. Here it is a line of 8.5 thick along the circle of 53.25, so it can be drawn from
// the foot to the top. The two halves end a little past the top, so no seam shows.
const arch = (x: number) => `M ${x + 8.75} 83 A 53.25 53.25 0 0 1 ${x + 115.25} 83`;
const leftHalf = (x: number) => `M ${x + 8.75} 83 A 53.25 53.25 0 0 1 ${x + 63.86} 29.78`;
const rightHalf = (x: number) => `M ${x + 115.25} 83 A 53.25 53.25 0 0 0 ${x + 60.14} 29.78`;

export function BridgeBuilding() {
  return (
    <svg className="bridge-building" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true" focusable="false">
      <g className="bridge-plan">
        <rect x="0" y="0" width={WIDTH} height="8" />
        {PIERS.map((pier) => (
          <rect key={pier} x={pier * PITCH} y="57" width={PIER} height="25" />
        ))}
        {ARCHES.map((span) => (
          <path key={span} d={arch(span * PITCH)} />
        ))}
        {ARCHES.map((span) => (
          <rect key={span} x={span * PITCH + 57.5} y="20.5" width="9" height="4" />
        ))}
      </g>

      <g className="bridge-stone">
        {ARCHES.map((span) => (
          <g key={span}>
            <path className="build-arch" pathLength={1} d={leftHalf(span * PITCH)} style={timing("arch", span)} />
            <path className="build-arch" pathLength={1} d={rightHalf(span * PITCH)} style={timing("arch", span)} />
            <rect className="build-keystone" x={span * PITCH + 57.5} y="20.5" width="9" height="4" style={timing("keystone", span)} />
          </g>
        ))}
        {PIERS.map((pier) => (
          <rect key={pier} className="build-pier" x={pier * PITCH} y="57" width={PIER} height="25" style={timing("pier", pier)} />
        ))}
      </g>

      {/* The deck is laid from left to right, one arch at a time. Each part lies a little over
          the next, so no seam shows. */}
      <g className="bridge-deck" style={{ animationDelay: `${FINISHED + 0.6}s` }}>
        {ARCHES.map((span) => (
          <rect
            key={span}
            className="build-deck"
            x={span * PITCH}
            y="0"
            width={span === SPANS - 1 ? PITCH + PIER : PITCH + 0.5}
            height="8"
            style={timing("deck", span)}
          />
        ))}
      </g>
    </svg>
  );
}
