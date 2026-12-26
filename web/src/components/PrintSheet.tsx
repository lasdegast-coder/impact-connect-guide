import { useEffect } from "react";
import { createPortal } from "react-dom";
import { TYPE_TEXTS } from "../cards";
import { type Analysis, groupPoints, PRACTICAL_CATEGORIES } from "../guide";
import { type Language, t } from "../i18n";
import { CATEGORY_TEXTS, filterRows, PointText } from "../screens/AnalysisScreen";
import { STAGE_TEXTS } from "../screens/Tracker";
import { inStage, STAGES, type Tracked } from "../tracker";
import { BridgeMark } from "./BridgeMark";

// The student's summary and tracker on paper, or as a pdf. The browser makes the file itself: the
// button in the profile opens the print window, where "Save as PDF" is one of the choices. So
// nothing is sent anywhere and no extra package is needed.
//
// The sheet is in the page all the time while the tab "Documents" is open, but it only shows in
// print, and then it is the only thing that shows (styles.css, "The pdf").
export function PrintSheet({ language, analysis, tracked }: { language: Language; analysis: Analysis | null; tracked: Tracked[] }) {
  const day = new Intl.DateTimeFormat(language === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  const groups = groupPoints(analysis?.points ?? []);
  const filters = analysis ? filterRows(language, analysis.practical_constraints) : [];

  // A browser names the file after the page.
  useEffect(() => {
    let before = document.title;
    const start = () => {
      before = document.title;
      document.title = `Impact Connect, ${t(language, "printTitle").toLowerCase()}`;
    };
    const end = () => {
      document.title = before;
    };
    window.addEventListener("beforeprint", start);
    window.addEventListener("afterprint", end);
    return () => {
      window.removeEventListener("beforeprint", start);
      window.removeEventListener("afterprint", end);
    };
  }, [language]);

  return createPortal(
    <article className="print-sheet" lang={language}>
      <header>
        <p className="print-brand">
          Impact <BridgeMark /> Connect
        </p>
        <h1>{t(language, "printTitle")}</h1>
        <p>{day.format(new Date())}</p>
      </header>

      {analysis && (
        <section>
          <h2>{t(language, "printSummary")}</h2>
          {groups.map((group) => (
            // The practical points are left out when the values below already say them.
            (filters.length === 0 || !PRACTICAL_CATEGORIES.includes(group.category)) && (
              <div key={group.category} className="print-group">
                <h3>{t(language, CATEGORY_TEXTS[group.category])}</h3>
                <ul>
                  {group.points.map((point) => (
                    <li key={point.id}>
                      <PointText language={language} point={point} />
                    </li>
                  ))}
                </ul>
              </div>
            )
          ))}
          {analysis.open_questions.length > 0 && (
            <div className="print-group">
              <h3>{t(language, "analysisOpenQuestions")}</h3>
              <ul>
                {analysis.open_questions.map((question) => (
                  <li key={question}>{question}</li>
                ))}
              </ul>
            </div>
          )}
          {filters.length > 0 && (
            <div className="print-group">
              <h3>{t(language, "categoryPractical")}</h3>
              <dl>
                {filters.map(([key, value]) => (
                  <div key={key}>
                    <dt>{t(language, key)}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </section>
      )}

      {tracked.length > 0 && (
        <section>
          <h2>{t(language, "printTracker")}</h2>
          {STAGES.map((stage) => {
            const items = inStage(tracked, stage);
            return (
              items.length > 0 && (
                <div key={stage} className="print-group">
                  <h3>{t(language, STAGE_TEXTS[stage].name)}</h3>
                  <ul>
                    {items.map((item) => (
                      <li key={item.id}>
                        <p className="point-text">{item.name}</p>
                        <p>{[item.organisation, TYPE_TEXTS[item.type] ? t(language, TYPE_TEXTS[item.type]) : item.type].filter(Boolean).join(", ")}</p>
                        {item.deadline && <p>{t(language, "trackerDeadline", { date: day.format(new Date(`${item.deadline}T12:00:00`)) })}</p>}
                        {item.url && (
                          <p>
                            <a href={item.url}>{item.url}</a>
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )
            );
          })}
        </section>
      )}
    </article>,
    document.body,
  );
}
