import { useEffect, useId, useRef } from "react";
import { Dialog } from "../components/Dialog";
import { Icon } from "../components/Icon";
import { STEP_ROWS } from "../components/Steps";
import { type Language, t } from "../i18n";

// "How it works": what the guide is, the steps in order, and how to reach a person.
export function HowDialog({
  open,
  onClose,
  language,
  onTalk,
}: {
  open: boolean;
  onClose: () => void;
  language: Language;
  onTalk?: () => void;
}) {
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  // The only button is at the bottom. Start at the title, so the window opens at its top.
  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open]);

  return (
    <Dialog open={open} onClose={onClose} language={language} labelledBy={titleId} wide>
      <div className="how">
        <h2 id={titleId} ref={heading} tabIndex={-1}>
          {t(language, "howTitle")}
        </h2>
        <p className="muted">{t(language, "howSubtitle")}</p>

        <h3>{t(language, "howGuideTitle")}</h3>
        <div className="how-cards">
          <div className="how-card">
            <Icon name="chat" />
            <div>
              <strong>{t(language, "howAiTitle")}</strong>
              <p>{t(language, "howAiText")}</p>
            </div>
          </div>
          <div className="how-card">
            <Icon name="quote" />
            <div>
              <strong>{t(language, "howQuoteTitle")}</strong>
              <p>{t(language, "howQuoteText")}</p>
            </div>
          </div>
        </div>

        <h3>{t(language, "howStepsTitle")}</h3>
        <ol className="how-steps">
          {STEP_ROWS.map((row) => (
            <li key={row.at}>
              <strong>{t(language, row.name)}</strong>
              <span>{t(language, row.help)}</span>
            </li>
          ))}
        </ol>

        <h3>{t(language, "howPersonTitle")}</h3>
        <p>{t(language, "howPersonText")}</p>
        {onTalk && (
          <button type="button" className="primary" onClick={onTalk}>
            {t(language, "talkButton")}
          </button>
        )}
      </div>
    </Dialog>
  );
}
