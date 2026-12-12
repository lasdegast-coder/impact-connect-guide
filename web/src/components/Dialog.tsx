import { type ReactNode, useEffect, useRef } from "react";
import { type Language, t } from "../i18n";
import { Icon } from "./Icon";

// A window over the page (book an adviser, settings, how it works). Escape closes it, and so
// does the cross in the corner. What is in it only exists while it is open, so every opening
// starts clean.
export function Dialog({
  open,
  onClose,
  language,
  labelledBy,
  wide,
  children,
}: {
  open: boolean;
  onClose: () => void;
  language: Language;
  labelledBy: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog ref={dialog} className={wide ? "dialog dialog-wide" : "dialog"} aria-labelledby={labelledBy} onClose={onClose}>
      {open && (
        <>
          {children}
          {/* Last on purpose: the keyboard starts at the first thing in the window, not at the cross. */}
          <button type="button" className="icon-button dialog-close" aria-label={t(language, "close")} onClick={onClose}>
            <Icon name="close" />
          </button>
        </>
      )}
    </dialog>
  );
}
