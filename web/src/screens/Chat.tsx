import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { ErrorNotice } from "../components/Notice";
import { MAX_MESSAGE_LENGTH, splitSuggestions } from "../guide";
import { type Language, t } from "../i18n";
import type { Guide } from "../useGuide";

// Step 2: the conversation. The guide's message appears while it is written, answers the guide
// offers become buttons, and the student can always type something else.
export function Chat({ language, guide, onShowAnalysis }: { language: Language; guide: Guide; onShowAnalysis?: () => void }) {
  const { messages, writing, busy, error, draft, resumed, experienceRead } = guide.state;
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

  const last = messages[messages.length - 1];
  const suggestions = !busy && !error && last?.role === "guide" ? splitSuggestions(last.text).suggestions : [];
  const left = MAX_MESSAGE_LENGTH - text.trim().length;

  function send(message: string) {
    if (busy || message.trim() === "" || message.trim().length > MAX_MESSAGE_LENGTH) return;
    setText("");
    void guide.send(message);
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
      {onShowAnalysis && (
        <p>
          <button type="button" className="secondary" onClick={onShowAnalysis}>
            {t(language, "chatToAnalysis")}
          </button>
        </p>
      )}
      {resumed && <p className="notice">{t(language, "chatResumed")}</p>}
      {experienceRead !== null && (
        <p className="notice">{t(language, experienceRead ? "chatExperienceRead" : "chatExperienceNotRead")}</p>
      )}

      <div className="messages" role="log" aria-live="polite">
        {messages.map((message, index) => {
          // The answers under the newest message are shown as buttons below, not twice.
          const shown = index === messages.length - 1 && suggestions.length > 0 ? splitSuggestions(message.text).body : message.text;
          return (
            <div key={message.id} className={`message ${message.role}`}>
              <span className="visually-hidden">{t(language, message.role === "guide" ? "chatGuide" : "chatYou")}: </span>
              {shown}
            </div>
          );
        })}
      </div>

      {/* While the guide writes, the text grows here. Screen readers get the finished message from the list above. */}
      {writing !== null && (
        <div className="message guide writing" aria-hidden="true">
          {writing === "" ? <span className="dots">{t(language, "chatWriting")}</span> : writing}
        </div>
      )}
      <p className="visually-hidden" role="status">
        {writing !== null ? t(language, "chatWriting") : ""}
      </p>

      {suggestions.length > 0 && (
        <div className="suggestions" role="group" aria-label={t(language, "chatSuggestionsLabel")}>
          {suggestions.map((suggestion) => (
            <button key={suggestion} type="button" className="suggestion" onClick={() => send(suggestion)}>
              {suggestion}
            </button>
          ))}
        </div>
      )}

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
      </form>
    </div>
  );
}
