import { archPath, LOGO, PIER, PITCH } from "../bridge";

// The mark of Impact Connect: a bridge (a deck, and under it an arch with a small block on top,
// on two piers). The shapes are measured on the logo itself (bridge.ts). Until 21 December 2026
// this was the simpler drawing of bridgeMark() on the main website (impactconnectutrecht.com),
// with half a circle as its arch. It takes the colour of the text around it, and screen readers
// skip it.
function Bridge({ x = 0 }: { x?: number }) {
  const { width, deck, keystone } = LOGO;
  return (
    <>
      <rect x={x} y="0" width={width} height={deck} />
      <rect x={x + keystone.x} y={keystone.y} width={keystone.width} height={keystone.height} />
      <path d={archPath(x)} />
    </>
  );
}

// The logo's bridge once per part, next to each other on shared piers: for the profile strength,
// and on the tracker once per finished programme. A part that is done has the full colour, the
// part that comes next is yellow, the rest is soft. Without a label screen readers skip it,
// because the text next to it already says what it shows.
export function BridgeRow({ states, label }: { states: ("done" | "current" | "todo")[]; label?: string }) {
  // Drawn in this order, so a shared pier takes the colour of the part that says the most.
  const order = ["todo", "done", "current"];
  const drawn = states.map((state, index) => ({ state, index })).sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  return (
    <svg
      className="bridge-row"
      viewBox={`0 0 ${PITCH * states.length + PIER} ${LOGO.height}`}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true, focusable: false })}
    >
      {drawn.map(({ state, index }) => (
        <g key={index} className={state}>
          <Bridge x={index * PITCH} />
        </g>
      ))}
    </svg>
  );
}

export function BridgeMark() {
  return (
    <svg className="bridge-mark" viewBox={`0 0 ${LOGO.width} ${LOGO.height}`} aria-hidden="true" focusable="false">
      <g fill="currentColor">
        <Bridge />
      </g>
    </svg>
  );
}
