import { type FormEvent, useId, useState } from "react";
import { ErrorNotice } from "../components/Notice";
import { PreferencesEditor } from "../components/PreferencesEditor";
import { useFocusOnMount } from "../components/focus";
import {
  type Analysis,
  type Category,
  groupPoints,
  type GuideResult,
  MAX_CORRECTION_LENGTH,
  type Point,
  type Practical,
  PRACTICAL_CATEGORIES,
  type Preferences,
} from "../guide";
import { type Language, t, type TextKey } from "../i18n";
import { lastGuideText } from "../state";
import type { Guide } from "../useGuide";

export const CATEGORY_TEXTS: Record<Category, TextKey> = {
  enjoy: "categoryEnjoy",
  energy: "categoryEnergy",
  strengths: "categoryStrengths",
  experience: "categoryExperience",
  sectors: "categorySectors",
  opportunity_type: "categoryOpportunityType",
  time: "categoryTime",
  practical: "categoryPractical",
  avoid: "categoryAvoid",
  archetype: "categoryArchetype",
  doubt: "categoryDoubt",
};

// What the student's practical values are called on the screen. Utrecht here is a limit the
// student stated (the guide only records it when it has to be in or near Utrecht), so the screen
// says "only". A programme's own place has its texts in web/src/cards.ts.
export const VALUE_TEXTS: Record<string, TextKey> = {
  Dutch: "valueDutch",
  English: "valueEnglish",
  Utrecht: "valueOnlyUtrecht",
  Netherlands: "valueNetherlands",
  Online: "valueOnline",
  International: "valueInternational",
  paid_only: "valuePaidOnly",
  unpaid_ok: "valueUnpaidOk",
};

// Step 3: the analysis the guide presented, every point next to the student's own words. Each
// point can be changed right here. At the bottom the student says it is right, which leads to
// the programmes, or that it doesn't feel complete yet. Then they talk on with the guide or
// book a conversation with a person.
export function AnalysisScreen({
  language,
  guide,
  onAddSomething,
  onTalk,
  onConfirm,
}: {
  language: Language;
  guide: Guide;
  onAddSomething: () => void; // back to the conversation, to tell more
  onTalk: () => void; // the form for a conversation with an adviser
  onConfirm: () => void;
}) {
  const { analysis, busy, error, conversation } = guide.state;
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const [editing, setEditing] = useState<string | null>(null);
  const [incomplete, setIncomplete] = useState(false);
  // What the guide said when it presented the analysis. After a change the screen starts at the points.
  const summary = conversation?.step === 3 ? lastGuideText(guide.state) : null;
  const empty = !analysis || analysis.points.length === 0;

  return (
    <>
      {summary && <div className="message guide">{summary}</div>}

      <section className="analysis">
        <h2 ref={heading} tabIndex={-1}>
          {t(language, "analysisTitle")}
        </h2>
        <p>{t(language, "analysisIntro")}</p>

        {empty ? (
          <p className="notice">{t(language, "analysisEmpty")}</p>
        ) : (
          <AnalysisPoints
            language={language}
            analysis={analysis}
            editing={editing}
            busy={busy}
            error={error}
            mergePractical
            onPreferences={guide.setPreferences}
            onEdit={setEditing}
            onCorrect={async (pointId, text) => {
              const result = await guide.correct(pointId, text);
              if (result.ok) setEditing(null);
            }}
          />
        )}
      </section>

      {editing === null && <ErrorNotice language={language} code={error} />}
      <div className="card">
        <p>{t(language, "checkConfirmHelp")}</p>
        <div className="actions">
          <button type="button" className="primary" disabled={busy || editing !== null || empty} onClick={onConfirm}>
            {busy && editing === null ? t(language, "checkConfirming") : t(language, "checkConfirm")}
          </button>
          <button type="button" className="secondary" disabled={busy} aria-expanded={incomplete} onClick={() => setIncomplete(!incomplete)}>
            {t(language, "analysisIncomplete")}
          </button>
        </div>
        {incomplete && (
          <div className="analysis-incomplete">
            <p>{t(language, "analysisIncompleteHelp")}</p>
            <div className="actions">
              <button type="button" className="secondary" disabled={busy} onClick={onAddSomething}>
                {t(language, "analysisTalkOn")}
              </button>
              <button type="button" className="secondary" disabled={busy} onClick={onTalk}>
                {t(language, "analysisBookTalk")}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

// The points per kind, the open questions and the values the programme search will filter on.
// The profile page shows those values on a tab of their own, so there they can be left out. It
// also leaves out the name of the kind where its own heading already says it.
//
// With `mergePractical` the points about time and the practical points are one block, together
// with the values the search filters on. The block is closed until the student opens it, and
// its title line already says the values, so nothing is said twice and nothing is hidden.
export function AnalysisPoints({
  language,
  analysis,
  editing,
  busy,
  error,
  onEdit,
  onCorrect,
  showFilters = true,
  headings = true,
  mergePractical = false,
  onPreferences,
}: {
  language: Language;
  analysis: Analysis;
  editing: string | null;
  busy: boolean;
  error: string | null;
  onEdit?: (pointId: string | null) => void;
  onCorrect: (pointId: string, text: string) => Promise<void>;
  showFilters?: boolean;
  headings?: boolean;
  mergePractical?: boolean;
  // Given on the analysis screen: there the student can set the search preferences by hand.
  onPreferences?: (preferences: Preferences) => Promise<GuideResult>;
}) {
  const groups = groupPoints(analysis.points);
  const isPractical = (category: Category) => mergePractical && PRACTICAL_CATEGORIES.includes(category);
  const practical = groups.filter((group) => isPractical(group.category)).flatMap((group) => group.points);
  const filters = showFilters ? filterRows(language, analysis.practical_constraints) : [];
  const onePoint = (point: Point) => (
    <li key={point.id} className="point">
      <PointText language={language} point={point} />
      {onEdit && editing !== point.id && (
        // Every point has this same button. The description tells a screen reader which point it belongs to.
        <button type="button" className="link" disabled={busy} aria-describedby={`point-${point.id}`} onClick={() => onEdit(point.id)}>
          {t(language, "checkDisagree")}
        </button>
      )}
      {onEdit && editing === point.id && (
        <Correction language={language} point={point} busy={busy} error={error} onSave={(text) => onCorrect(point.id, text)} onCancel={() => onEdit(null)} />
      )}
    </li>
  );

  return (
    <>
      {groups
        .filter((group) => !isPractical(group.category))
        .map((group) => (
          <section key={group.category} className="point-group">
            {headings && <h3>{t(language, CATEGORY_TEXTS[group.category])}</h3>}
            <ul>{group.points.map(onePoint)}</ul>
          </section>
        ))}

      {analysis.open_questions.length > 0 && (
        <section className="point-group">
          <h3>{t(language, "analysisOpenQuestions")}</h3>
          <ul className="plain">
            {analysis.open_questions.map((question) => <li key={question}>{question}</li>)}
          </ul>
        </section>
      )}

      {mergePractical && (practical.length > 0 || filters.length > 0 || onPreferences) && (
        <details className="point-group practical-block">
          <summary>
            <h3>{t(language, "categoryPractical")}</h3>
            {filters.length > 0 && <span className="practical-line">{practicalLine(language, analysis.practical_constraints)}</span>}
          </summary>
          {filters.length > 0 && <Filters language={language} practical={analysis.practical_constraints} bare />}
          {practical.length > 0 && <ul>{practical.map(onePoint)}</ul>}
          {onPreferences && <PreferencesEditor language={language} practical={analysis.practical_constraints} onSave={onPreferences} />}
        </details>
      )}
      {!mergePractical && showFilters && <Filters language={language} practical={analysis.practical_constraints} />}
    </>
  );
}

// One point: the sentence, and the student's own words it rests on. After a correction the
// student's version comes first and the original words stay visible.
function PointText({ language, point }: { language: Language; point: Point }) {
  const corrected = point.corrected_text !== null;
  return (
    <>
      <p className="point-text" id={`point-${point.id}`}>
        {corrected ? point.corrected_text : point.text}
        {point.field && <span className="tag">{point.field}</span>}
        {corrected && <span className="tag tag-corrected">{t(language, "analysisCorrected")}</span>}
      </p>
      <blockquote>
        <span className="muted small">{t(language, point.source === "cv" ? "analysisFromCv" : "analysisYouSaid")}</span> “{point.quote}”
      </blockquote>
      {corrected && <p className="muted small">{t(language, "analysisGuideWrote", { text: point.text })}</p>}
    </>
  );
}

function Correction({
  language,
  point,
  busy,
  error,
  onSave,
  onCancel,
}: {
  language: Language;
  point: Point;
  busy: boolean;
  error: string | null;
  onSave: (text: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [text, setText] = useState(point.corrected_text ?? "");
  const [empty, setEmpty] = useState(false);
  const inputId = useId();
  const helpId = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (text.trim() === "") {
      setEmpty(true);
      return;
    }
    setEmpty(false);
    await onSave(text);
  }

  return (
    <form className="correction" onSubmit={submit} noValidate>
      <label htmlFor={inputId}>{t(language, "checkCorrectionLabel")}</label>
      <textarea
        id={inputId}
        rows={3}
        value={text}
        maxLength={MAX_CORRECTION_LENGTH}
        autoFocus
        aria-describedby={helpId}
        aria-invalid={empty}
        onChange={(event) => setText(event.target.value)}
      />
      <p id={helpId} className="muted small">
        {t(language, "checkCorrectionHelp")}
      </p>
      {empty && (
        <p className="error" role="alert">
          {t(language, "checkEmpty")}
        </p>
      )}
      <ErrorNotice language={language} code={error} />
      <div className="actions">
        <button type="submit" className="primary" disabled={busy}>
          {busy ? t(language, "checkSaving") : t(language, "checkSave")}
        </button>
        <button type="button" className="link" disabled={busy} onClick={onCancel}>
          {t(language, "cancel")}
        </button>
      </div>
    </form>
  );
}

// The values the programme search filters on, each with its name.
function filterRows(language: Language, practical: Practical): [TextKey, string][] {
  const label = (value: string) => (VALUE_TEXTS[value] ? t(language, VALUE_TEXTS[value]) : value);
  const rows: [TextKey, string][] = [];
  if (practical.hours_per_week !== undefined) rows.push(["filterHours", String(practical.hours_per_week)]);
  if (practical.period) rows.push(["filterPeriod", practical.period]);
  if (practical.languages?.length) rows.push(["filterLanguages", practical.languages.map(label).join(", ")]);
  if (practical.locations?.length) rows.push(["filterLocations", practical.locations.map(label).join(", ")]);
  if (practical.paid) rows.push(["filterPaid", label(practical.paid)]);
  if (practical.study_level) rows.push(["filterStudyLevel", practical.study_level]);
  return rows;
}

// The same values in one line, for the title of the practical block: "16 hours a week, Dutch, ...".
function practicalLine(language: Language, practical: Practical): string {
  return filterRows(language, practical)
    .map(([key, value]) => (key === "filterHours" ? t(language, "filterHoursShort", { hours: value }) : value))
    .join(", ");
}

// The hard filters of the programme search, so the student sees what will be left out. `bare`
// leaves out the box and the title, for inside the practical block that already has them.
export function Filters({ language, practical, bare = false }: { language: Language; practical: Practical; bare?: boolean }) {
  const rows = filterRows(language, practical);
  if (rows.length === 0) return null;
  const list = (
    <>
      <p className="muted small">{t(language, "analysisFiltersIntro")}</p>
      <dl className="filters">
        {rows.map(([key, value]) => (
          <div key={key}>
            <dt>{t(language, key)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
  if (bare) return list;
  return (
    <section className="point-group">
      <h3>{t(language, "analysisFilters")}</h3>
      {list}
    </section>
  );
}
