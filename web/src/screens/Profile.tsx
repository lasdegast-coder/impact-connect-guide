import { useState } from "react";
import { useFocusOnMount } from "../components/focus";
import { RoutePicture } from "../components/RoutePanorama";
import { type Analysis, CATEGORIES, type Category, type Point, type Route } from "../guide";
import { type Language, t, type TextKey } from "../i18n";
import type { Guide } from "../useGuide";
import { AnalysisPoints, CATEGORY_TEXTS, VALUE_TEXTS } from "./AnalysisScreen";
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
  const value = (name: string) => (VALUE_TEXTS[name] ? t(language, VALUE_TEXTS[name]) : name);
  const places = practical?.locations?.map(value).join(", ");
  const fromCv = shown ? only(shown, (point) => point.source === "cv") : null;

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
            {/* A small bridge as in the logo: one arch per part. */}
            <div
              className="strength-bridge"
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

      {tab === "cv" && (
        <div className="profile-panel">
          <section className="profile-section">
            <h2>{t(language, "privacyCvTitle")}</h2>
            <p className="notice">{t(language, "privacyCvText")}</p>
          </section>
          <section className="profile-section">
            <h2>{t(language, "profileCvFromTitle")}</h2>
            {fromCv && fromCv.points.length > 0 ? (
              <>
                <p className="muted">{t(language, "profileCvFound")}</p>
                {points(fromCv)}
              </>
            ) : (
              <p className="empty-box">{t(language, shown ? "profileCvNothing" : "profileCvLater")}</p>
            )}
          </section>
          <section className="profile-section">
            <h2>{t(language, "profileDocsTitle")}</h2>
            <div className="rows">
              <Row title={t(language, "profileDocAnalysis")} text={t(language, "profileDocAnalysisText")}>
                <span className="tag">{t(language, "profileSoon")}</span>
              </Row>
            </div>
          </section>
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
