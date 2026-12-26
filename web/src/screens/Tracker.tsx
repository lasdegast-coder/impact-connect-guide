import { type CSSProperties, useState } from "react";
import { TYPE_TEXTS } from "../cards";
import { BridgeRow } from "../components/BridgeMark";
import { useFocusOnMount } from "../components/focus";
import { Icon, type IconName } from "../components/Icon";
import { ProgrammeLogo } from "../components/ProgrammeLogo";
import { type Language, t, type TextKey } from "../i18n";
import { type Earlier, inStage, nextStage, previousStage, type Stage, STAGES } from "../tracker";
import type { Tracker as TrackerData } from "../useTracker";

export const STAGE_TEXTS: Record<Stage, { name: TextKey; empty: TextKey; icon: IconName }> = {
  saved: { name: "trackerSaved", empty: "trackerSavedEmpty", icon: "bookmark" },
  applied: { name: "trackerApplied", empty: "trackerAppliedEmpty", icon: "send" },
  in_process: { name: "trackerInProcess", empty: "trackerInProcessEmpty", icon: "clock" },
  finished: { name: "trackerFinished", empty: "trackerFinishedEmpty", icon: "check" },
};

// Every programme the student finished is a bridge of the logo, next to each other on shared
// piers, so the bridge grows with each one. Before the first, one soft bridge shows what is coming.
function FinishedBridges({ language, count }: { language: Language; count: number }) {
  const states = count === 0 ? (["todo"] as const) : Array.from({ length: count }, () => "done" as const);
  const text = count === 0 ? t(language, "trackerBridgesNone") : count === 1 ? t(language, "trackerBridgesOne") : t(language, "trackerBridgesMany", { count: String(count) });
  return (
    <div className="tracker-bridges" style={{ "--bridges": states.length } as CSSProperties}>
      <BridgeRow states={[...states]} />
      <p>{text}</p>
    </div>
  );
}

// This many earlier recommendations show at first. The rest come with a click.
const EARLIER_AT_FIRST = 6;

// The programmes that were recommended in a conversation the student closed with "Start over".
// They are kept, so starting over loses nothing. The student can still put one on the tracker, or
// throw them all away.
function EarlierProgrammes({
  language,
  earlier,
  keeping,
  typeName,
  onKeep,
  onDiscard,
}: {
  language: Language;
  earlier: Earlier[];
  keeping: string[];
  typeName: (type: string) => string;
  onKeep: (item: Earlier) => void;
  onDiscard: () => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? earlier : earlier.slice(0, EARLIER_AT_FIRST);
  return (
    <section className="earlier" aria-labelledby="earlier-title">
      <h2 id="earlier-title">{t(language, "earlierTitle")}</h2>
      <p className="muted">{t(language, "earlierIntro")}</p>
      <ul className="earlier-list">
        {shown.map((item) => (
          <li key={item.programmeId} className="tracker-card">
            <div className="tracker-head">
              <ProgrammeLogo path={item.logo} name={item.name} size="small" />
              <div>
                <p className="tracker-name">{item.name}</p>
                <p className="tracker-meta">{[item.organisation, typeName(item.type)].filter(Boolean).join(", ")}</p>
              </div>
            </div>
            {item.reaction === "dislike" && <span className="tag">{t(language, "earlierPassed")}</span>}
            {item.url && (
              <a className="tracker-link" href={item.url} target="_blank" rel="noreferrer">
                {t(language, "trackerOpen")}
              </a>
            )}
            <button
              type="button"
              className="secondary small-button tracker-next"
              aria-label={t(language, "earlierKeepLabel", { name: item.name })}
              disabled={keeping.includes(item.programmeId)}
              onClick={() => onKeep(item)}
            >
              {t(language, keeping.includes(item.programmeId) ? "earlierKeeping" : "earlierKeep")}
            </button>
          </li>
        ))}
      </ul>
      <div className="earlier-rest">
        {shown.length < earlier.length && (
          <button type="button" className="secondary small-button" onClick={() => setAll(true)}>
            {t(language, "earlierAll", { count: String(earlier.length) })}
          </button>
        )}
        <button
          type="button"
          className="link tracker-remove"
          onClick={() => {
            if (window.confirm(t(language, "earlierDiscardConfirm"))) onDiscard();
          }}
        >
          {t(language, "earlierDiscard")}
        </button>
      </div>
    </section>
  );
}

// The tracker: the programmes a student saved, in four stages next to each other (two by two on
// a narrower screen, under each other on a phone). Every programme has a button to the next stage, a way back, and a way off
// the tracker. Under it stand the programmes of earlier conversations. The rules are in
// tracker.ts, and useTracker.ts reads and saves the rows.
export function Tracker({ language, tracker }: { language: Language; tracker: TrackerData }) {
  const { items, status, unsaved, earlier, keeping } = tracker;
  const section = useFocusOnMount<HTMLElement>();
  const day = new Intl.DateTimeFormat(language === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  const stageName = (stage: Stage) => t(language, STAGE_TEXTS[stage].name);
  // The type in the student's language. A type the website has no text for is shown as the sheet has it.
  const typeName = (type: string) => (TYPE_TEXTS[type] ? t(language, TYPE_TEXTS[type]) : type);

  if (status !== "ready") {
    return (
      <section className="tracker" ref={section} tabIndex={-1} aria-label={t(language, "navTracker")}>
        {status === "loading" && (
          <p className="muted" role="status">
            {t(language, "loading")}
          </p>
        )}
        {status === "error" && (
          <div className="notice notice-error" role="alert">
            <p>{t(language, "trackerLoadError")}</p>
            <button type="button" className="secondary" onClick={tracker.retry}>
              {t(language, "tryAgain")}
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="tracker" ref={section} tabIndex={-1} aria-label={t(language, "navTracker")}>
      {unsaved && (
        <div className="notice notice-error" role="alert">
          <p>{t(language, "trackerSaveError")}</p>
        </div>
      )}
      {items.length > 0 && <FinishedBridges language={language} count={inStage(items, "finished").length} />}
      {/* A motivating word at the end of the guide: one small step this week, well done once the
          student applied, and more so once they finished a programme. Only when there is
          something on the tracker. */}
      {items.length > 0 && (
        <p className="notice tracker-cheer">
          {t(
            language,
            items.some((item) => item.stage === "finished")
              ? "trackerCheerFinished"
              : items.some((item) => item.stage !== "saved")
              ? "trackerCheerApplied"
              : "trackerCheer",
          )}
        </p>
      )}
      <div className="tracker-board">
        {STAGES.map((stage) => {
          const list = inStage(items, stage);
          const next = nextStage(stage);
          const previous = previousStage(stage);
          return (
            <section key={stage} className="tracker-column" aria-labelledby={`tracker-${stage}`}>
              <h2 id={`tracker-${stage}`} className="tracker-stage">
                <Icon name={STAGE_TEXTS[stage].icon} />
                {stageName(stage)}
                <span className="tracker-count">{list.length}</span>
              </h2>
              {list.length === 0 && (
                // An empty stage names the button that moves a programme into it. The box itself is not a button.
                <p className="empty-box">{t(language, STAGE_TEXTS[stage].empty, { button: t(language, "trackerMoveTo", { stage: stageName(stage) }) })}</p>
              )}
              {list.length > 0 && (
                <ul className="tracker-list">
                  {list.map((item) => (
                    <li key={item.id} className="tracker-card">
                      <div className="tracker-head">
                        <ProgrammeLogo path={item.logo} name={item.name} size="small" />
                        <div>
                          <p className="tracker-name">{item.name}</p>
                          <p className="tracker-meta">{[item.organisation, typeName(item.type)].filter(Boolean).join(", ")}</p>
                        </div>
                      </div>
                      {item.deadline && (
                        <p className="tracker-deadline">
                          <Icon name="calendar" />
                          {t(language, "trackerDeadline", { date: day.format(new Date(`${item.deadline}T12:00:00`)) })}
                        </p>
                      )}
                      {item.url && (
                        <a className="tracker-link" href={item.url} target="_blank" rel="noreferrer">
                          {t(language, "trackerOpen")}
                        </a>
                      )}
                      {next && (
                        <button type="button" className="secondary small-button tracker-next" onClick={() => tracker.move(item.id, next)}>
                          {t(language, "trackerMoveTo", { stage: stageName(next) })}
                        </button>
                      )}
                      <div className="tracker-rest">
                        {previous && (
                          <button type="button" className="link" onClick={() => tracker.move(item.id, previous)}>
                            {t(language, "trackerMoveBack", { stage: stageName(previous) })}
                          </button>
                        )}
                        <button
                          type="button"
                          className="link tracker-remove"
                          aria-label={t(language, "trackerRemoveLabel", { name: item.name })}
                          onClick={() => tracker.remove(item.id)}
                        >
                          {t(language, "trackerRemove")}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      {earlier.length > 0 && (
        <EarlierProgrammes
          language={language}
          earlier={earlier}
          keeping={keeping}
          typeName={typeName}
          onKeep={tracker.keep}
          onDiscard={tracker.discard}
        />
      )}
    </section>
  );
}
