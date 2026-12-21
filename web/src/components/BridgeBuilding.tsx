import type { CSSProperties } from "react";
import { archHalves, bridgeWidth, buildOrder, buildTime, HEIGHT, LOGO, PIER, type PieceKind, pierPoints, PITCH, SPANS } from "../bridge";

// The bridge from Impact Connect's logo, built piece by piece while the student waits: piers,
// arch, keystone, deck, and then the next arch. The whole bridge is there from the start as a
// faint plan, so the student sees what is being built. When it is finished and the wait goes
// on, the yellow deck breathes quietly.
//
// The shapes are the ones of the logo (bridge.ts), repeated three times under one deck as on the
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

// Here the arch is a line as thick as the arch, along its middle, so it can be drawn from the
// feet to the top. The keystone and the deck are the logo's.
const { keystone, deck } = LOGO;

export function BridgeBuilding() {
  return (
    <svg className="bridge-building" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true" focusable="false">
      <g className="bridge-plan">
        <rect x="0" y="0" width={WIDTH} height={deck} />
        {PIERS.map((pier) => (
          <polygon key={pier} points={pierPoints(pier)} />
        ))}
        {ARCHES.map((span) => (
          <path key={span} d={archHalves(span * PITCH).whole} />
        ))}
        {ARCHES.map((span) => (
          <rect key={span} x={span * PITCH + keystone.x} y={keystone.y} width={keystone.width} height={keystone.height} />
        ))}
      </g>

      <g className="bridge-stone">
        {ARCHES.map((span) => (
          <g key={span}>
            <path className="build-arch" pathLength={1} d={archHalves(span * PITCH).left} style={timing("arch", span)} />
            <path className="build-arch" pathLength={1} d={archHalves(span * PITCH).right} style={timing("arch", span)} />
            <rect
              className="build-keystone"
              x={span * PITCH + keystone.x}
              y={keystone.y}
              width={keystone.width}
              height={keystone.height}
              style={timing("keystone", span)}
            />
          </g>
        ))}
        {PIERS.map((pier) => (
          <polygon key={pier} className="build-pier" points={pierPoints(pier)} style={timing("pier", pier)} />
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
            height={deck}
            style={timing("deck", span)}
          />
        ))}
      </g>
    </svg>
  );
}
