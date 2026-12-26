import { type FormEvent, useId, useState } from "react";
// Someone from the team, next to the choice whether the team may read along (decided on 21
// December 2026). From the team's photo folder in Drive, made small and without camera data.
import teamPhoto from "../assets/team/team-member.jpg";
import { Icon } from "../components/Icon";
import { ErrorNotice } from "../components/Notice";
import { RoutePanorama } from "../components/RoutePanorama";
import { STEP_ROWS } from "../components/Steps";
import { StudyEndYear } from "../components/StudyEndYear";
import { useFocusOnMount } from "../components/focus";
import { type Route, ROUTES } from "../guide";
import { type Language, t, type TextKey } from "../i18n";
import { MONTHS_WITHOUT_YEAR } from "../privacy";
import type { Guide } from "../useGuide";

// The five steps as cards on the start screen: an icon and one short line each.
const STEP_CARDS = [
  { icon: "compass", text: "startStepStart" },
  { icon: "chat", text: "startStepQuestions" },
  { icon: "quote", text: "startStepAnalysis" },
  { icon: "bookmark", text: "startStepRecommendations" },
  { icon: "user", text: "startStepTalk" },
] as const;

// Per starting point: its name, where the student stands (in their words), and what the start
// button says once it is chosen.
const ROUTE_TEXTS: Record<Route, { name: TextKey; text: TextKey; start: TextKey }> = {
  island: { name: "routeIslandName", text: "routeIslandText", start: "startFromIsland" },
  land: { name: "routeLandName", text: "routeLandText", start: "startFromLand" },
  on_track: { name: "routeOnTrackName", text: "routeOnTrackText", start: "startFromOnTrack" },
};

// Step 1: what is going to happen, the consent with the two privacy choices, and the route.
// Nothing is stored or sent to the guide before the student agreed.
export function Start({ language, guide, onCancel }: { language: Language; guide: Guide; onCancel?: () => void }) {
  const agreed = Boolean(guide.state.student?.consent_given_at);
  return (
    <>
      {agreed ? <RouteChoice language={language} guide={guide} onCancel={onCancel} /> : <Consent language={language} guide={guide} />}
    </>
  );
}

function Consent({ language, guide }: { language: Language; guide: Guide }) {
  const [ticked, setTicked] = useState(false);
  // The two privacy choices. Reading along is off until the student ticks it.
  const [teamMayRead, setTeamMayRead] = useState(false);
  const [endYear, setEndYear] = useState<number | null>(null);
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const errorId = useId();
  const yearId = useId();
  const yearHelpId = useId();
  const teamHelpId = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ticked) {
      setMissing(true);
      return;
    }
    setSaving(true);
    await guide.agree(language, { team_may_read: teamMayRead, study_end_year: endYear });
    setSaving(false);
  }

  return (
    <section className="card">
      <h2 ref={heading} tabIndex={-1} className="welcome-title">
        {t(language, "startTitle")}
      </h2>
      {/* The whole way in five steps first, in one short line each, so the student sees at a glance
          what is coming. The explanation comes after it, for whoever wants to read on. */}
      <h3>{t(language, "startStepsTitle")}</h3>
      <ol className="start-steps">
        {STEP_ROWS.map((row) => (
          <li key={row.at}>
            <span className="start-step-top">
              <span className="start-step-icon">
                <Icon name={STEP_CARDS[row.at - 1].icon} />
              </span>
              <span className="start-step-number" aria-hidden="true">
                {row.at}
              </span>
            </span>
            <strong>{t(language, row.name)}</strong>
            <span className="start-step-help">{t(language, STEP_CARDS[row.at - 1].text)}</span>
          </li>
        ))}
      </ol>

      <p>{t(language, "startIntro")}</p>
      <p>{t(language, "startTime")}</p>
      <p>{t(language, "startAi")}</p>

      <form onSubmit={submit} noValidate>
        <h3>{t(language, "consentTitle")}</h3>
        <p>{t(language, "consentStored")}</p>

        <div className="consent-choice">
          <label htmlFor={yearId}>
            {t(language, "studyEndLabel")} <span className="optional">{t(language, "consentOptional")}</span>
          </label>
          <StudyEndYear id={yearId} language={language} value={endYear} onChange={setEndYear} describedBy={yearHelpId} />
          <p className="muted small" id={yearHelpId}>
            {t(language, "studyEndHelp", { months: String(MONTHS_WITHOUT_YEAR) })}
          </p>
        </div>

        <div className="consent-choice">
          <label className="check">
            <input type="checkbox" checked={teamMayRead} aria-describedby={teamHelpId} onChange={(event) => setTeamMayRead(event.target.checked)} />
            <span>
              {t(language, "teamReadLabel")} <span className="optional">{t(language, "consentOptional")}</span>
            </span>
          </label>
          <div className="check-help team-read-help">
            <img className="team-photo" src={teamPhoto} alt={t(language, "teamPhotoAlt")} width={48} height={48} />
            <p className="muted small" id={teamHelpId}>
              {t(language, "teamReadHelp")}
            </p>
          </div>
        </div>

        <label className="check">
          <input
            type="checkbox"
            checked={ticked}
            aria-invalid={missing && !ticked}
            aria-describedby={missing && !ticked ? errorId : undefined}
            onChange={(event) => setTicked(event.target.checked)}
          />
          <span>
            {t(language, "consentCheckbox")}
            <span className="required" aria-hidden="true"> *</span>
            <span className="visually-hidden"> ({t(language, "consentRequired")})</span>
          </span>
        </label>
        <p className="muted small required-legend">
          <span className="required" aria-hidden="true">*</span> {t(language, "consentRequiredLegend")}
        </p>
        {missing && !ticked && (
          <p className="error" id={errorId} role="alert">
            {t(language, "consentNeeded")}
          </p>
        )}
        <ErrorNotice language={language} code={guide.state.error} />
        <button type="submit" className="primary" disabled={saving}>
          {t(language, "consentContinue")}
        </button>
      </form>
    </section>
  );
}

function RouteChoice({ language, guide, onCancel }: { language: Language; guide: Guide; onCancel?: () => void }) {
  const [route, setRoute] = useState<Route | null>(null);
  const [problem, setProblem] = useState<TextKey | null>(null);
  // Picking a starting point, from the picture or from the words under it.
  const choose = (option: Route) => {
    setRoute(option);
    setProblem(null);
  };
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const busy = guide.state.busy;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!route) {
      setProblem("routeNeeded");
      return;
    }
    setProblem(null);
    await guide.start(route, language);
    // When this works, a new conversation arrives and the chat screen takes over.
  }

  return (
    <form className="route-screen" onSubmit={submit} noValidate>
      <fieldset className="routes">
        <legend>
          <h2 ref={heading} tabIndex={-1}>
            {t(language, "routeTitle")} <span className="muted">{t(language, "routeTitleHint")}</span>
          </h2>
        </legend>
        {/* One landscape with the three places in it, and under it the three choices in words.
            Each choice is a radio button, so the keyboard and screen readers treat it as one
            choice out of three. A click on a place in the picture picks the same choice. */}
        <div className="route-choice">
          <RoutePanorama
            chosen={route}
            names={{
              island: t(language, ROUTE_TEXTS.island.name),
              land: t(language, ROUTE_TEXTS.land.name),
              on_track: t(language, ROUTE_TEXTS.on_track.name),
            }}
            onChoose={choose}
          />
          <div className="route-cards">
            {ROUTES.map((option) => (
              <label key={option} className={route === option ? "route selected" : "route"}>
                <input type="radio" className="visually-hidden" name="route" value={option} checked={route === option} onChange={() => choose(option)} />
                <span className="route-text">
                  <strong>{t(language, ROUTE_TEXTS[option].name)}</strong>
                  <span>{t(language, ROUTE_TEXTS[option].text)}</span>
                </span>
                <span className="route-mark" aria-hidden="true">
                  <svg viewBox="0 0 24 24" focusable="false">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      {/* Anything that went wrong is shown right above the start button. */}
      <div className="route-start">
        {problem && (
          <p className="error" role="alert">
            {t(language, problem)}
          </p>
        )}
        <ErrorNotice language={language} code={guide.state.error} />
        <div className="actions">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t(language, "startStarting") : t(language, route ? ROUTE_TEXTS[route].start : "startButton")}
          </button>
          {onCancel && (
            <button type="button" className="link" onClick={onCancel} disabled={busy}>
              {t(language, "cancel")}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
