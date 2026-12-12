import { useFocusOnMount } from "../components/focus";
import { Icon, type IconName } from "../components/Icon";
import { type Language, t, type TextKey } from "../i18n";
import { inStage, nextStage, previousStage, type Stage, STAGES, type Tracked } from "../tracker";

const STAGE_TEXTS: Record<Stage, { name: TextKey; empty: TextKey; icon: IconName }> = {
  saved: { name: "trackerSaved", empty: "trackerSavedEmpty", icon: "bookmark" },
  applied: { name: "trackerApplied", empty: "trackerAppliedEmpty", icon: "send" },
  in_process: { name: "trackerInProcess", empty: "trackerInProcessEmpty", icon: "clock" },
};

// The tracker: the programmes a student saved, in three stages next to each other (under each
// other on a phone). Every programme has a button to the next stage, a way back, and a way off
// the tracker. The rules are in tracker.ts.
export function Tracker({
  language,
  items,
  building,
  onMove,
  onRemove,
}: {
  language: Language;
  items: Tracked[];
  // True while the recommendations are not built yet: the tracker then says why it is empty.
  building: boolean;
  onMove: (id: string, stage: Stage) => void;
  onRemove: (id: string) => void;
}) {
  const section = useFocusOnMount<HTMLElement>();
  const day = new Intl.DateTimeFormat(language === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  const stageName = (stage: Stage) => t(language, STAGE_TEXTS[stage].name);

  return (
    <section className="tracker" ref={section} tabIndex={-1} aria-label={t(language, "navTracker")}>
      {building && <p className="tracker-note">{t(language, "trackerBuilding")}</p>}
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
              {list.length === 0 && <p className="empty-box">{t(language, STAGE_TEXTS[stage].empty)}</p>}
              {list.length > 0 && (
                <ul className="tracker-list">
                  {list.map((item) => (
                    <li key={item.id} className="tracker-card">
                      <p className="tracker-name">{item.name}</p>
                      <p className="tracker-meta">
                        {item.organisation}, {item.kind}
                      </p>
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
                        <button type="button" className="secondary small-button tracker-next" onClick={() => onMove(item.id, next)}>
                          {t(language, "trackerMoveTo", { stage: stageName(next) })}
                        </button>
                      )}
                      <div className="tracker-rest">
                        {previous && (
                          <button type="button" className="link" onClick={() => onMove(item.id, previous)}>
                            {t(language, "trackerMoveBack", { stage: stageName(previous) })}
                          </button>
                        )}
                        <button
                          type="button"
                          className="link tracker-remove"
                          aria-label={t(language, "trackerRemoveLabel", { name: item.name })}
                          onClick={() => onRemove(item.id)}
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
    </section>
  );
}
