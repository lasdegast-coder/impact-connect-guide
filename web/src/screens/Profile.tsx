import { useState } from "react";
import { useFocusOnMount } from "../components/focus";
import { RoutePicture } from "../components/RoutePanorama";
import type { Analysis, Category, Point, Route } from "../guide";
import { type Language, t, type TextKey } from "../i18n";
import type { Guide } from "../useGuide";
import { AnalysisPoints, Filters, VALUE_TEXTS } from "./AnalysisScreen";
import { Row } from "./Settings";

type Tab = "profile" | "cv" | "preferences" | "memory";

const TABS: { id: Tab; name: TextKey }[] = [
  { id: "profile", name: "profileTabProfile" },
  { id: "cv", name: "profileTabCv" },
  { id: "preferences", name: "profileTabPreferences" },
  { id: "memory", name: "profileTabMemory" },
];

const ROUTE_TEXTS: Record<Route, { name: TextKey; text: TextKey }> = {
  island: { name: "routeIslandName", text: "routeIslandText" },
  land: { name: "routeLandName", text: "routeLandText" },
  on_track: { name: "routeOnTrackName", text: "routeOnTrackText" },
};

// The kinds of point that say who the student is. The first tab shows these. The tab
// "Memory" shows every point.
const ABOUT: Category[] = ["enjoy", "energy", "strengths", "experience", "archetype"];

// How full the profile is, in four parts. The sentence under it says what the next part is.
const STRENGTH_WORDS: TextKey[] = ["strengthEmpty", "strengthStarted", "strengthHalf", "strengthGood", "strengthComplete"];

// The profile: what the guide knows about the student, to look at. Nothing can be changed
// here. Changing a point happens in the Check step, so there is one place for it.
export function Profile({ language, guide, email, onBack }: { language: Language; guide: Guide; email: string; onBack: () => void }) {
  const { conversation, analysis } = guide.state;
  const section = useFocusOnMount<HTMLElement>();
  const [tab, setTab] = useState<Tab>("profile");
  // The analysis is shown here once the guide has presented it to the student (step 3).
  const shown = conversation?.presented_at && analysis && analysis.points.length > 0 ? analysis : null;
  const route = conversation ? ROUTE_TEXTS[conversation.route] : null;
  const practical = shown?.practical_constraints;
  const hasPreferences = Boolean(
    practical &&
      (practical.hours_per_week !== undefined ||
        practical.period ||
        practical.languages?.length ||
        practical.locations?.length ||
        practical.paid ||
        practical.study_level),
  );

  // The four parts of a full profile, in the order the student reaches them.
  const parts: { done: boolean; next: TextKey }[] = [
    { done: Boolean(conversation), next: "strengthNextStart" },
    { done: Boolean(shown), next: "strengthNextAnalysis" },
    { done: hasPreferences, next: "strengthNextPreferences" },
    { done: Boolean(shown?.confirmed_at), next: "strengthNextConfirm" },
  ];
  const strength = parts.filter((part) => part.done).length;
  const next = parts.find((part) => !part.done);
  const places = practical?.locations?.map((place) => (VALUE_TEXTS[place] ? t(language, VALUE_TEXTS[place]) : place)).join(", ");
  const about = shown ? only(shown, (point) => ABOUT.includes(point.category)) : null;
  const fromCv = shown ? only(shown, (point) => point.source === "cv") : null;

  return (
    <section className="profile" ref={section} tabIndex={-1} aria-label={t(language, "navProfile")}>
      <div className="tabs" role="group" aria-label={t(language, "navProfile")}>
        {TABS.map((item) => (
          <button key={item.id} type="button" className="tab" aria-pressed={item.id === tab} onClick={() => setTab(item.id)}>
            {t(language, item.name)}
          </button>
        ))}
      </div>

      {tab === "profile" && (
        <div className="profile-layout">
          <div className="strength">
            <p className="strength-label">{t(language, "strengthLabel")}</p>
            <p className="strength-word">{t(language, STRENGTH_WORDS[strength])}</p>
            {/* The same small bridge as at the top of the page: one arch per part. */}
            <div
              className="step-bridge strength-bridge"
              role="img"
              aria-label={t(language, "strengthOf", { count: String(strength), total: String(parts.length) })}
            >
              {parts.map((part, index) => (
                <span key={part.next} className={part.done ? "step done" : index === parts.findIndex((item) => !item.done) ? "step current" : "step"}>
                  <span className="arch" />
                </span>
              ))}
            </div>
            <p className="muted small">{t(language, next ? next.next : "strengthNextDone")}</p>
          </div>

          <div className="profile-main">
            <div className="profile-card">
              <div className="profile-card-text">
                <p className="profile-name">{email}</p>
                <p className="profile-headline">{route ? t(language, route.name) : t(language, "profileRouteNone")}</p>
                {route && <p className="profile-route">{t(language, route.text)}</p>}
                <p className="profile-foot">
                  {places && <span>{places}</span>}
                  <span className={shown?.confirmed_at ? "badge on" : "badge"}>
                    {t(language, !shown ? "profileBadgeNone" : shown.confirmed_at ? "profileBadgeConfirmed" : "profileBadgeOpen")}
                  </span>
                </p>
              </div>
              {conversation && <RoutePicture route={conversation.route} />}
            </div>

            {about && about.points.length > 0 ? (
              <>
                <AnalysisPoints language={language} analysis={about} editing={null} busy={false} error={null} onCorrect={async () => {}} showFilters={false} />
                <p>
                  <button type="button" className="link" onClick={() => setTab("memory")}>
                    {t(language, "profileSeeAll")}
                  </button>
                </p>
              </>
            ) : (
              <p className="notice">{t(language, "profileAnalysisLater")}</p>
            )}
          </div>
        </div>
      )}

      {tab === "cv" && (
        <div className="profile-panel">
          <div className="rows">
            <Row title={t(language, "privacyCvTitle")} text={t(language, "privacyCvText")} />
          </div>
          {fromCv && fromCv.points.length > 0 ? (
            <>
              <p className="muted">{t(language, "profileCvFound")}</p>
              <AnalysisPoints language={language} analysis={fromCv} editing={null} busy={false} error={null} onCorrect={async () => {}} showFilters={false} />
            </>
          ) : (
            <p className="notice">{t(language, shown ? "profileCvNothing" : "profileCvLater")}</p>
          )}
        </div>
      )}

      {tab === "preferences" && (
        <div className="profile-panel">
          {practical && hasPreferences ? (
            <Filters language={language} practical={practical} />
          ) : (
            <p className="notice">{t(language, "profilePreferencesLater")}</p>
          )}
        </div>
      )}

      {tab === "memory" && (
        <div className="profile-panel">
          {shown ? (
            <>
              <p className="muted">
                {t(language, "profileMemoryIntro")} {t(language, "profileChangeHint")}
              </p>
              <AnalysisPoints language={language} analysis={shown} editing={null} busy={false} error={null} onCorrect={async () => {}} showFilters={false} />
            </>
          ) : (
            <p className="notice">{t(language, "profileAnalysisLater")}</p>
          )}
        </div>
      )}

      <div className="actions profile-panel">
        <button type="button" className="primary" onClick={onBack}>
          {t(language, "profileBack")}
        </button>
      </div>
    </section>
  );
}

// The same analysis with only some of its points, and without the open questions.
function only(analysis: Analysis, keep: (point: Point) => boolean): Analysis {
  return { ...analysis, points: analysis.points.filter(keep), open_questions: [] };
}
