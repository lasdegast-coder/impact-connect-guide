import { type ReactNode, useEffect, useState } from "react";
import {
  aboutText,
  type Batch,
  type Card,
  cardsErrorKey,
  COSTS_TEXTS,
  deadlineText,
  type Exclusion,
  hasFilters,
  hoursText,
  LANGUAGE_TEXTS,
  LONG_TEXT,
  PLACE_TEXTS,
  safeLink,
  shortened,
  TYPE_TEXTS,
} from "../cards";
import { useFocusOnMount } from "../components/focus";
import { canRetry } from "../guide";
import { VALUE_TEXTS } from "./AnalysisScreen";
import { type Language, t, type TextKey } from "../i18n";
import type { Guide } from "../useGuide";

type State = { status: "loading" } | { status: "ready"; batch: Batch } | { status: "error"; code: string };

// Steps 6 and 7: the programmes that fit the student's analysis. Every card says why it fits,
// with the student's own words underneath, and what was filtered on stays visible. Which
// programmes are shown and what the why-lines may say is decided by the recommend function.
//
// Still to come: like and dislike, showing more programmes, and the alumni.
export function Cards({ language, guide, onTalk }: { language: Language; guide: Guide; onTalk: () => void }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const heading = useFocusOnMount<HTMLHeadingElement>();

  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    void guide.recommend().then((result) => {
      if (current) setState(result.ok ? { status: "ready", batch: result.batch } : { status: "error", code: result.code });
    });
    return () => {
      current = false;
    };
    // Once when the screen opens, and again after "Try again". `guide` is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const batch = state.status === "ready" ? state.batch : null;
  const empty = batch !== null && batch.cards.length === 0;
  const numbers: Record<string, string> = batch
    ? { total: String(batch.total), candidates: String(batch.candidates), count: String(batch.cards.length) }
    : {};
  const title: TextKey = state.status === "loading" ? "cardsLoadingTitle" : empty ? "cardsEmptyTitle" : "cardsTitle";
  const analysisButton = (
    <button type="button" className={empty ? "primary" : "secondary"} disabled={guide.state.busy} onClick={() => void guide.open("analysis")}>
      {t(language, "choiceViewAnalysis")}
    </button>
  );

  return (
    <>
      <section className="rec-head" aria-busy={state.status === "loading"}>
        <h2 ref={heading} tabIndex={-1}>
          {t(language, title)}
        </h2>
        {/* Read out by a screen reader when the search is done. */}
        <div role="status">
          {state.status === "loading" && (
            <p className="rec-loading">
              <span className="rec-pulse" aria-hidden="true" />
              {t(language, "cardsLoading")}
            </p>
          )}
          {batch && !empty && (
            <>
              <p>{t(language, "cardsIntro")}</p>
              <p className="muted">{t(language, batch.candidates === batch.total ? "cardsCountAll" : "cardsCount", numbers)}</p>
            </>
          )}
          {batch && empty && <p>{t(language, "cardsEmptyText", numbers)}</p>}
        </div>
        {state.status === "error" && (
          <div className="notice notice-error" role="alert">
            <p>{t(language, cardsErrorKey(state.code))}</p>
            {canRetry(state.code) && (
              <button type="button" className="secondary" onClick={() => setAttempt((number) => number + 1)}>
                {t(language, "tryAgain")}
              </button>
            )}
          </div>
        )}
      </section>

      {batch && <FilterSummary language={language} batch={batch} startOpen={empty} />}

      {batch && !empty && (
        <>
          <ol className="rec-list">
            {batch.cards.map((card) => (
              <ProgrammeCard key={card.id} language={language} card={card} />
            ))}
          </ol>
          <p className="rec-note muted small">{t(language, "cardsNote")}</p>
        </>
      )}

      <div className="actions">
        {empty && analysisButton}
        <button type="button" className="secondary" onClick={onTalk}>
          {t(language, "talkButton")}
        </button>
        {!empty && analysisButton}
      </div>
    </>
  );
}

// A fixed value of the programmes database in the student's language. A value the website has
// no text for is shown as the sheet has it.
function label(language: Language, texts: Record<string, TextKey>, value: string): string {
  return texts[value] ? t(language, texts[value]) : value;
}

// What the search filtered on, with how many programmes each point took out.
function FilterSummary({ language, batch, startOpen }: { language: Language; batch: Batch; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const { filters } = batch;
  if (!hasFilters(filters)) return <p className="rec-filters muted small">{t(language, "cardsFiltersNone")}</p>;

  const rows: { name: TextKey; value: ReactNode; removed: number }[] = [];
  if (filters.languages.length > 0) {
    rows.push({ name: "filterLanguages", value: filters.languages.map((value) => label(language, LANGUAGE_TEXTS, value)).join(", "), removed: filters.removed.language });
  }
  if (filters.locations.length > 0) {
    rows.push({ name: "filterLocations", value: filters.locations.map((value) => label(language, VALUE_TEXTS, value)).join(", "), removed: filters.removed.location });
  }
  if (filters.hours_per_week !== null) {
    rows.push({ name: "filterHours", value: t(language, "cardsFilterHoursValue", { hours: String(filters.hours_per_week) }), removed: filters.removed.hours });
  }
  if (filters.paid_only) rows.push({ name: "filterPaid", value: t(language, "valuePaidOnly"), removed: filters.removed.paid });
  if (filters.exclusions.length > 0) {
    rows.push({
      name: "cardsFilterAvoid",
      value: (
        <ul className="rec-exclusions">
          {filters.exclusions.map((exclusion) => (
            <li key={`${exclusion.kind}-${exclusion.value}`}>
              {exclusionText(language, exclusion)}
              <span className="rec-said">
                {t(language, "analysisYouSaid")} “{exclusion.avoid}”
              </span>
            </li>
          ))}
        </ul>
      ),
      removed: filters.removed.avoid,
    });
  }

  return (
    <details className="rec-filters" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{t(language, "cardsFiltersTitle")}</summary>
      <dl className="filters">
        {rows.map((row) => (
          <div key={row.name}>
            <dt>{t(language, row.name)}</dt>
            <dd>
              {row.value}
              <span className="rec-removed">{t(language, "cardsRemoved", { count: String(row.removed) })}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="muted small">{t(language, "cardsRemovedNote")}</p>
    </details>
  );
}

function exclusionText(language: Language, exclusion: Exclusion): string {
  if (exclusion.kind === "type") return label(language, TYPE_TEXTS, exclusion.value);
  if (exclusion.kind === "costs") return label(language, COSTS_TEXTS, exclusion.value);
  return t(language, exclusion.kind === "field" ? "cardsExcludeField" : "cardsExcludeWay", { value: exclusion.value });
}

// One programme: what it is, why it fits this student, and the practical facts. The facts come
// from the programmes database. Free text (the description, hours, details) is shown in the
// language the team wrote it in.
function ProgrammeCard({ language, card }: { language: Language; card: Card }) {
  const { programme } = card;
  const [expanded, setExpanded] = useState(false);
  const about = aboutText(programme);
  const long = about.length > LONG_TEXT;
  const link = safeLink(programme.url);
  const day = new Intl.DateTimeFormat(language === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric" });

  const facts: { name: TextKey; value: string; detail?: string | null }[] = [];
  const place = label(language, PLACE_TEXTS, programme.location);
  // The detail is left out when it only repeats the place, in the website's words or the sheet's.
  const repeats = sameText(programme.location_details, place) || sameText(programme.location_details, programme.location);
  facts.push({ name: "cardsPlace", value: place, detail: repeats ? null : programme.location_details });
  const hours = hoursText(programme.hours_per_week);
  if (hours) facts.push({ name: "cardsHours", value: "text" in hours ? hours.text : t(language, hours.key, hours.hours ? { hours: hours.hours } : {}) });
  if (programme.duration) facts.push({ name: "cardsDuration", value: programme.duration });
  facts.push({ name: "cardsCosts", value: label(language, COSTS_TEXTS, programme.costs), detail: programme.costs_details });
  const languages = programme.languages.map((value) => label(language, LANGUAGE_TEXTS, value));
  if (languages.length > 0) {
    // Two languages in the sheet means the student can take part in either one.
    facts.push({ name: "cardsLanguage", value: languages.length === 2 ? t(language, "cardsEither", { first: languages[0], second: languages[1] }) : languages.join(", ") });
  }
  const deadline = deadlineText(programme, new Date().toISOString().slice(0, 10));
  facts.push({
    name: "cardsDeadline",
    value: t(language, deadline.key, deadline.date ? { date: day.format(new Date(`${deadline.date}T12:00:00`)) } : {}),
  });

  return (
    <li className="rec-card">
      <article aria-labelledby={`rec-${card.id}`}>
        <p className="rec-tags">
          <span className="tag">{label(language, TYPE_TEXTS, programme.type)}</span>
          <span className="tag">{programme.main_field}</span>
          {card.closed && <span className="tag tag-corrected">{t(language, "cardsNextYear")}</span>}
        </p>
        <h3 id={`rec-${card.id}`} className="rec-name">
          {programme.name}
        </h3>
        {programme.host && <p className="rec-host">{programme.host}</p>}
        {about && (
          <p className="rec-about">
            {expanded || !long ? about : shortened(about)}{" "}
            {long && (
              <button type="button" className="link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {t(language, expanded ? "cardsLess" : "cardsMore")}
              </button>
            )}
          </p>
        )}

        <div className="rec-why">
          <h4>{t(language, "cardsWhy")}</h4>
          <ul>
            {card.why.map((line) => (
              <li key={line.point_id}>
                <p>{line.text}</p>
                {line.quote && (
                  <blockquote>
                    <span className="muted small">{t(language, "analysisYouSaid")}</span> “{line.quote}”
                  </blockquote>
                )}
              </li>
            ))}
          </ul>
        </div>

        <dl className="rec-facts">
          {facts.map((fact) => (
            <div key={fact.name}>
              <dt>{t(language, fact.name)}</dt>
              <dd>
                {fact.value}
                {fact.detail && <span className="rec-detail">{fact.detail}</span>}
              </dd>
            </div>
          ))}
        </dl>

        {link && (
          <a className="rec-link" href={link} target="_blank" rel="noreferrer">
            {t(language, "cardsOpen")}
          </a>
        )}
      </article>
    </li>
  );
}

function sameText(a: string | null, b: string): boolean {
  return (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
}
