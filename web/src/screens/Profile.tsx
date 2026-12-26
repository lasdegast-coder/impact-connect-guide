import { useState } from "react";
import { BridgeRow } from "../components/BridgeMark";
import { useFocusOnMount } from "../components/focus";
import { PreferencesEditor } from "../components/PreferencesEditor";
import { PrintSheet } from "../components/PrintSheet";
import { RoutePicture } from "../components/RoutePanorama";
import { type Analysis, CATEGORIES, type Category, type Point, type Route } from "../guide";
import { type Language, t, type TextKey } from "../i18n";
import type { Guide } from "../useGuide";
import type { Tracker } from "../useTracker";
import { AnalysisPoints, CATEGORY_TEXTS, VALUE_TEXTS } from "./AnalysisScreen";
import { Row } from "./Settings";
import { CV_HELP } from "../cvFile";

type Tab = "profile" | "documents" | "preferences" | "memory";

const TABS: { id: Tab; name: TextKey }[] = [
  { id: "profile", name: "profileTabProfile" },
  { id: "documents", name: "profileTabDocuments" },
  { id: "preferences", name: "profileTabPreferences" },
  { id: "memory", name: "profileTabMemory" },
];

const ROUTE_TEXTS: Record<Route, { name: TextKey; text: TextKey }> = {
  island: { name: "routeIslandName", text: "routeIslandText" },
  land: { name: "routeLandName", text: "routeLandText" },
  on_track: { name: "routeOnTrackName", text: "routeOnTrackText" },
};

// The parts of the first tab, in order. Each part shows the points of its kinds, or a dashed box
// that says what will come there. A part with more than one kind shows the name of each kind
// above its points. Every other point (time, practical, doubts) is on the tab "Memory".
const PARTS: { title: TextKey; empty: TextKey; categories: Category[] }[] = [
  { title: "profileAbout", empty: "profileAboutEmpty", categories: ["enjoy", "energy", "archetype"] },
  { title: "categoryStrengths", empty: "profileStrengthsEmpty", categories: ["strengths"] },
  { title: "categoryExperience", empty: "profileExperienceEmpty", categories: ["experience"] },
  { title: "profileLooking", empty: "profileLookingEmpty", categories: ["sectors", "opportunity_type"] },
];

// How full the profile is, in four parts. The sentence under it says what the next part is.
const STRENGTH_WORDS: TextKey[] = ["strengthEmpty", "strengthStarted", "strengthHalf", "strengthGood", "strengthComplete"];

// The profile: what the guide knows about the student, to look at. Nothing can be changed
// here. Changing a point happens in the Check step, so there is one place for it.
// Every tab always shows all its parts, also before there is an analysis: an empty part says
// what will come there.
export function Profile({
  language,
  guide,
  tracker,
  email,
  onBack,
}: {
  language: Language;
  guide: Guide;
  tracker: Tracker;
  email: string;
  onBack: () => void;
}) {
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
        practical.study_level ||
        practical.study_stage),
  );

  // The four parts of a full profile, in the order the student reaches them.
  const parts: { done: boolean; next: TextKey }[] = [
    { done: Boolean(conversation), next: "strengthNextStart" },
    { done: Boolean(shown), next: "strengthNextAnalysis" },
    { done: hasPreferences, next: "strengthNextPreferences" },
    { done: Boolean(shown?.confirmed_at), next: "strengthNextConfirm" },
  ];
  // There is something to put in a pdf: a summary, or programmes on the tracker.
  const hasPdf = shown !== null || tracker.items.length > 0;
  const strength = parts.filter((part) => part.done).length;
  const next = parts.find((part) => !part.done);
  const value = (name: string) => (VALUE_TEXTS[name] ? t(language, VALUE_TEXTS[name]) : name);
  const places = practical?.locations?.map(value).join(", ");

  // The search preferences: what the programme search filters on, in four cards.
  const preferences: { title: TextKey; fields: { label: TextKey; values: string[] }[] }[] = [
    {
      title: "prefTime",
      fields: [
        { label: "filterHours", values: practical?.hours_per_week !== undefined ? [String(practical.hours_per_week)] : [] },
        { label: "filterPeriod", values: practical?.period ? [practical.period] : [] },
      ],
    },
    {
      title: "prefPlace",
      fields: [
        { label: "filterLocations", values: (practical?.locations ?? []).map(value) },
        { label: "filterLanguages", values: (practical?.languages ?? []).map(value) },
      ],
    },
    {
      title: "prefTerms",
      fields: [
        { label: "filterPaid", values: practical?.paid ? [value(practical.paid)] : [] },
        { label: "filterStudyLevel", values: practical?.study_level ? [practical.study_level] : [] },
        { label: "filterStudy", values: practical?.study_stage ? [value(practical.study_stage)] : [] },
      ],
    },
    { title: "categoryAvoid", fields: [{ label: "prefAvoidLabel", values: shown?.avoid ?? [] }] },
  ];

  const points = (which: Analysis, headings = true) => (
    <AnalysisPoints language={language} analysis={which} editing={null} busy={false} error={null} onCorrect={async () => {}} showFilters={false} headings={headings} />
  );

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
            {/* The bridge of the logo, once per part. */}
            <BridgeRow
              label={t(language, "strengthOf", { count: String(strength), total: String(parts.length) })}
              states={parts.map((part, index) => (part.done ? "done" : index === parts.findIndex((item) => !item.done) ? "current" : "todo"))}
            />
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

            {PARTS.map((part) => {
              const mine = shown ? only(shown, (point) => part.categories.includes(point.category)) : null;
              return (
                <section key={part.title} className="profile-section">
                  <h2>{t(language, part.title)}</h2>
                  {mine && mine.points.length > 0 ? points(mine, part.categories.length > 1) : <p className="empty-box">{t(language, part.empty)}</p>}
                </section>
              );
            })}
            {shown && (
              <p className="profile-more">
                <button type="button" className="link" onClick={() => setTab("memory")}>
                  {t(language, "profileSeeAll")}
                </button>
              </p>
            )}
          </div>
        </div>
      )}

      {tab === "documents" && (
        <div className="profile-panel">
          <p className="muted">{t(language, "profileDocsIntro")}</p>
          <div className="rows">
            {/* The summary and the tracker in one file. The print window makes the pdf. */}
            <Row title={t(language, "profilePdf")} text={t(language, hasPdf ? "profilePdfText" : "profilePdfNothing")}>
              {hasPdf && (
                <button type="button" className="secondary small-button" disabled={tracker.status === "loading"} onClick={() => window.print()}>
                  {t(language, "profilePdfButton")}
                </button>
              )}
            </Row>
            {/* A CV is shared in the conversation and never kept. Who wants to work on theirs
                finds the university's own help here. The page is only in Dutch. */}
            <Row title={t(language, "profileDocCv")} text={t(language, "profileDocCvText")}>
              <a href={CV_HELP} target="_blank" rel="noreferrer">
                {t(language, "profileDocCvLink")}
              </a>
            </Row>
          </div>
          {hasPdf && <PrintSheet language={language} analysis={shown} tracked={tracker.items} />}
        </div>
      )}

      {tab === "preferences" && (
        <div className="profile-panel">
          <p className="muted">{t(language, "profilePreferencesIntro")}</p>
          {preferences.map((card) => (
            <section key={card.title} className="pref-card">
              <h2>{t(language, card.title)}</h2>
              <dl>
                {card.fields.map((field) => (
                  <div key={field.label}>
                    <dt>{t(language, field.label)}</dt>
                    <dd>
                      {field.values.length > 0 ? (
                        field.values.map((item) => (
                          <span key={item} className="chip">
                            {item}
                          </span>
                        ))
                      ) : (
                        <span className="muted">{t(language, "prefUnknown")}</span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          {shown && <PreferencesEditor language={language} practical={shown.practical_constraints} onSave={guide.setPreferences} />}
          <p className="muted small">{t(language, "profileChangeHint")}</p>
        </div>
      )}

      {tab === "memory" && (
        <div className="profile-panel">
          <p className="muted with-tag">
            <span>{t(language, "profileMemoryIntro")}</span>
            <span className="tag">{t(language, "profileMemoryReadOnly")}</span>
          </p>
          {shown ? (
            <>
              {points(shown)}
              <p className="muted small">{t(language, "profileChangeHint")}</p>
            </>
          ) : (
            <div className="empty-box">
              <p>{t(language, "profileMemoryEmpty")}</p>
              <p className="chips">
                {CATEGORIES.map((category) => (
                  <span key={category} className="chip">
                    {t(language, CATEGORY_TEXTS[category])}
                  </span>
                ))}
              </p>
            </div>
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
