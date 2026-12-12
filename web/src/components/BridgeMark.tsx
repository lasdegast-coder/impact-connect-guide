// The mark of Impact Connect: a bridge (a deck with an arch on two piers under it).
//
// It is the same drawing as bridgeMark() on the main website (impactconnectutrecht.com), so the
// guide and the website carry the same mark. If the logo changes, change both. It takes the
// colour of the text around it, and screen readers skip it.
export function BridgeMark() {
  return (
    <svg className="bridge-mark" viewBox="0 0 124 82" aria-hidden="true" focusable="false">
      <g fill="currentColor">
        <rect x="0" y="0" width="124" height="8" />
        <rect x="57.5" y="20.5" width="9" height="4" />
        <path d="M4.5 83 A57.5 57.5 0 0 1 119.5 83 L111 83 A49 49 0 0 0 13 83 Z" />
        <rect x="0" y="57" width="10" height="25" />
        <rect x="114" y="57" width="10" height="25" />
      </g>
    </svg>
  );
}
