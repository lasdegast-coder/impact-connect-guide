import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import {
  type Alumnus,
  alumniErrorKey,
  type AlumniRequestResult,
  FIRST_ALUMNI,
  MAX_ALUMNI_QUESTION_LENGTH,
  MAX_NAME_LENGTH,
  MAX_STUDY_LENGTH,
  studies,
} from "../alumni";
import { safeLink, shortened } from "../cards";
import { Dialog } from "../components/Dialog";
import { type Language, t } from "../i18n";

// What the student typed about themselves for a request. Kept while the cards are open, so a
// second request doesn't start empty. It is not saved anywhere.
export type AboutMe = { name: string; study: string };

type Props = {
  language: Language;
  fieldName: string; // the field in the student's language
  alumni: Alumnus[]; // the alumni of this field
  email: string;
  me: AboutMe;
  onMe: (me: AboutMe) => void;
  onRequest: (alumnus: Alumnus, question: string) => Promise<AlumniRequestResult>;
};

// Step 8: the alumni who work in one field of a programme, in a window over the cards. Every
// alumnus is shown with what they do, what they studied, their interests in their own words and
// their LinkedIn profile. There are no contact details to show: the guide doesn't hold any. A
// request for a conversation goes to Impact Connect, and only when the student clicks the button.
export function AlumniDialog({ open, onClose, ...list }: Props & { open: boolean; onClose: () => void }) {
  const titleId = useId();
  return (
    <Dialog open={open} onClose={onClose} language={list.language} labelledBy={titleId}>
      <h2 id={titleId}>{t(list.language, "alumniTitle", { field: list.fieldName })}</h2>
      <AlumniList {...list} />
      <div className="actions">
        <button type="button" className="link" onClick={onClose}>
          {t(list.language, "close")}
        </button>
      </div>
    </Dialog>
  );
}

function AlumniList({ language, alumni, email, me, onMe, onRequest }: Props) {
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState<string | null>(null); // the alumnus whose form is open
  // What the last request ended in, for the alumnus it was for.
  const [outcome, setOutcome] = useState<{ id: string; delivered: boolean } | null>(null);
  const visible = all ? alumni : alumni.slice(0, FIRST_ALUMNI);

  return (
    <>
      <p>{t(language, "alumniIntro")}</p>
      <p className="muted small">{t(language, "alumniMatchNote")}</p>
      <ul className="alumni">
        {visible.map((alumnus) => {
          const link = safeLink(alumnus.linkedin_url);
          const study = studies(alumnus);
          return (
            <li key={alumnus.id}>
              <div className="alumnus-head">
                <h3>{alumnus.name}</h3>
                {link && (
                  <a href={link} target="_blank" rel="noreferrer" aria-label={t(language, "alumniLinkedInLabel", { name: alumnus.name })}>
                    {t(language, "alumniLinkedIn")}
                  </a>
                )}
              </div>
              {alumnus.current_occupation && <p className="alumnus-work">{alumnus.current_occupation}</p>}
              {alumnus.previous_occupation && (
                <p className="muted small">{t(language, "alumniPrevious", { previous: alumnus.previous_occupation })}</p>
              )}
              {study && <p className="muted small">{t(language, "alumniStudy", { study })}</p>}
              {alumnus.interests && (
                <p className="muted small">{t(language, "alumniInterests", { interests: shortened(alumnus.interests) })}</p>
              )}

              {outcome?.id === alumnus.id ? (
                <Outcome text={t(language, outcome.delivered ? "alumniSent" : "alumniSavedNotSent", { email })} />
              ) : alumnus.requested === "sent" ? (
                <p className="alumnus-requested" role="status">
                  {t(language, "alumniRequested")}
                </p>
              ) : asking === alumnus.id ? (
                <RequestForm
                  language={language}
                  alumnus={alumnus}
                  email={email}
                  me={me}
                  onMe={onMe}
                  onCancel={() => setAsking(null)}
                  onSend={async (question) => {
                    const result = await onRequest(alumnus, question);
                    if (result.ok) {
                      setOutcome({ id: alumnus.id, delivered: result.delivered });
                      setAsking(null);
                    }
                    return result;
                  }}
                />
              ) : (
                <>
                  {alumnus.requested === "not_sent" && <p className="muted small">{t(language, "alumniNotSentBefore")}</p>}
                  <button
                    type="button"
                    className="secondary small-button"
                    aria-label={t(language, "alumniAskLabel", { name: alumnus.name })}
                    onClick={() => {
                      setAsking(alumnus.id);
                      setOutcome(null);
                    }}
                  >
                    {t(language, "alumniAsk")}
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {!all && alumni.length > FIRST_ALUMNI && (
        <button type="button" className="link" onClick={() => setAll(true)}>
          {t(language, "alumniShowAll", { count: String(alumni.length) })}
        </button>
      )}
    </>
  );
}

// What a request ended in. The form it takes the place of is gone, and the button the student
// clicked with it, so this line takes the focus and is brought into view. Without that the
// window would jump to the next alumnus and the student would not see what happened.
function Outcome({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <p ref={ref} className="notice" role="status" tabIndex={-1}>
      {text}
    </p>
  );
}

// The request for one alumnus: who the student is and what they want to ask. Nothing goes out
// until the student clicks the button.
function RequestForm({
  language,
  alumnus,
  email,
  me,
  onMe,
  onCancel,
  onSend,
}: {
  language: Language;
  alumnus: Alumnus;
  email: string;
  me: AboutMe;
  onMe: (me: AboutMe) => void;
  onCancel: () => void;
  onSend: (question: string) => Promise<AlumniRequestResult>;
}) {
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameId = useId();
  const studyId = useId();
  const questionId = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (me.name.trim() === "" || me.study.trim() === "" || question.trim() === "") return setError("incomplete");
    setSending(true);
    setError(null);
    const result = await onSend(question);
    // After a request that went well this form is gone.
    if (!result.ok) {
      setError(result.code);
      setSending(false);
    }
  }

  return (
    <form className="alumnus-form" onSubmit={submit} noValidate aria-label={t(language, "alumniAskLabel", { name: alumnus.name })}>
      <label htmlFor={nameId}>{t(language, "alumniNameLabel")}</label>
      <input
        id={nameId}
        type="text"
        autoComplete="name"
        value={me.name}
        maxLength={MAX_NAME_LENGTH}
        autoFocus
        onChange={(event) => onMe({ ...me, name: event.target.value })}
      />
      <label htmlFor={studyId}>{t(language, "alumniStudyLabel")}</label>
      <input id={studyId} type="text" value={me.study} maxLength={MAX_STUDY_LENGTH} onChange={(event) => onMe({ ...me, study: event.target.value })} />
      <label htmlFor={questionId}>{t(language, "alumniQuestionLabel")}</label>
      <textarea id={questionId} rows={3} value={question} maxLength={MAX_ALUMNI_QUESTION_LENGTH} onChange={(event) => setQuestion(event.target.value)} />
      {error && (
        <div className="notice notice-error" role="alert">
          <p>{t(language, alumniErrorKey(error))}</p>
        </div>
      )}
      <div className="actions">
        <button type="submit" className="primary" disabled={sending}>
          {sending ? t(language, "talkSending") : t(language, "alumniSend")}
        </button>
        <button type="button" className="link" disabled={sending} onClick={onCancel}>
          {t(language, "cancel")}
        </button>
      </div>
      <p className="muted small">{t(language, "alumniFormNote", { email })}</p>
    </form>
  );
}
