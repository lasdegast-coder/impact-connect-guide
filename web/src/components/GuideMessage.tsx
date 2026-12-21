import type { ReactNode } from "react";
import { BridgeMark } from "./BridgeMark";

// A message of Impact Connect's AI, with the bridge of the logo as its face. The face is
// decoration: screen readers skip it. `writing` is the message that is still being written: its
// bridge then moves up and down.
export function GuideMessage({ children, writing = false, hidden = false }: { children: ReactNode; writing?: boolean; hidden?: boolean }) {
  return (
    <div className={writing ? "message-row guide writing" : "message-row guide"} aria-hidden={hidden || undefined}>
      <span className="guide-face" aria-hidden="true">
        <BridgeMark />
      </span>
      <div className="message guide">{children}</div>
    </div>
  );
}
