import { type ChangeEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { type Language, t, type TextKey } from "../i18n";
import { cleanCvText, CV_HELP, MAX_CV_LENGTH, pdfProblem, readPdfText } from "../pdf";
import { Icon } from "./Icon";

// Sharing a CV during the question round. The student chooses a PDF, their own browser reads the
// text out of it and takes out contact details, and the student sees that text and can change it.
// Only when they click "Share my CV" is the text sent. It is read once and not kept: the
// conversation then shows the short list of things Impact Connect will ask about.
//
// Early in the conversation it is a card that says why (`invite`). Later it is one small link under
// the message box, which opens the same file picker. `panel` goes in the conversation, `choose`
// is for that link: it has to open the picker straight from the click, or a browser may refuse.
export function useCvShare({
  language,
  invite,
  busy,
  onShare,
}: {
  language: Language;
  invite: boolean;
  busy: boolean;
  onShare: (text: string) => Promise<boolean>;
}): { panel: ReactNode; choose: () => void; idle: boolean } {
  const [phase, setPhase] = useState<"idle" | "reading" | "seen">("idle");
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<TextKey | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const textId = useId();
  const tooLong = text.trim().length > MAX_CV_LENGTH;

  // The text appears in the conversation: bring it into view.
  useEffect(() => {
    if (phase === "seen") panelRef.current?.scrollIntoView({ block: "nearest" });
  }, [phase]);

  function choose() {
    picker.current?.click();
  }

  async function chosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // the same file can be chosen again
    if (!file) return;
    const wrong = pdfProblem(file);
    if (wrong) {
      setProblem(wrong);
      return;
    }
    setProblem(null);
    setPhase("reading");
    try {
      const read = cleanCvText(await readPdfText(file), t(language, "cvRemoved"));
      setText(read);
      setProblem(read === "" ? "cvNoText" : null);
      setPhase(read === "" ? "idle" : "seen");
    } catch {
      setProblem("cvFailed");
      setPhase("idle");
    }
  }

  async function share() {
    if (busy || tooLong || text.trim() === "") return;
    // What the student typed or pasted into the box is cleaned too.
    if (await onShare(cleanCvText(text, t(language, "cvRemoved")))) {
      setText("");
      setPhase("idle");
    }
  }

  function cancel() {
    setText("");
    setPhase("idle");
  }

  const input = (
    <input
      ref={picker}
      type="file"
      accept="application/pdf,.pdf"
      className="visually-hidden"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(event) => void chosen(event)}
    />
  );
  const problemLine = problem && (
    <p className="error cv-problem" role="alert">
      {t(language, problem)}
    </p>
  );

  let shown: ReactNode = problemLine;
  if (phase === "seen") {
    shown = (
      <section ref={panelRef} className="cv-panel" aria-labelledby={`${textId}-title`}>
        <h3 id={`${textId}-title`}>{t(language, "cvSeenTitle")}</h3>
        <p className="muted small">{t(language, "cvSeenText")}</p>
        <label htmlFor={textId} className="visually-hidden">
          {t(language, "cvTextLabel")}
        </label>
        <textarea id={textId} value={text} rows={10} onChange={(event) => setText(event.target.value)} aria-invalid={tooLong} />
        {tooLong && (
          <p className="error" role="alert">
            {t(language, "cvTooLong", { max: String(MAX_CV_LENGTH) })}
          </p>
        )}
        <div className="actions">
          <button type="button" className="primary" disabled={busy || tooLong || text.trim() === ""} onClick={() => void share()}>
            {t(language, "cvSend")}
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={cancel}>
            {t(language, "cancel")}
          </button>
        </div>
      </section>
    );
  } else if (phase === "reading") {
    shown = (
      <p className="muted small cv-reading" role="status">
        {t(language, "cvReading")}
      </p>
    );
  } else if (invite) {
    shown = (
      <section className="cv-invite">
        <span className="cv-invite-icon" aria-hidden="true">
          <Icon name="file" />
        </span>
        <div>
          <h3>{t(language, "cvInviteTitle")}</h3>
          <p>{t(language, "cvInviteText")}</p>
          <div className="actions">
            <button type="button" className="primary" disabled={busy} onClick={choose}>
              {t(language, "cvChoose")}
            </button>
            <a href={CV_HELP} target="_blank" rel="noreferrer" className="small">
              {t(language, "cvHelpLink")}
            </a>
          </div>
          {problemLine}
        </div>
      </section>
    );
  }

  return {
    panel: (
      <>
        {input}
        {shown}
      </>
    ),
    choose,
    idle: phase === "idle",
  };
}

// The list noted from a shared CV, as it stands in the conversation. The CV itself is not kept.
export function CvMessage({ language, text }: { language: Language; text: string }) {
  const topics = text.split("\n").filter((line) => line.trim() !== "");
  return (
    <div className="message cv-message">
      <p className="cv-message-title">
        <Icon name="file" />
        {t(language, topics.length > 0 ? "cvSharedTitle" : "cvSharedNothing")}
      </p>
      {topics.length > 0 && (
        <ul>
          {topics.map((topic) => (
            <li key={topic}>{topic}</li>
          ))}
        </ul>
      )}
      <p className="muted small">{t(language, "cvSharedNote")}</p>
    </div>
  );
}
