import { useId, useRef, useState } from "react";
import { Icon } from "./Icon";
import { useCloseOnOutside } from "./popover";

// The small "i" next to the title of a screen: one or two sentences about what this step is.
export function InfoNote({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const noteId = useId();

  useCloseOnOutside(open, box, (byKey) => {
    setOpen(false);
    if (byKey) button.current?.focus();
  });

  return (
    <span className="info" ref={box}>
      <button
        ref={button}
        type="button"
        className="icon-button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? noteId : undefined}
        onClick={() => setOpen(!open)}
      >
        <Icon name="info" />
      </button>
      {open && (
        <span className="info-note" id={noteId} role="status">
          {text}
        </span>
      )}
    </span>
  );
}
