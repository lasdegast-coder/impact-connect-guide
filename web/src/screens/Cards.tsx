import { type PointerEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { type Alumnus, alumniIn, FIELD_TEXTS, fieldsWithAlumni, withRequest } from "../alumni";
import {
  aboutText,
  allCards,
  type Batch,
  type Card,
  cardsErrorKey,
  COSTS_TEXTS,
  deadlineText,
  type Exclusion,
  hasFilters,
  hoursText,
  inLanguage,
  LANGUAGE_TEXTS,
  LEVEL_TEXTS,
  LONG_TEXT,
  MAX_REASON_LENGTH,
  moreAbout,
  type MoreOffer,
  moreOffer,
  nextOpen,
  PLACE_TEXTS,
  type Reaction,
  REASON_CHOICES,
  safeLink,
  SAVED_BY_MINIMUM,
  shortened,
  studyFilterText,
  swipeReaction,
  swipeThreshold,
  TYPE_TEXTS,
  withoutReason,
  withReaction,
  withReason,
  WHO_CAN_JOIN_TEXTS,
} from "../cards";
import { BridgeBuilding } from "../components/BridgeBuilding";
import { useFocusOnMount } from "../components/focus";
import { Icon } from "../components/Icon";
import { ProgrammeLogo } from "../components/ProgrammeLogo";
import { canRetry } from "../guide";
import { type AboutMe, AlumniDialog } from "./Alumni";
import { VALUE_TEXTS } from "./AnalysisScreen";
import { type Language, t, type TextKey } from "../i18n";
import type { Guide } from "../useGuide";

type State = { status: "loading" } | { status: "ready"; batch: Batch } | { status: "error"; code: string };

// Asking for more programmes: not asked, waiting for the guide, or failed with a reason.
type More = { status: "idle" } | { status: "loading" } | { status: "error"; code: string };

// The deck shows the cards one at a time. The list shows what the student saved and put aside.
type View = "deck" | "list";

// Steps 6 and 7: the programmes that fit the student's analysis. The student sees them one at
// a time and gives each a like or a dislike, with the thumbs, by swiping the card or with the
// arrow keys. A like puts the programme on the shortlist, which shows after the last card.
// Under it the student chooses: "Show more" has the guide choose new programmes with the likes
// and dislikes, and what was shown before does not come back. "I'm satisfied" goes on to the
// tracker, where every programme with a like stands. Every card says why it fits, with the
// student's own words underneath, and what was filtered on stays visible. Which programmes are
// shown and what the why-lines may say is decided by the recommend function.
//
// Step 8: a programme on the shortlist shows its fields that have alumni. Choosing one opens
// the alumni who work in that field (Alumni.tsx), and the student can ask one for a conversation.
export function Cards({
  language,
  guide,
  onTalk,
  onTracker,
  answers,
  onShown,
}: {
  language: Language;
  guide: Guide;
  onTalk: () => void;
  onTracker: () => void;
  // Answers are sent one after the other, so a change of mind never arrives before the first
  // answer. The step bar waits for them too, before it opens the tracker.
  answers: RefObject<Promise<void>>;
  onShown: (shown: boolean) => void; // whether there are cards on the screen
}) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [more, setMore] = useState<More>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<View>("deck");
  const [index, setIndex] = useState(0); // the card the deck shows
  const [unsaved, setUnsaved] = useState<string | null>(null); // the programme whose answer could not be saved
  const [said, setSaid] = useState(""); // what a screen reader hears after an answer
  // Why a disliked card was not for the student. `reasonOpen` is the card whose reason is being
  // written or changed, `reasonError` why the last try to save one failed, and `beforeMore` the
  // cards asked about before the next search (null when that question isn't on the screen).
  const [reasonOpen, setReasonOpen] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<{ id: string; code: string } | null>(null);
  const [beforeMore, setBeforeMore] = useState<string[] | null>(null);
  // The alumni who work in a field of these cards. Empty until they are read, and when reading
  // fails: the cards then simply show no alumni.
  const [alumni, setAlumni] = useState<Alumnus[]>([]);
  const [lookingAt, setLookingAt] = useState<{ card: Card; field: string } | null>(null); // the open alumni window
  const [me, setMe] = useState<AboutMe>({ name: "", study: "" });
  const heading = useFocusOnMount<HTMLHeadingElement>();

  // Shows the cards as the server holds them: the deck at the first card without an answer, or
  // the shortlist when every card has one.
  const showBatch = (batch: Batch) => {
    const open = nextOpen(batch.cards);
    setIndex(Math.max(open, 0));
    setView(open === -1 ? "list" : "deck");
    setState({ status: "ready", batch });
  };

  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    void guide.recommend().then((result) => {
      if (!current) return;
      if (!result.ok) return setState({ status: "error", code: result.code });
      // A student who comes back goes on where they stopped.
      showBatch(result.batch);
    });
    return () => {
      current = false;
    };
    // Once when the screen opens, and again after "Try again". `guide` is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const batch = state.status === "ready" ? state.batch : null;
  const batchId = batch?.id;

  // The alumni are read again with every new batch of cards: new programmes can bring new fields.
  useEffect(() => {
    if (!batchId) return;
    let current = true;
    void guide.alumni().then((result) => {
      if (current && result.ok) setAlumni(result.alumni);
    });
    return () => {
      current = false;
    };
    // `guide` is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId]);

  const searching = state.status === "loading" || more.status === "loading";
  const all = batch ? allCards(batch) : [];
  const empty = batch !== null && all.length === 0;
  const shown = batch !== null && !empty && !searching; // the cards are on the screen
  useEffect(() => {
    onShown(shown);
    return () => onShown(false);
  }, [shown, onShown]);
  const inDeck = shown && view === "deck" && batch.cards.length > 0;
  const listed = shown && !inDeck;
  const liked = all.filter((card) => card.reaction === "like").length;
  const seen = batch?.filters.seen ?? 0;
  const numbers: Record<string, string> = batch
    ? {
      total: String(batch.total),
      candidates: String(batch.candidates),
      count: String(batch.cards.length),
      liked: String(liked),
      shown: String(all.length),
      fresh: String(batch.candidates - seen),
      left: String(batch.left),
    }
    : {};
  const title: TextKey = more.status === "loading"
    ? "cardsLoadingMoreTitle"
    : state.status === "loading"
    ? "cardsLoadingTitle"
    : empty
    ? "cardsEmptyTitle"
    : listed
    ? "listTitle"
    : "cardsTitle";
  // What the shortlist offers under the last card. When the recommend function said nothing is
  // left, that stands, whatever the numbers on this screen say.
  const offer: MoreOffer = more.status === "error" && more.code === "nothing_left" ? "none" : batch ? moreOffer(batch) : "answer_first";

  const change = (cardId: string, reaction: Reaction | null) =>
    setState((now) => (now.status === "ready" ? { ...now, batch: withReaction(now.batch, cardId, reaction) } : now));

  // The answer shows at once and is saved behind the scenes. When saving fails the student is
  // told and the cards go back to what the server holds. `deckIndex` is given when the answer
  // came from the deck: the deck then goes back to that card.
  const answer = (card: Card, reaction: Reaction | null, deckIndex?: number) => {
    setUnsaved(null);
    change(card.id, reaction);
    answers.current = answers.current.then(async () => {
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

  // Why a disliked card was not for the student, or null to take the reason away. It shows at
  // once and is saved behind the scenes, after the dislike itself. When saving fails the reason
  // goes back to what it was and the box opens again with what went wrong. The focus goes to the
  // button that changes the reason, which stands where the box stood.
  const giveReason = (card: Card, reason: string | null) => {
    const before = card.dislike_reason ?? null;
    setReasonOpen(null);
    setReasonError(null);
    setSaid(t(language, reason === null ? "reasonRemoved" : "reasonSaved"));
    setState((now) => (now.status === "ready" ? { ...now, batch: withReason(now.batch, card.id, reason) } : now));
    // The button can be in the question before the next search and in the "Not for me" list. While
    // the question is on the screen, its button gets the focus.
    window.setTimeout(() => {
      const button =
        document.querySelector<HTMLElement>(`.rec-before-more [data-reason-edit="${card.id}"]`) ??
        document.querySelector<HTMLElement>(`.rec-passed [data-reason-edit="${card.id}"]`);
      button?.focus();
    });
    answers.current = answers.current.then(async () => {
      const result = await guide.reason(card.id, reason).catch(() => ({ ok: false as const, code: "connection" }));
      if (result.ok) return;
      setState((now) => (now.status === "ready" ? { ...now, batch: withReason(now.batch, card.id, before) } : now));
      setReasonError({ id: card.id, code: result.code });
      setReasonOpen(card.id);
    });
  };

  // "Show more" first asks why the programmes the student put aside in this batch didn't fit,
  // when they haven't said so yet. That is the moment a reason counts: the next search uses it.
  // It is asked once. "Search further" then goes on, with the reasons given or without them.
  const startMore = () => {
    const unexplained = withoutReason(batch?.cards ?? []);
    if (beforeMore === null && unexplained.length > 0) return setBeforeMore(unexplained.map((card) => card.id));
    askMore();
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

  // Reading starts at the top again.
  const toTop = () => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  };

  // From the deck to the shortlist and back.
  const show = (next: View) => {
    if (next === "deck" && batch) setIndex(Math.max(nextOpen(batch.cards), 0));
    setView(next);
    toTop();
  };

  // "Show more": the guide chooses new programmes with the likes and dislikes. It is sent after
  // the answers that are still on their way, so every one of them counts.
  const askMore = () => {
    if (more.status === "loading") return;
    setMore({ status: "loading" });
    setUnsaved(null);
    setBeforeMore(null);
    setReasonOpen(null);
    setSaid(""); // what was said about the last card is over
    toTop();
    void answers.current
      .then(() => guide.more())
      .catch(() => ({ ok: false as const, code: "failed" }))
      .then(async (result) => {
        if (result.ok) {
          showBatch(result.batch);
          setMore({ status: "idle" });
          return toTop();
        }
        // This screen was behind on what the server holds: a card without an answer, or cards
        // that were asked for somewhere else. Show what is there now.
        if (result.code === "not_answered" || result.code === "nothing_left") {
          const saved = await guide.recommend().catch(() => ({ ok: false as const }));
          if (saved.ok) showBatch(saved.batch);
        }
        setMore(result.code === "not_answered" ? { status: "idle" } : { status: "error", code: result.code });
        toTop();
      });
  };

  // "I'm satisfied": on to the tracker, after the answers that are still on their way, so every
  // like is there when the tracker opens.
  const toTracker = () => void answers.current.then(onTracker);

  const analysisButton = (
    <button type="button" className={empty ? "primary" : "secondary"} disabled={guide.state.busy} onClick={() => void guide.open("analysis")}>
      {t(language, "choiceViewAnalysis")}
    </button>
  );

  return (
    <>
      {/* While the search runs, what it does stands in a box, so it reads easily. */}
      <section className={searching ? "rec-head waiting" : "rec-head"} aria-busy={searching}>
        <h2 ref={heading} tabIndex={-1}>
          {t(language, title)}
        </h2>
        {/* Read out by a screen reader when the search is done, and when the shortlist changes. */}
        <div role="status">
          {searching && (
            <>
              {/* What has to be read stands above the bridge: the eye rests on the bridge, and
                  a text under it is skipped. */}
              <ol className="rec-wait-steps">
                <li>{t(language, more.status === "loading" ? "cardsLoadingMoreSeen" : "cardsLoadingFilter")}</li>
                <li>{t(language, more.status === "loading" ? "cardsLoadingMoreChoose" : "cardsLoadingChoose")}</li>
                <li>{t(language, "cardsLoadingWhy")}</li>
              </ol>
              <BridgeBuilding />
              <p className="rec-wait-time muted small">{t(language, "cardsLoadingTime")}</p>
            </>
          )}
          {inDeck && (
            <>
              <p>{t(language, "cardsIntro")}</p>
              <p className="muted">
                {t(language, seen > 0 ? "cardsCountMore" : batch.candidates === batch.total ? "cardsCountAll" : "cardsCount", numbers)}
              </p>
              {/* Said only when a card in this batch has alumni in its field. */}
              {batch.cards.some((card) => alumniIn(alumni, card.programme.main_field).length > 0) && (
                <p className="muted small">{t(language, "cardsFieldHint")}</p>
              )}
            </>
          )}
          {listed && <p>{t(language, "listIntro", numbers)}</p>}
          {empty && !searching && <p>{t(language, "cardsEmptyText", numbers)}</p>}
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
        {unsaved && !searching && (
          <div className="notice notice-error" role="alert">
            <p>{t(language, "cardsReactError", { name: unsaved })}</p>
          </div>
        )}
      </section>

      {inDeck && (
        <Deck
          language={language}
          cards={batch.cards}
          index={Math.min(index, batch.cards.length - 1)}
          said={said}
          alumni={alumni}
          onAlumni={(card, field) => setLookingAt({ card, field })}
          hasList={all.some((card) => card.reaction !== null)}
          onAnswer={answerInDeck}
          onBack={() => setIndex(Math.max(index - 1, 0))}
          onList={() => show("list")}
        />
      )}
      {listed && (
        <Shortlist
          language={language}
          cards={all}
          alumni={alumni}
          onAlumni={(card, field) => setLookingAt({ card, field })}
          onAnswer={(card, reaction) => {
            answer(card, reaction);
            // The button that was pressed is gone, so the focus goes back to the heading.
            heading.current?.focus({ preventScroll: true });
          }}
          onDeck={() => show("deck")}
          reasonOpen={beforeMore === null ? reasonOpen : null}
          reasonError={reasonError}
          onReasonOpen={setReasonOpen}
          onReason={giveReason}
        />
      )}
      {listed && batch && beforeMore !== null && !searching && (
        <ReasonsBeforeMore
          language={language}
          cards={batch.cards.filter((card) => beforeMore.includes(card.id) && card.reaction === "dislike")}
          open={reasonOpen}
          error={reasonError}
          onOpen={setReasonOpen}
          onReason={giveReason}
          onGo={askMore}
        />
      )}
      {listed && offer !== "answer_first" && beforeMore === null && (
        <MoreOrDone
          language={language}
          offer={offer}
          hasLikes={liked > 0}
          left={numbers.left}
          error={more.status === "error" && more.code !== "nothing_left" ? more.code : null}
          onMore={startMore}
          onSatisfied={toTracker}
        />
      )}

      {batch && !searching && <FilterSummary language={language} batch={batch} startOpen={empty} />}

      <AlumniDialog
        open={lookingAt !== null}
        onClose={() => setLookingAt(null)}
        language={language}
        fieldName={lookingAt ? label(language, FIELD_TEXTS, lookingAt.field) : ""}
        alumni={lookingAt ? alumniIn(alumni, lookingAt.field) : []}
        email={guide.state.student?.email ?? ""}
        me={me}
        onMe={setMe}
        onRequest={async (alumnus, question) => {
          if (!lookingAt) return { ok: false, code: "failed" };
          const result = await guide.requestAlumnus({
            cardId: lookingAt.card.id,
            alumnusId: alumnus.id,
            field: lookingAt.field,
            name: me.name,
            study: me.study,
            question,
          });
          if (result.ok) setAlumni((now) => withRequest(now, alumnus.id, result.delivered ? "sent" : "not_sent"));
          return result;
        }}
      />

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
export const LEAVE_TIME = 220;

// One card at a time, with a thumb down and a thumb up. The card can also be dragged sideways
// (with a finger or the mouse), and the arrow keys do the same as the thumbs.
function Deck({
  language,
  cards,
  index,
  said,
  alumni,
  onAlumni,
  hasList,
  onAnswer,
  onBack,
  onList,
}: {
  language: Language;
  cards: Card[];
  index: number;
  said: string;
  alumni: Alumnus[];
  onAlumni: (card: Card, field: string) => void; // open the alumni of the field on a card
  hasList: boolean; // true when a card has an answer, also a card of an earlier batch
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
      if (target?.closest("input, textarea, select, [contenteditable], [role='radiogroup'], [role='dialog'], dialog, nav")) return;
      // A window over the cards (book an adviser, the alumni) keeps the keys to itself.
      if (document.querySelector("dialog[open]")) return;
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
          {/* In the deck every field with alumni opens them from the label row. On the shortlist
              the other fields stand in their own block under the card. */}
          <CardBody
            language={language}
            card={card}
            fieldAlumni={alumniIn(alumni, card.programme.main_field).length}
            otherFields={fieldsWithAlumni(card.programme, alumni).filter((entry) => entry.field !== card.programme.main_field)}
            onField={(field) => onAlumni(card, field)}
          />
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
        {hasList && (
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
  alumni,
  onAlumni,
  onAnswer,
  onDeck,
  reasonOpen,
  reasonError,
  onReasonOpen,
  onReason,
}: {
  language: Language;
  cards: Card[];
  alumni: Alumnus[];
  onAlumni: (card: Card, field: string) => void; // open the alumni of one field of a card
  onAnswer: (card: Card, reaction: Reaction) => void;
  onDeck: () => void;
  reasonOpen: string | null; // the put-aside card whose reason is being written
  reasonError: { id: string; code: string } | null;
  onReasonOpen: (cardId: string | null) => void;
  onReason: (card: Card, reason: string | null) => void;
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
              <CardBody
                language={language}
                card={card}
                fieldAlumni={alumniIn(alumni, card.programme.main_field).length}
                onField={(field) => onAlumni(card, field)}
                actions={
                  <button
                    type="button"
                    className="link"
                    aria-label={`${t(language, "listUndoLike")}: ${card.programme.name}`}
                    onClick={() => onAnswer(card, "dislike")}
                  >
                    {t(language, "listUndoLike")}
                  </button>
                }
              >
                <AlumniFields language={language} card={card} alumni={alumni} onOpen={(field) => onAlumni(card, field)} />
              </CardBody>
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
                  {card.dislike_reason && (
                    <span className="muted small">{t(language, "listPassedReason", { reason: card.dislike_reason })}</span>
                  )}
                </p>
                <div className="rec-passed-actions">
                  {/* Why it didn't fit can be said or changed at any time. The next search uses it. */}
                  <button
                    type="button"
                    data-reason-edit={card.id}
                    className="link"
                    aria-expanded={reasonOpen === card.id}
                    aria-label={`${t(language, card.dislike_reason ? "reasonChange" : "reasonAdd")}: ${card.programme.name}`}
                    onClick={() => onReasonOpen(reasonOpen === card.id ? null : card.id)}
                  >
                    {t(language, card.dislike_reason ? "reasonChange" : "reasonAdd")}
                  </button>
                  <button
                    type="button"
                    className="secondary small-button"
                    aria-label={`${t(language, "listUndoDislike")}: ${card.programme.name}`}
                    onClick={() => onAnswer(card, "like")}
                  >
                    {t(language, "listUndoDislike")}
                  </button>
                </div>
                {reasonOpen === card.id && (
                  <ReasonBox
                    language={language}
                    card={card}
                    error={reasonError?.id === card.id ? reasonError.code : null}
                    onSave={(reason) => onReason(card, reason)}
                    onCancel={() => onReasonOpen(null)}
                    onRemove={card.dislike_reason ? () => onReason(card, null) : undefined}
                  />
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

// Why a programme the student put aside didn't fit, in a few words. A quick answer is saved at
// once, own words with the button. The next batch of cards takes the reason into account. It is
// never shown to anyone else. A reason that is there can be changed or taken away.
function ReasonBox({
  language,
  card,
  error,
  help = true,
  onSave,
  onCancel,
  onRemove,
}: {
  language: Language;
  card: Card;
  error: string | null; // why the last try to save failed
  help?: boolean; // the line on what a reason is for, left out where the screen already says it
  onSave: (reason: string) => void;
  onCancel?: () => void;
  onRemove?: () => void;
}) {
  const [text, setText] = useState(card.dislike_reason ?? "");
  const own = text.replace(/\s+/g, " ").trim();
  const titleId = `reason-title-${card.id}`;
  const fieldId = `reason-text-${card.id}`;

  return (
    <section className="notice rec-reason" aria-labelledby={titleId}>
      <h3 id={titleId}>{t(language, "reasonTitle", { name: card.programme.name })}</h3>
      {help && <p className="muted small">{t(language, "reasonHelp")}</p>}
      {error && (
        <p className="error" role="alert">
          {t(language, error === "contact_details" ? cardsErrorKey(error) : "reasonError")}
        </p>
      )}
      <div className="rec-reason-choices">
        {REASON_CHOICES.map((key) => (
          <button key={key} type="button" className="secondary small-button" onClick={() => onSave(t(language, key))}>
            {t(language, key)}
          </button>
        ))}
      </div>
      <form
        className="rec-reason-own"
        onSubmit={(event) => {
          event.preventDefault();
          if (own) onSave(own);
        }}
      >
        <label htmlFor={fieldId}>{t(language, "reasonOwn")}</label>
        <div>
          <input id={fieldId} type="text" value={text} maxLength={MAX_REASON_LENGTH} onChange={(event) => setText(event.target.value)} />
          <button type="submit" className="secondary" disabled={!own}>
            {t(language, "reasonSave")}
          </button>
        </div>
      </form>
      {(onCancel || onRemove) && (
        <div className="rec-reason-more">
          {onCancel && (
            <button type="button" className="link" onClick={onCancel}>
              {t(language, "cancel")}
            </button>
          )}
          {onRemove && (
            <button type="button" className="link" onClick={onRemove}>
              {t(language, "reasonRemove")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

// Before the next search: why the programmes the student put aside in this batch didn't fit.
// Shown once, when "Show more" is pressed and a reason is missing. Every reason is saved on its
// own. "Search further" goes on with what was given: what is left empty simply doesn't count.
function ReasonsBeforeMore({
  language,
  cards,
  open,
  error,
  onOpen,
  onReason,
  onGo,
}: {
  language: Language;
  cards: Card[];
  open: string | null; // the card whose saved reason is being changed
  error: { id: string; code: string } | null;
  onOpen: (cardId: string | null) => void;
  onReason: (card: Card, reason: string | null) => void;
  onGo: () => void;
}) {
  // The question comes in place of the button that was pressed, so the focus goes to its title.
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);

  return (
    <section className="card rec-before-more" aria-labelledby="before-more-title">
      <h3 id="before-more-title" ref={title} tabIndex={-1}>
        {t(language, "beforeMoreTitle")}
      </h3>
      <p>{t(language, "beforeMoreText")}</p>
      <ul className="rec-before-more-list">
        {cards.map((card) => (
          <li key={card.id}>
            {card.dislike_reason && open !== card.id ? (
              <p className="rec-reason-done">
                <span>
                  <span className="rec-passed-name">{card.programme.name}</span>{" "}
                  <span className="muted">{t(language, "listPassedReason", { reason: card.dislike_reason })}</span>
                </span>
                <button
                  type="button"
                  data-reason-edit={card.id}
                  className="link"
                  aria-label={`${t(language, "reasonChange")}: ${card.programme.name}`}
                  onClick={() => onOpen(card.id)}
                >
                  {t(language, "reasonChange")}
                </button>
              </p>
            ) : (
              <ReasonBox
                language={language}
                card={card}
                help={false}
                error={error?.id === card.id ? error.code : null}
                onSave={(reason) => onReason(card, reason)}
                onCancel={card.dislike_reason ? () => onOpen(null) : undefined}
              />
            )}
          </li>
        ))}
      </ul>
      <div className="actions">
        <button type="button" className="primary" onClick={onGo}>
          {t(language, "beforeMoreGo")}
        </button>
      </div>
    </section>
  );
}

// Under the shortlist, once every card has an answer: more programmes, or done. What it says
// depends on what the recommend function can still give: programmes the student hasn't seen
// ("more"), a new search after the analysis changed ("again"), or nothing ("none"). Nothing is
// offered that can't be given, and "nothing left" is said as it is. "I'm satisfied" goes on to
// the tracker.
function MoreOrDone({
  language,
  offer,
  hasLikes,
  left,
  error,
  onMore,
  onSatisfied,
}: {
  language: Language;
  offer: Exclude<MoreOffer, "answer_first">;
  hasLikes: boolean; // "I'm satisfied" needs a tracker with something on it
  left: string;
  error: string | null; // why asking for more failed, as a code of the recommend function
  onMore: () => void;
  onSatisfied: () => void;
}) {
  const texts: Record<typeof offer, { title: TextKey; text: TextKey; button?: TextKey }> = {
    more: { title: "moreTitle", text: "moreText", button: "moreButton" },
    again: { title: "moreAgainTitle", text: "moreAgainText", button: "moreAgainButton" },
    none: { title: "moreNoneTitle", text: "moreNoneText" },
  };
  const { title, text, button } = texts[offer];

  return (
    <section className="rec-more" aria-labelledby="rec-more-title">
      <h3 id="rec-more-title">{t(language, title)}</h3>
      <p>{t(language, text, { left })}</p>
      {error && (
        <div className="notice notice-error" role="alert">
          <p>{t(language, cardsErrorKey(error))}</p>
        </div>
      )}
      {(button || hasLikes) && (
        <div className="actions">
          {button && (
            <button type="button" className="primary" onClick={onMore}>
              {t(language, button)}
            </button>
          )}
          {hasLikes && (
            <button type="button" className="secondary" onClick={onSatisfied}>
              {t(language, "moreSatisfied")}
            </button>
          )}
        </div>
      )}
      {hasLikes && <p className="muted small">{t(language, "moreSatisfiedNote")}</p>}
    </section>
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
  const study = studyFilterText(filters);
  if (study) rows.push({ name: "filterStudy", value: t(language, study), removed: filters.removed.study ?? 0 });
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
      {filters.seen !== undefined && filters.seen > 0 && (
        <p className="muted small">{t(language, "cardsSeenNote", { seen: String(filters.seen) })}</p>
      )}
    </details>
  );
}

function exclusionText(language: Language, exclusion: Exclusion): string {
  if (exclusion.kind === "type") return label(language, TYPE_TEXTS, exclusion.value);
  if (exclusion.kind === "costs") return label(language, COSTS_TEXTS, exclusion.value);
  const value = exclusion.kind === "field" ? label(language, FIELD_TEXTS, exclusion.value) : exclusion.value;
  return t(language, exclusion.kind === "field" ? "cardsExcludeField" : "cardsExcludeWay", { value });
}

// One programme: what it is, why it fits this student, and the practical facts. The facts come
// from the programmes database. Free text (the description, details, topics) is shown in the
// student's language when the sync translated it, marked as translated, with the original one
// click away. Otherwise it is shown in the language the team wrote it in.
// `actions` is what stands next to the link to the programme, at the foot of the card.
// The label with the programme's field opens the alumni who work in that field, when there are
// any (fieldAlumni says how many). Without alumni it is a plain label.
function CardBody({
  language,
  card,
  children,
  actions,
  fieldAlumni = 0,
  otherFields = [],
  onField,
}: {
  language: Language;
  card: Card;
  children?: ReactNode;
  actions?: ReactNode;
  fieldAlumni?: number; // how many alumni work in the main field
  otherFields?: { field: string; count: number }[]; // the programme's other fields that have alumni
  onField?: (field: string) => void; // opens the alumni of one field
}) {
  const [original, setOriginal] = useState(false);
  const { programme, translated, shown } = inLanguage(card.programme, language, original);
  const fieldName = label(language, FIELD_TEXTS, programme.main_field);
  const [expanded, setExpanded] = useState(false);
  const about = aboutText(programme);
  const long = about.length > LONG_TEXT;
  const link = safeLink(programme.url);
  const more = moreAbout(programme);
  const level = programme.experience_level ? LEVEL_TEXTS[programme.experience_level] : undefined;
  const day = new Intl.DateTimeFormat(language === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric" });

  const facts: { name: TextKey; value: string; detail?: string | null }[] = [];
  const place = label(language, PLACE_TEXTS, programme.location);
  // The detail is left out when it only repeats the place, in the website's words or the sheet's.
  const repeats = sameText(programme.location_details, place) || sameText(programme.location_details, programme.location);
  facts.push({ name: "cardsPlace", value: place, detail: repeats ? null : programme.location_details });
  const hours = hoursText(programme.hours_per_week);
  if (hours) facts.push({ name: "cardsHours", value: "text" in hours ? hours.text : t(language, hours.key, hours.hours ? { hours: hours.hours } : {}) });
  if (programme.duration) facts.push({ name: "cardsDuration", value: programme.duration });
  const who = programme.who_can_join ? WHO_CAN_JOIN_TEXTS[programme.who_can_join] : undefined;
  if (who) facts.push({ name: "cardsWhoCanJoin", value: t(language, who) });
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
        {onField && fieldAlumni > 0 ? (
          <button
            type="button"
            className="tag tag-field tag-button"
            aria-label={t(language, "alumniChipLabel", { field: fieldName, count: String(fieldAlumni) })}
            title={t(language, "cardsFieldAlumni")}
            onClick={() => onField(programme.main_field)}
          >
            {fieldName}
            <span className="tag-alumni" aria-hidden="true">
              <Icon name="user" />
              {fieldAlumni}
            </span>
          </button>
        ) : (
          <span className="tag tag-field">{fieldName}</span>
        )}
        {onField &&
          otherFields.map(({ field, count }) => {
            const name = label(language, FIELD_TEXTS, field);
            return (
              <button
                key={field}
                type="button"
                className="tag tag-other-field tag-button"
                aria-label={t(language, "alumniChipLabel", { field: name, count: String(count) })}
                title={t(language, "cardsFieldAlumni")}
                onClick={() => onField(field)}
              >
                {name}
                <span className="tag-alumni" aria-hidden="true">
                  <Icon name="user" />
                  {count}
                </span>
              </button>
            );
          })}
        {card.closed && <span className="tag tag-corrected">{t(language, "cardsNextYear")}</span>}
      </p>
      <div className="rec-title">
        <ProgrammeLogo path={programme.logo_path} name={programme.name} size="card" />
        <div>
          <h3 id={`rec-${card.id}`} className="rec-name">
            {link ? (
              <a href={link} target="_blank" rel="noreferrer">
                {programme.name}
              </a>
            ) : (
              programme.name
            )}
          </h3>
          {programme.host && <p className="rec-host">{programme.host}</p>}
          {programme.saved_by != null && programme.saved_by >= SAVED_BY_MINIMUM && (
            <p className="rec-saved-by">
              <Icon name="bookmark" />
              {t(language, "cardsSavedBy", { count: String(programme.saved_by) })}
            </p>
          )}
        </div>
      </div>
      {translated && (
        <p className="rec-translated">
          <Icon name="globe" />
          {t(language, shown ? "cardsTranslated" : "cardsOriginal")}{" "}
          <button type="button" className="link" aria-pressed={!shown} onClick={() => setOriginal(shown)}>
            {t(language, shown ? "cardsShowOriginal" : "cardsShowTranslation")}
          </button>
        </p>
      )}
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

      {/* Folded away: not every student wants to read it, and it is one click away. */}
      <details className="rec-why">
        <summary>{t(language, "cardsWhy")}</summary>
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
      </details>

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

      {(more.length > 0 || level) && (
        // More about the programme, folded away so the card stays short. The texts are the team's,
        // in the language they wrote them in.
        <details className="rec-more">
          <summary>{t(language, "cardsMoreAbout")}</summary>
          <dl>
            {level && (
              <div>
                <dt>{t(language, "cardsLevel")}</dt>
                <dd>{t(language, level)}</dd>
              </div>
            )}
            {more.map((part) => (
              <div key={part.name}>
                <dt>{t(language, part.name)}</dt>
                <dd>{part.text}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      {children}

      {(link || actions) && (
        <div className="rec-foot">
          {link && (
            <a className="rec-link" href={link} target="_blank" rel="noreferrer">
              {t(language, "cardsOpen")}
            </a>
          )}
          {actions}
        </div>
      )}
    </article>
  );
}

// Step 8 on a saved programme: its fields that have alumni, each with how many. A field
// without alumni is not shown, and a programme without any shows nothing at all.
function AlumniFields({
  language,
  card,
  alumni,
  onOpen,
}: {
  language: Language;
  card: Card;
  alumni: Alumnus[];
  onOpen: (field: string) => void;
}) {
  const fields = fieldsWithAlumni(card.programme, alumni);
  if (fields.length === 0) return null;
  return (
    <div className="rec-alumni">
      <h4>{t(language, "alumniChipsTitle")}</h4>
      <p className="muted small">{t(language, "alumniChipsText")}</p>
      <div className="rec-alumni-fields">
        {fields.map(({ field, count }) => {
          const name = label(language, FIELD_TEXTS, field);
          return (
            <button
              key={field}
              type="button"
              className="secondary small-button"
              aria-haspopup="dialog"
              aria-label={t(language, "alumniChipLabel", { field: name, count: String(count) })}
              onClick={() => onOpen(field)}
            >
              {name}
              <span className="rec-alumni-count" aria-hidden="true">
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function sameText(a: string | null, b: string): boolean {
  return (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
}
