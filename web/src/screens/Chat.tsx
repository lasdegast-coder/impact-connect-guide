import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { CvMessage, useCvShare } from "../components/CvShare";
import { GuideMessage } from "../components/GuideMessage";
import { Icon } from "../components/Icon";
import { ErrorNotice } from "../components/Notice";
import { PracticalCard } from "../components/PracticalCard";
import { MAX_MESSAGE_LENGTH, splitQuestion } from "../guide";
import { type Language, t } from "../i18n";
import { openPracticalSubjects } from "../practical";
import { cvShared } from "../state";
import type { Guide } from "../useGuide";

// Step 2: the conversation. The guide's message appears while it is written, and the student
// answers in their own words. There are no ready-made answers to click: the analysis quotes what
// the student said, so it has to be what the student wrote. Only the practical questions (hours,
// pay, language, place) can be clicked, because they come up every time and have few answers
// (components/PracticalCard.tsx). What is clicked goes out as an ordinary message.
//
// There is no button that skips the conversation: the analysis comes when the guide has a real
// picture of the student and presents it. Once it has been shown, "Back to my analysis" under the
// message box leads back to it.
//
// During the question round the student can share a CV once (components/CvShare.tsx). Early in
// the conversation that is a card that says why, with a button to go on without a CV. After that
// button, or after a few answers, it is only a button under the message box.
const CV_INVITE_UNTIL_ANSWERS = 2;
// Which conversation goes on without a CV, for as long as this tab is open.
const WITHOUT_CV_KEY = "impact-connect-without-cv";
export function Chat({
  language,
  guide,
  onShowAnalysis,
  answering = null,
  onAnswered,
}: {
  language: Language;
  guide: Guide;
  onShowAnalysis?: () => void;
  // An open question of the summary the student chose to answer: shown above the message box and
  // sent with the message, so the guide knows what the answer is about.
  answering?: string | null;
  onAnswered?: () => void;
}) {
  const { conversation, analysis, messages, writing, busy, error, draft, resumed } = guide.state;
  const [text, setText] = useState("");
  const [withoutCv, setWithoutCv] = useState(readWithoutCv);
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

  const answers = messages.filter((message) => message.role === "student").length;
  const cvOffered = conversation !== null && conversation.ended_at === null && conversation.step === 2 && !cvShared(messages) &&
    messages.some((message) => message.role === "guide");
  // The practical points the guide asked for can be clicked under its message. When it asks them in
  // its very first message, it also asks what the student is looking for. There the clicks go into
  // the message box, next to what the student types.
  const practical = conversation?.step === 2 && writing === null && !answering ? openPracticalSubjects(messages) : [];
  // One card at a time: with the practical points on the screen, sharing a CV is only the button.
  const cvInvite = answers < CV_INVITE_UNTIL_ANSWERS && practical.length === 0 && withoutCv !== conversation?.id;
  const cv = useCvShare({
    language,
    invite: cvInvite,
    busy,
    onShare: async (text) => (await guide.shareCv(text)).ok,
    onSkip: () => {
      if (conversation) setWithoutCv(rememberWithoutCv(conversation.id));
      input.current?.focus();
    },
  });

  function send(message: string) {
    if (busy || message.trim() === "" || message.trim().length > MAX_MESSAGE_LENGTH) return;
    setText("");
    cv.close();
    void guide.send(message, language, answering ?? undefined);
    onAnswered?.();
  }

  // What the student clicked under the practical questions. Anything they had already typed goes
  // along with it, so nothing gets lost.
  function answerPractical(chosen: string) {
    const together = [text.trim(), chosen].filter(Boolean).join("\n\n");
    if (answers > 0) return send(together);
    setText(together);
    input.current?.focus();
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
          ) : message.role === "cv" ? (
            <CvMessage key={message.id} language={language} text={message.text} />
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

      {practical.length > 0 && (
        <PracticalCard key={answers} language={language} subjects={practical} sends={answers > 0} busy={busy} onAnswer={answerPractical} />
      )}

      {cvOffered && (writing === null || !cv.idle) && <div className="cv-slot">{cv.panel}</div>}

      {languageSwitched && !busy && <p className="muted small chat-hint">{t(language, "chatLanguageSwitched")}</p>}

      <ErrorNotice language={language} code={error} onRetry={() => void guide.retry()} />
      <div ref={end} className="chat-end" />

      <form className="composer" onSubmit={submit}>
        {answering && (
          <p className="answering">
            <span className="muted small">{t(language, "chatAnswering")}</span> {answering}{" "}
            <button type="button" className="link small" onClick={onAnswered}>
              {t(language, "chatAnsweringStop")}
            </button>
          </p>
        )}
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
        {(backToAnalysis || (cvOffered && !cvInvite && cv.idle)) && (
          <div className="composer-extra">
            {backToAnalysis && (
              <button type="button" className="secondary" disabled={busy} onClick={backToAnalysis}>
                {t(language, "chatToAnalysis")}
              </button>
            )}
            {cvOffered && !cvInvite && cv.idle && (
              <button type="button" className="secondary" disabled={busy} onClick={cv.open}>
                <Icon name="file" />
                {t(language, "cvShareLink")}
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  );
}

// A browser can refuse to remember anything. Then the card is only gone until the page reloads.
function readWithoutCv(): string | null {
  try {
    return window.sessionStorage.getItem(WITHOUT_CV_KEY);
  } catch {
    return null;
  }
}

function rememberWithoutCv(conversation: string): string {
  try {
    window.sessionStorage.setItem(WITHOUT_CV_KEY, conversation);
  } catch {
    // Not remembered, which is fine.
  }
  return conversation;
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
