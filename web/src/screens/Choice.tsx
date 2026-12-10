import { ErrorNotice } from "../components/Notice";
import { Steps } from "../components/Steps";
import { useFocusOnMount } from "../components/focus";
import { type Language, t } from "../i18n";
import type { Guide } from "../useGuide";
import { TalkForm } from "./Talk";

// Step 5: the analysis is confirmed. The student chooses to see recommendations, or says they
// still don't know where they stand, which leads to a conversation with a person.
export function Choice({ language, guide, reaction, onReply }: { language: Language; guide: Guide; reaction: string | null; onReply: () => void }) {
  const { busy, error } = guide.state;
  const heading = useFocusOnMount<HTMLHeadingElement>();
  return (
    <>
      <Steps language={language} step={5} />
      {reaction && (
        <>
          <div className="message guide">{reaction}</div>
          <p>
            <button type="button" className="link" disabled={busy} onClick={onReply}>
              {t(language, "choiceReply")}
            </button>
          </p>
        </>
      )}
      <section className="card">
        <h2 ref={heading} tabIndex={-1}>
          {t(language, "choiceTitle")}
        </h2>
        <div className="choices">
          <button type="button" className="primary" disabled={busy} onClick={() => void guide.choose("recommendations")}>
            {t(language, "choiceRecommendations")}
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={() => void guide.choose("unsure")}>
            {t(language, "choiceUnsure")}
          </button>
        </div>
        <ErrorNotice language={language} code={error} />
        <p>
          <button type="button" className="link" disabled={busy} onClick={() => void guide.open("analysis")}>
            {t(language, "choiceViewAnalysis")}
          </button>
        </p>
      </section>
    </>
  );
}

// Steps 6 to 8 are built in the next phase. Until then this screen says so honestly.
export function Recommendations({ language, guide, onTalk }: { language: Language; guide: Guide; onTalk: () => void }) {
  const { busy, error } = guide.state;
  const heading = useFocusOnMount<HTMLHeadingElement>();
  return (
    <>
      <Steps language={language} step={6} />
      <section className="card">
        <h2 ref={heading} tabIndex={-1}>
          {t(language, "recommendationsTitle")}
        </h2>
        <p>{t(language, "recommendationsText")}</p>
        <ErrorNotice language={language} code={error} />
        <div className="choices">
          <button type="button" className="primary" onClick={onTalk}>
            {t(language, "talkButton")}
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={() => void guide.open("analysis")}>
            {t(language, "choiceViewAnalysis")}
          </button>
        </div>
      </section>
    </>
  );
}

// Step 9, reached with "I still don't know where I stand": a short, warm message and the form.
// No guilt and no last question.
export function StillUnsure({ language, guide }: { language: Language; guide: Guide }) {
  const { busy, error } = guide.state;
  const heading = useFocusOnMount<HTMLHeadingElement>();
  return (
    <>
      <Steps language={language} step={9} />
      <section className="card">
        <h2 ref={heading} tabIndex={-1}>
          {t(language, "talkTitle")}
        </h2>
        <p>{t(language, "talkUnsure")}</p>
        <TalkForm language={language} guide={guide} />
      </section>
      <ErrorNotice language={language} code={error} />
      <div className="actions">
        <button type="button" className="link" disabled={busy} onClick={() => void guide.choose("recommendations")}>
          {t(language, "choiceRecommendations")}
        </button>
        <button type="button" className="link" disabled={busy} onClick={() => void guide.open("analysis")}>
          {t(language, "choiceViewAnalysis")}
        </button>
      </div>
    </>
  );
}
