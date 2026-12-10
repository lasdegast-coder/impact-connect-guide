import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import type { TalkResult } from "../api";
import { ErrorNotice } from "../components/Notice";
import { MAX_TALK_MESSAGE_LENGTH } from "../guide";
import { type Language, t } from "../i18n";
import type { Guide } from "../useGuide";

type Props = { language: Language; guide: Guide };

// Step 9: ask for a conversation with someone from Impact Connect. Nothing goes out until the
// student clicks the button, and the analysis goes along only when they tick the box.
export function TalkForm({ language, guide }: Props) {
  const { student, conversation, analysis } = guide.state;
  // The analysis can be shared once the student has seen it.
  const canShareAnalysis = Boolean(conversation?.presented_at && analysis && analysis.points.length > 0);
  const [message, setMessage] = useState("");
  const [share, setShare] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<TalkResult | null>(null);
  const messageId = useId();
  const shareHelpId = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setResult(null);
    setResult(await guide.talk({ shareAnalysis: canShareAnalysis && share, message }));
    setSending(false);
  }

  if (result?.ok) {
    return (
      <p className="notice" role="status">
        {t(language, result.delivered ? "talkSent" : "talkSavedNotSent")}
      </p>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <p>{t(language, "talkIntro", { email: student?.email ?? "" })}</p>
      <label htmlFor={messageId}>{t(language, "talkMessageLabel")}</label>
      <textarea
        id={messageId}
        rows={3}
        value={message}
        maxLength={MAX_TALK_MESSAGE_LENGTH}
        onChange={(event) => setMessage(event.target.value)}
      />
      {canShareAnalysis && (
        <>
          <label className="check">
            <input type="checkbox" checked={share} aria-describedby={shareHelpId} onChange={(event) => setShare(event.target.checked)} />
            <span>{t(language, "talkShareLabel")}</span>
          </label>
          <p id={shareHelpId} className="muted small">
            {t(language, "talkShareHelp")}
          </p>
        </>
      )}
      <ErrorNotice language={language} code={result && !result.ok ? result.code : null} />
      <button type="submit" className="primary" disabled={sending}>
        {sending ? t(language, "talkSending") : t(language, "talkSend")}
      </button>
      <p className="muted small">{t(language, "talkNothingSent")}</p>
    </form>
  );
}

// The same form in a window over the page, opened by the button that is always in the top bar.
export function TalkDialog({ open, onClose, ...form }: Props & { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog ref={dialog} className="dialog" aria-labelledby={titleId} onClose={onClose}>
      {/* The form only exists while the window is open, so every opening starts clean. */}
      {open && (
        <>
          <h2 id={titleId}>{t(form.language, "talkTitle")}</h2>
          <TalkForm {...form} />
          <div className="actions">
            <button type="button" className="link" onClick={onClose}>
              {t(form.language, "close")}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
