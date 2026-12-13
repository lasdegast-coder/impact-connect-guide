import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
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
  nextOpen,
  PLACE_TEXTS,
  type Reaction,
  safeLink,
  shortened,
  swipeReaction,
  swipeThreshold,
  TYPE_TEXTS,
  withReaction,
} from "../cards";
import { BridgeBuilding } from "../components/BridgeBuilding";
import { useFocusOnMount } from "../components/focus";
import { Icon } from "../components/Icon";
import { canRetry } from "../guide";
import { VALUE_TEXTS } from "./AnalysisScreen";
import { type Language, t, type TextKey } from "../i18n";
import type { Guide } from "../useGuide";

type State = { status: "loading" } | { status: "ready"; batch: Batch } | { status: "error"; code: string };

// The deck shows the cards one at a time. The list shows what the student saved and put aside.
type View = "deck" | "list";

// Steps 6 and 7: the programmes that fit the student's analysis. The student sees them one at
// a time and gives each a like or a dislike, with the thumbs, by swiping the card or with the
// arrow keys. A like puts the programme on the shortlist, which shows after the last card.
// Every card says why it fits, with the student's own words underneath, and what was filtered
// on stays visible. Which programmes are shown and what the why-lines may say is decided by
// the recommend function.
//
// Still to come: showing more programmes based on the likes and dislikes, and the alumni.
export function Cards({ language, guide, onTalk }: { language: Language; guide: Guide; onTalk: () => void }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<View>("deck");
  const [index, setIndex] = useState(0); // the card the deck shows
  const [unsaved, setUnsaved] = useState<string | null>(null); // the programme whose answer could not be saved
  const [said, setSaid] = useState(""); // what a screen reader hears after an answer
  const heading = useFocusOnMount<HTMLHeadingElement>();
  // Answers are sent one after the other, so a change of mind never arrives before the first answer.
  const sending = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    void guide.recommend().then((result) => {
      if (!current) return;
      if (!result.ok) return setState({ status: "error", code: result.code });
      // A student who comes back goes on where they stopped, or sees the shortlist when every
      // card has an answer.
      const open = nextOpen(result.batch.cards);
      setIndex(Math.max(open, 0));
      setView(open === -1 ? "list" : "deck");
      setState({ status: "ready", batch: result.batch });
    });
    return () => {
      current = false;
    };
    // Once when the screen opens, and again after "Try again". `guide` is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const batch = state.status === "ready" ? state.batch : null;
  const empty = batch !== null && batch.cards.length === 0;
  const listed = batch !== null && !empty && view === "list";
  const liked = batch ? batch.cards.filter((card) => card.reaction === "like").length : 0;
  const numbers: Record<string, string> = batch
    ? { total: String(batch.total), candidates: String(batch.candidates), count: String(batch.cards.length), liked: String(liked) }
    : {};
  const title: TextKey = state.status === "loading" ? "cardsLoadingTitle" : empty ? "cardsEmptyTitle" : listed ? "listTitle" : "cardsTitle";

  const change = (cardId: string, reaction: Reaction | null) =>
    setState((now) => (now.status === "ready" ? { ...now, batch: withReaction(now.batch, cardId, reaction) } : now));

  // The answer shows at once and is saved behind the scenes. When saving fails the student is
  // told and the cards go back to what the server holds. `deckIndex` is given when the answer
  // came from the deck: the deck then goes back to that card.
  const answer = (card: Card, reaction: Reaction | null, deckIndex?: number) => {
    setUnsaved(null);
    change(card.id, reaction);
    sending.current = sending.current.then(async () => {
      const result = await guide.react(card.id, reaction).catch(() => ({ ok: false as const }));
      if (result.ok) return;
      const saved = await guide.recommend().catch(() => ({ ok: false as const }));
      if (saved.ok) setState({ status: "ready", batch: saved.batch });
      else change(card.id, card.reaction);
      setUnsaved(card.programme.name);
      if (deckIndex !== undefined) {
        setIndex(deckIndex);
        setView("deck");
      }
    });
  };

  const answerInDeck = (card: Card, reaction: Reaction) => {
    if (!batch) return;
    const at = batch.cards.findIndex((item) => item.id === card.id);
    answer(card, reaction, at);
    setSaid(t(language, reaction === "like" ? "deckSaved" : "deckPassed", { name: card.programme.name }));
    const next = nextOpen(withReaction(batch, card.id, reaction).cards, at);
    if (next === -1) show("list");
    else setIndex(next);
  };

  // From the deck to the shortlist and back: reading starts at the top again.
  const show = (next: View) => {
    if (next === "deck" && batch) setIndex(Math.max(nextOpen(batch.cards), 0));
    setView(next);
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  };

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
        {/* Read out by a screen reader when the search is done, and when the shortlist changes. */}
        <div role="status">
          {state.status === "loading" && (
            <>
              {/* What has to be read stands above the bridge: the eye rests on the bridge, and
                  a text under it is skipped. */}
              <ol className="rec-wait-steps">
                <li>{t(language, "cardsLoadingFilter")}</li>
                <li>{t(language, "cardsLoadingChoose")}</li>
                <li>{t(language, "cardsLoadingWhy")}</li>
              </ol>
              <BridgeBuilding />
              <p className="rec-wait-time muted small">{t(language, "cardsLoadingTime")}</p>
            </>
          )}
          {batch && !empty && !listed && (
            <>
              <p>{t(language, "cardsIntro")}</p>
              <p className="muted">{t(language, batch.candidates === batch.total ? "cardsCountAll" : "cardsCount", numbers)}</p>
            </>
          )}
          {listed && <p>{t(language, "listIntro", numbers)}</p>}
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
        {unsaved && (
          <div className="notice notice-error" role="alert">
            <p>{t(language, "cardsReactError", { name: unsaved })}</p>
          </div>
        )}
      </section>

      {batch && !empty && !listed && (
        <Deck
          language={language}
          cards={batch.cards}
          index={Math.min(index, batch.cards.length - 1)}
          said={said}
          onAnswer={answerInDeck}
          onBack={() => setIndex(Math.max(index - 1, 0))}
          onList={() => show("list")}
        />
      )}
      {batch && listed && (
        <Shortlist
          language={language}
          cards={batch.cards}
          onAnswer={(card, reaction) => {
            answer(card, reaction);
            // The button that was pressed is gone, so the focus goes back to the heading.
            heading.current?.focus({ preventScroll: true });
          }}
          onDeck={() => show("deck")}
        />
      )}

      {batch && <FilterSummary language={language} batch={batch} startOpen={empty} />}
      {batch && !empty && <p className="rec-note muted small">{t(language, "cardsNote")}</p>}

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

// How long a card takes to leave the screen after an answer, in milliseconds. The same time is
// in styles.css (.deck-card).
const LEAVE_TIME = 220;

// One card at a time, with a thumb down and a thumb up. The card can also be dragged sideways
// (with a finger or the mouse), and the arrow keys do the same as the thumbs.
function Deck({
  language,
  cards,
  index,
  said,
  onAnswer,
  onBack,
  onList,
}: {
  language: Language;
  cards: Card[];
  index: number;
  said: string;
  onAnswer: (card: Card, reaction: Reaction) => void;
  onBack: () => void;
  onList: () => void;
}) {
  const card = cards[index];
  // How the card in view is moving: how far it is dragged sideways (in pixels), or to which
  // side it is leaving. It is kept with the card's id, so a new card always starts in the middle.
  const [moving, setMoving] = useState<{ id: string; drag: number; dragging: boolean; leaving: Reaction | null } | null>(null);
  const move = moving?.id === card.id ? moving : null;
  const drag = move?.drag ?? 0;
  const dragging = move?.dragging ?? false;
  const leaving = move?.leaving ?? null;
  const start = useRef<{ pointer: number; x: number; y: number; width: number; swiping: boolean } | null>(null);
  const answered = useRef<string | null>(null); // the card that just got its answer, so it gets only one
  const top = useRef<HTMLDivElement>(null);
  const name = card.programme.name;

  // A new card starts at its top when the last one was scrolled down.
  useEffect(() => {
    start.current = null;
    answered.current = null;
    const element = top.current;
    if (element && element.getBoundingClientRect().top < 0) element.scrollIntoView({ block: "start" });
  }, [card.id]);

  // The card leaves to the side of the answer first, then the next one comes.
  const choose = (reaction: Reaction) => {
    if (answered.current === card.id) return;
    answered.current = card.id;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return onAnswer(card, reaction);
    setMoving({ id: card.id, drag: 0, dragging: false, leaving: reaction });
    window.setTimeout(() => {
      // The card is back in the middle should it be shown again, for example when saving failed.
      setMoving(null);
      onAnswer(card, reaction);
    }, LEAVE_TIME);
  };

  // The arrow keys answer too, unless the student is typing or is in the menu.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable], [role='radiogroup'], [role='dialog'], nav")) return;
      event.preventDefault();
      choose(event.key === "ArrowRight" ? "like" : "dislike");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (leaving || (event.pointerType === "mouse" && event.button !== 0)) return;
    // Links and buttons on the card keep working as links and buttons.
    if (event.target instanceof Element && event.target.closest("a, button, summary")) return;
    start.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, width: event.currentTarget.offsetWidth, swiping: false };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    if (!from || from.pointer !== event.pointerId) return;
    const sideways = event.clientX - from.x;
    const down = event.clientY - from.y;
    if (!from.swiping) {
      // Mostly up or down is scrolling, not swiping.
      if (Math.abs(down) > 12 && Math.abs(down) >= Math.abs(sideways)) {
        start.current = null;
        return;
      }
      if (Math.abs(sideways) < 12 || Math.abs(sideways) < Math.abs(down) * 1.5) return;
      from.swiping = true;
      // Keeps the drag going when the finger or mouse leaves the card. Without it the drag
      // still works while the pointer is over the card.
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // No capture for this pointer.
      }
    }
    setMoving({ id: card.id, drag: sideways, dragging: true, leaving: null });
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    start.current = null;
    if (!from?.swiping) return;
    const reaction = swipeReaction(event.clientX - from.x, from.width);
    // A short drag is nothing: the card goes back to the middle.
    setMoving(null);
    if (reaction) choose(reaction);
  };

  const onPointerCancel = () => {
    start.current = null;
    setMoving(null);
  };

  // From -1 (a dislike) to 1 (a like): how far the answer is on its way. The word on the card
  // shows with it.
  const pull = leaving ? (leaving === "like" ? 1 : -1) : Math.max(-1, Math.min(1, drag / swipeThreshold(start.current?.width ?? 320)));

  return (
    <div className="deck">
      <div className="deck-progress" ref={top}>
        <p className="deck-count">{t(language, "deckProgress", { current: String(index + 1), count: String(cards.length) })}</p>
        <ol className="deck-steps" aria-hidden="true">
          {cards.map((item, number) => (
            <li key={item.id} className={number === index ? "current" : (item.reaction ?? undefined)} />
          ))}
        </ol>
      </div>
      <p className="visually-hidden" role="status">
        {said}
      </p>

      <div className="deck-stage">
        <div
          key={card.id}
          className={`rec-card deck-card${dragging ? " dragging" : ""}${leaving ? ` leaving-${leaving}` : ""}`}
          style={!leaving && drag !== 0 ? { transform: `translateX(${drag}px) rotate(${drag / 40}deg)` } : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
        >
          <span className="deck-stamp deck-stamp-like" aria-hidden="true" style={{ opacity: Math.max(pull, 0) }}>
            {t(language, "deckLike")}
          </span>
          <span className="deck-stamp deck-stamp-dislike" aria-hidden="true" style={{ opacity: Math.max(-pull, 0) }}>
            {t(language, "deckDislike")}
          </span>
          <CardBody language={language} card={card} />
        </div>
        <button
          type="button"
          className="thumb thumb-down"
          aria-pressed={card.reaction === "dislike"}
          aria-label={t(language, "deckDislikeLabel", { name })}
          onClick={() => choose("dislike")}
        >
          <span className="thumb-circle">
            <Icon name="thumbDown" />
          </span>
          <span>{t(language, "deckDislike")}</span>
        </button>
        <button
          type="button"
          className="thumb thumb-up"
          aria-pressed={card.reaction === "like"}
          aria-label={t(language, "deckLikeLabel", { name })}
          onClick={() => choose("like")}
        >
          <span className="thumb-circle">
            <Icon name="thumbUp" />
          </span>
          <span>{t(language, "deckLike")}</span>
        </button>
      </div>

      <p className="deck-hint muted small">{t(language, "deckHint")}</p>
      <div className="deck-links">
        {index > 0 && (
          <button type="button" className="link" onClick={onBack}>
            <Icon name="arrowLeft" />
            {t(language, "deckBack")}
          </button>
        )}
        {cards.some((item) => item.reaction !== null) && (
          <button type="button" className="link deck-to-list" onClick={onList}>
            {t(language, "deckToList")}
          </button>
        )}
      </div>
    </div>
  );
}

// After the last card: the programmes the student liked, in full, and under them the ones that
// were put aside. Every choice can be undone here.
function Shortlist({
  language,
  cards,
  onAnswer,
  onDeck,
}: {
  language: Language;
  cards: Card[];
  onAnswer: (card: Card, reaction: Reaction) => void;
  onDeck: () => void;
}) {
  const liked = cards.filter((card) => card.reaction === "like");
  const passed = cards.filter((card) => card.reaction === "dislike");
  const open = cards.length - liked.length - passed.length;

  return (
    <>
      {open > 0 && (
        <div className="notice rec-open">
          <p>{t(language, "listOpen", { count: String(open) })}</p>
          <button type="button" className="secondary" onClick={onDeck}>
            {t(language, "listContinue")}
          </button>
        </div>
      )}
      {liked.length === 0 && <p className="empty-box rec-none">{t(language, "listEmpty")}</p>}
      {liked.length > 0 && (
        <ol className="rec-list">
          {liked.map((card) => (
            <li key={card.id} className="rec-card">
              <CardBody language={language} card={card} />
              <div className="rec-card-actions">
                <button
                  type="button"
                  className="link"
                  aria-label={`${t(language, "listUndoLike")}: ${card.programme.name}`}
                  onClick={() => onAnswer(card, "dislike")}
                >
                  {t(language, "listUndoLike")}
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {passed.length > 0 && (
        <details className="rec-passed">
          <summary>{t(language, "listPassedTitle", { count: String(passed.length) })}</summary>
          <ul>
            {passed.map((card) => (
              <li key={card.id}>
                <p>
                  <span className="rec-passed-name">{card.programme.name}</span>
                  <span className="muted small">{label(language, TYPE_TEXTS, card.programme.type)}</span>
                </p>
                <button
                  type="button"
                  className="secondary small-button"
                  aria-label={`${t(language, "listUndoDislike")}: ${card.programme.name}`}
                  onClick={() => onAnswer(card, "like")}
                >
                  {t(language, "listUndoDislike")}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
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
function CardBody({ language, card }: { language: Language; card: Card }) {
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
    <article aria-labelledby={`rec-${card.id}`}>
      <p className="rec-tags">
        <span className="tag tag-type">{label(language, TYPE_TEXTS, programme.type)}</span>
        <span className="tag tag-field">{programme.main_field}</span>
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
  );
}

function sameText(a: string | null, b: string): boolean {
  return (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
}
