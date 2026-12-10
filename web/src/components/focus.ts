import { useEffect, useRef } from "react";

// Moves the keyboard and screen-reader focus to a screen's heading when the screen appears, so
// a student who doesn't use a mouse notices that the page changed.
export function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, []);
  return ref;
}
