import { type ChangeEvent, type ClipboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { type Language, t, type TextKey } from "../i18n";
import { cleanCvText, CV_FILES, CV_HELP, cvFileProblem, MAX_CV_LENGTH, readCvFile } from "../cvFile";
import { Icon } from "./Icon";

// Sharing a CV during the question round. The student chooses a PDF or a Word file, or pastes the
// text. Their own browser reads it and takes out contact details, and the student sees that text
// and can change it.
// Only when they click "Share my CV" is the text sent. It is read once and not kept: the
// conversation then shows the short list of things Impact Connect will ask about.
//
// A CV is never needed. The card says so, and its second button goes on without one (`onSkip`).
//
// Early in the conversation the card stands there by itself (`invite`). Later it opens with a
// button under the message box (`open`), and closes when the student sends an answer (`close`).
// `panel` goes in the conversation.
export function useCvShare({
  language,
  invite,
  busy,
  onShare,
  onSkip,
}: {
  language: Language;
  invite: boolean;
  busy: boolean;
  onShare: (text: string) => Promise<boolean>;
  onSkip: () => void;
}): { panel: ReactNode; open: () => void; close: () => void; idle: boolean } {
  const [phase, setPhase] = useState<"idle" | "choosing" | "reading" | "pasting" | "seen">("idle");
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<TextKey | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const textId = useId();
  const tooLong = text.trim().length > MAX_CV_LENGTH;

  // The card or the text appears in the conversation: bring it into view.
  useEffect(() => {
    if (phase === "choosing" || phase === "pasting" || phase === "seen") panelRef.current?.scrollIntoView({ block: "nearest" });
    if (phase === "pasting") box.current?.focus({ preventScroll: true });
  }, [phase]);

  function choose() {
    picker.current?.click();
  }

  async function chosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // the same file can be chosen again
    if (!file) return;
    const wrong = cvFileProblem(file);
    if (wrong) {
      setProblem(wrong);
      return;
    }
    setProblem(null);
    setPhase("reading");
    try {
      const read = cleanCvText(await readCvFile(file), t(language, "cvRemoved"));
      setText(read);
      setProblem(read === "" ? "cvNoText" : null);
      setPhase(read === "" ? "choosing" : "seen");
    } catch {
      setProblem("cvFailed");
      setPhase("choosing");
    }
  }

  // Pasted text is cleaned at once, so the student sees what is really sent.
  function pasted(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (phase !== "pasting" || text.trim() !== "") return;
    const read = cleanCvText(event.clipboardData.getData("text/plain"), t(language, "cvRemoved"));
    if (read === "") return;
    event.preventDefault();
    setText(read);
    setPhase("seen");
  }

  async function share() {
    if (busy || tooLong || text.trim() === "") return;
    // What the student typed or pasted into the box is cleaned too.
    if (await onShare(cleanCvText(text, t(language, "cvRemoved")))) {
      setText("");
      setPhase("idle");
    }
  }

  function paste() {
    setProblem(null);
    setPhase("pasting");
  }

  function cancel() {
    setText("");
    setProblem(null);
    setPhase("idle");
  }

  // The student went on with the conversation: the card goes. Text they are looking at stays.
  function close() {
    setProblem(null);
    setPhase((current) => (current === "choosing" ? "idle" : current));
  }

  function skip() {
    cancel();
    onSkip();
  }

  const input = (
    <input
      ref={picker}
      type="file"
      accept={CV_FILES}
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

  let shown: ReactNode = null;
  if (phase === "seen" || phase === "pasting") {
    shown = (
      <section ref={panelRef} className="cv-panel" aria-labelledby={`${textId}-title`}>
        <h3 id={`${textId}-title`}>{t(language, phase === "seen" ? "cvSeenTitle" : "cvPasteTitle")}</h3>
        <p className="muted small">{t(language, phase === "seen" ? "cvSeenText" : "cvPasteText")}</p>
        <label htmlFor={textId} className="visually-hidden">
          {t(language, "cvTextLabel")}
        </label>
        <textarea
          id={textId}
          ref={box}
          value={text}
          rows={phase === "seen" ? 10 : 5}
          onChange={(event) => setText(event.target.value)}
          onPaste={pasted}
          aria-invalid={tooLong}
        />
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
  } else if (invite || phase === "choosing") {
    shown = (
      <section ref={panelRef} className="cv-invite">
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
            <button type="button" className="secondary" onClick={skip}>
              {t(language, "cvSkip")}
            </button>
          </div>
          {problemLine}
          <p className="cv-more small">
            <button type="button" className="link small" disabled={busy} onClick={paste}>
              {t(language, "cvPaste")}
            </button>
            <a href={CV_HELP} target="_blank" rel="noreferrer">
              {t(language, "cvHelpLink")}
            </a>
          </p>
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
    open: () => setPhase("choosing"),
    close,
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
