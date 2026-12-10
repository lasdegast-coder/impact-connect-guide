import { type ChangeEvent, type FormEvent, useId, useState } from "react";
import { BridgeMark } from "../components/BridgeMark";
import { ErrorNotice } from "../components/Notice";
import { RoutePanorama } from "../components/RoutePanorama";
import { useFocusOnMount } from "../components/focus";
import { MAX_EXPERIENCE_LENGTH, type Route, ROUTES } from "../guide";
import { type Language, t, type TextKey } from "../i18n";
import { pdfProblem, readPdfText } from "../pdf";
import type { Guide } from "../useGuide";

// Per choice: its name, where the student stands (in their words), and what we do from there.
// Per starting point: its name, what it means, what Impact Connect does for a student who
// starts there, and what the start button says once it is chosen.
const ROUTE_TEXTS: Record<Route, { name: TextKey; text: TextKey; help: TextKey; start: TextKey }> = {
  island: { name: "routeIslandName", text: "routeIslandText", help: "routeIslandHelp", start: "startFromIsland" },
  land: { name: "routeLandName", text: "routeLandText", help: "routeLandHelp", start: "startFromLand" },
  on_track: { name: "routeOnTrackName", text: "routeOnTrackText", help: "routeOnTrackHelp", start: "startFromOnTrack" },
};

// Step 1: what is going to happen, the consent, the route, and (optionally) the student's
// experience. Nothing is stored or sent to the guide before the student agreed.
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
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const errorId = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ticked) {
      setMissing(true);
      return;
    }
    setSaving(true);
    await guide.agree(language);
    setSaving(false);
  }

  return (
    <section className="card">
      <h2 ref={heading} tabIndex={-1} className="welcome-title">
        {t(language, "startTitle")}
      </h2>
      <p>{t(language, "startIntro")}</p>
      <p>{t(language, "startTime")}</p>
      <p>{t(language, "startAi")}</p>

      <form onSubmit={submit} noValidate>
        <h3>{t(language, "consentTitle")}</h3>
        <p className="callout">{t(language, "consentTransparency")}</p>
        <p>{t(language, "consentStored")}</p>
        <label className="check">
          <input
            type="checkbox"
            checked={ticked}
            aria-invalid={missing && !ticked}
            aria-describedby={missing && !ticked ? errorId : undefined}
            onChange={(event) => setTicked(event.target.checked)}
          />
          <span>{t(language, "consentCheckbox")}</span>
        </label>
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
  const [experience, setExperience] = useState("");
  const [problem, setProblem] = useState<TextKey | null>(null);
  // Picking a starting point, from the picture or from the words under it.
  const choose = (option: Route) => {
    setRoute(option);
    setProblem(null);
  };
  const [pdf, setPdf] = useState<{ state: "idle" | "reading" } | { state: "problem"; key: TextKey }>({ state: "idle" });
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const experienceId = useId();
  const helpId = useId();
  const busy = guide.state.busy;
  const tooLong = experience.trim().length > MAX_EXPERIENCE_LENGTH;

  async function choosePdf(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so the same file can be chosen again
    if (!file) return;
    const wrong = pdfProblem(file);
    if (wrong) {
      setPdf({ state: "problem", key: wrong });
      return;
    }
    setPdf({ state: "reading" });
    try {
      const text = await readPdfText(file);
      if (text === "") {
        setPdf({ state: "problem", key: "experiencePdfFailed" });
        return;
      }
      setExperience((current) => (current.trim() === "" ? text : `${current.trim()}\n\n${text}`));
      setPdf({ state: "idle" });
    } catch {
      setPdf({ state: "problem", key: "experiencePdfFailed" });
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!route) {
      setProblem("routeNeeded");
      return;
    }
    if (tooLong) return;
    setProblem(null);
    await guide.start(route, language, experience);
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
                  <span className="route-help">
                    <BridgeMark />
                    {t(language, ROUTE_TEXTS[option].help)}
                  </span>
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

      <div className="route-rest">
        <details className="experience">
          <summary>{t(language, "experienceTitle")}</summary>
          <p id={helpId}>{t(language, "experienceIntro")}</p>
          <label htmlFor={experienceId}>{t(language, "experienceLabel")}</label>
          <textarea
            id={experienceId}
            rows={6}
            value={experience}
            aria-describedby={helpId}
            aria-invalid={tooLong}
            onChange={(event) => setExperience(event.target.value)}
          />
          {experience.trim() !== "" && !tooLong && <p className="muted small">{t(language, "experienceSeen")}</p>}
          {tooLong && (
            <p className="error" role="alert">
              {t(language, "experienceTooLong", {
                count: String(experience.trim().length),
                max: String(MAX_EXPERIENCE_LENGTH),
              })}
            </p>
          )}
          <label className="file">
            <span>{pdf.state === "reading" ? t(language, "experiencePdfReading") : t(language, "experiencePdf")}</span>
            <input type="file" accept="application/pdf,.pdf" disabled={pdf.state === "reading"} onChange={choosePdf} />
          </label>
          {pdf.state === "problem" && (
            <p className="error" role="alert">
              {t(language, pdf.key)}
            </p>
          )}
        </details>
      </div>

      {/* Anything that went wrong is shown right above the start button. */}
      <div className="route-start">
        {problem && (
          <p className="error" role="alert">
            {t(language, problem)}
          </p>
        )}
        <ErrorNotice language={language} code={guide.state.error} />
        <div className="actions">
          <button type="submit" className="primary" disabled={busy || tooLong || pdf.state === "reading"}>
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
