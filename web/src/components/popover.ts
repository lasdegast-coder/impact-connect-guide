import { type RefObject, useEffect, useRef } from "react";

// A small window that opens from a button (the settings menu, the note about a step) closes on
// Escape and on a click anywhere outside it. `byKey` tells the caller it was the keyboard, so
// the focus can go back to the button.
export function useCloseOnOutside(open: boolean, box: RefObject<HTMLElement | null>, close: (byKey: boolean) => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") latest.current(true);
    };
    const onDown = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) latest.current(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, box]);
}
