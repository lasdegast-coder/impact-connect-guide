import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { GuideMessage } from "../components/GuideMessage";
import { Icon } from "../components/Icon";
import { ErrorNotice } from "../components/Notice";
import { MAX_MESSAGE_LENGTH, splitQuestion } from "../guide";
import { type Language, t } from "../i18n";
import type { Guide } from "../useGuide";

// Step 2: the conversation. The guide's message appears while it is written, and the student
// answers in their own words. There are no ready-made answers to click: the analysis quotes what
// the student said, so it has to be what the student wrote.
//
// There is no button that skips the conversation: the analysis comes when the guide has a real
// picture of the student and presents it. Once it has been shown, "Back to my analysis" under the
// message box leads back to it.
export function Chat({ language, guide, onShowAnalysis }: { language: Language; guide: Guide; onShowAnalysis?: () => void }) {
  const { conversation, analysis, messages, writing, busy, error, draft, resumed } = guide.state;
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const countId = useId();

  // A message that couldn't be sent comes back into the box, so nothing the student typed is lost.
  useEffect(() => {
    if (draft === "") return;
    setText((current) => (current.trim() === "" ? draft : current));
    guide.takeDraft();
  }, [draft, guide]);

  // Keep the newest message in view.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, writing]);

  // On a computer the cursor starts in the message box. On a phone that would pop up the
  // keyboard over the guide's message, so there the student taps the box themself.
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) input.current?.focus({ preventScroll: true });
  }, []);

  // The message box is one line tall and grows with what the student types.
  useEffect(() => {
    const box = input.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 192)}px`;
  }, [text]);

  // The student switched the website to another language during the conversation. What was
  // already said stays as it was written, and the guide follows from its next message.
  const languageSwitched = conversation !== null && conversation.language !== language;
  const left = MAX_MESSAGE_LENGTH - text.trim().length;

  // The analysis was shown before: the button opens it again. `onShowAnalysis` is given when the
  // student came from the analysis to add something, and then nothing has to be asked of the server.
  const shownBefore = conversation?.presented_at != null && analysis !== null && analysis.points.length > 0;
  const backToAnalysis = onShowAnalysis ?? (shownBefore ? () => void guide.open("analysis") : undefined);

  function send(message: string) {
    if (busy || message.trim() === "" || message.trim().length > MAX_MESSAGE_LENGTH) return;
    setText("");
    void guide.send(message, language);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    send(text);
  }

  // Enter sends, Shift+Enter starts a new line. On a phone Enter is a new line and the button sends.
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    event.preventDefault();
    send(text);
  }

  return (
    <div className="chat">
      <h2 className="visually-hidden">{t(language, "chatTitle")}</h2>
      {resumed && <p className="notice">{t(language, "chatResumed")}</p>}

      <div className="messages" role="log" aria-live="polite">
        {messages.map((message) =>
          message.role === "guide" ? (
            <GuideMessage key={message.id}>
              <span className="visually-hidden">{t(language, "chatGuide")}: </span>
              <GuideText text={message.text} />
            </GuideMessage>
          ) : (
            <div key={message.id} className="message student">
              <span className="visually-hidden">{t(language, "chatYou")}: </span>
              {message.text}
            </div>
          ),
        )}
      </div>

      {/* While the guide writes, the text grows here. Screen readers get the finished message from the list above. */}
      {writing !== null && (
        // While the guide thinks, the bridge in its face moves up and down.
        <GuideMessage writing={writing === ""} hidden>
          {writing === "" ? <span className="dots">{t(language, "chatWriting")}</span> : writing}
        </GuideMessage>
      )}
      <p className="visually-hidden" role="status">
        {writing !== null ? t(language, "chatWriting") : ""}
      </p>

      {languageSwitched && !busy && <p className="muted small chat-hint">{t(language, "chatLanguageSwitched")}</p>}

      <ErrorNotice language={language} code={error} onRetry={() => void guide.retry()} />
      <div ref={end} className="chat-end" />

      <form className="composer" onSubmit={submit}>
        <label htmlFor={inputId} className="visually-hidden">
          {t(language, "chatInputLabel")}
        </label>
        <div className="composer-bar">
          <textarea
            id={inputId}
            ref={input}
            rows={1}
            value={text}
            placeholder={t(language, "chatInputPlaceholder")}
            aria-invalid={left < 0}
            aria-describedby={left < 300 ? countId : undefined}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
          />
          <button type="submit" className="send-button" disabled={busy || text.trim() === "" || left < 0}>
            <span className="visually-hidden">{t(language, "chatSend")}</span>
            <Icon name="arrowUp" />
          </button>
        </div>
        {left < 300 && (
          <p id={countId} className={left < 0 ? "error" : "muted small"} role={left < 0 ? "alert" : undefined}>
            {left < 0
              ? t(language, "chatTooLong", { max: String(MAX_MESSAGE_LENGTH) })
              : t(language, "chatCharactersLeft", { count: String(left) })}
          </p>
        )}
        {backToAnalysis && (
          <p className="composer-extra">
            <button type="button" className="link" disabled={busy} onClick={backToAnalysis}>
              {t(language, "chatToAnalysis")}
            </button>
          </p>
        )}
      </form>
    </div>
  );
}

// A message of the guide, with its closing question in bold so it is easy to find.
function GuideText({ text }: { text: string }) {
  const { before, question } = splitQuestion(text);
  if (question === null) return <>{text}</>;
  return (
    <>
      {before}
      <strong className="message-question">{question}</strong>
    </>
  );
}
