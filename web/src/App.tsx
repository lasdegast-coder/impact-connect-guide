import { type RefObject, useEffect, useRef, useState } from "react";
import { type Backend, realBackend } from "./backend";
import { AccountMenu } from "./components/AccountMenu";
import { BridgeMark } from "./components/BridgeMark";
import { Icon } from "./components/Icon";
import { InfoNote } from "./components/InfoNote";
import { FILM_SCREEN } from "./components/RoutePanorama";
import { stepCount, stepHelp, stepName } from "./components/Steps";
import { applyTheme, pickTheme, type Theme } from "./components/theme";
import { Welcome, welcomeSeen } from "./components/Welcome";
import { screenForStep, shownStep } from "./guide";
import { fetchHealth, type Health } from "./health";
import { type Language, pickLanguage, t } from "./i18n";
import { AnalysisScreen } from "./screens/AnalysisScreen";
import { Chat } from "./screens/Chat";
import { Cards, LEAVE_TIME } from "./screens/Cards";
import { Choice, StillUnsure } from "./screens/Choice";
import { HowDialog } from "./screens/HowItWorks";
import { Login } from "./screens/Login";
import { Profile } from "./screens/Profile";
import { SettingsDialog } from "./screens/Settings";
import { Start } from "./screens/Start";
import { TalkDialog } from "./screens/Talk";
import { Tracker } from "./screens/Tracker";
import { getConfig, getSupabase } from "./supabase";
import { useTracker } from "./useTracker";
import { type Guide, useGuide } from "./useGuide";

const LANGUAGE_KEY = "impact-connect-guide.language";
const THEME_KEY = "impact-connect-guide.theme";
// From this width the menu stands next to the screen. Narrower, it slides over it.
const WIDE_SCREEN = "(min-width: 48rem)";

type Connection =
  | { state: "loading" }
  | { state: "connected"; health: Health }
  | { state: "error"; message: string };

type View = "guide" | "tracker" | "profile";

type Auth = { state: "loading" } | { state: "signed-out" } | { state: "signed-in"; userId: string; email: string };

// The demo page (demo.html) shows the same screens with a pretend student and a pretend guide.
export type Demo = { backend: Backend; userId: string; email: string };

export function App({ demo }: { demo?: Demo }) {
  const [language, setLanguage] = useState<Language>(() =>
    pickLanguage(readSaved(LANGUAGE_KEY), navigator.languages ?? [navigator.language]),
  );
  const [auth, setAuth] = useState<Auth>({ state: "loading" });
  const [connection, setConnection] = useState<Connection>({ state: "loading" });
  const userId = auth.state === "signed-in" ? auth.userId : null;
  const backend = demo?.backend ?? realBackend;
  const guide = useGuide(userId, backend);
  const { student, conversation, status } = guide.state;

  // The student can step from the analysis back into the conversation ("I want to add something").
  const [inChat, setInChat] = useState(false);
  // While set, the start screen is shown instead of this conversation ("Start over").
  const [startingOverFrom, setStartingOverFrom] = useState<string | null>(null);
  const [talkOpen, setTalkOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  // What the menu at the side shows: the guide (the steps of the conversation), the tracker or
  // the profile.
  const [view, setView] = useState<View>("guide");
  // The programmes on the tracker: what the student gave a like, and the stage each one is in.
  // They are read again each time the tracker or the profile opens (the profile makes a pdf of it).
  const tracked = useTracker(userId, backend, view !== "guide");
  // The likes and dislikes that are still being saved, and whether there are cards on the screen.
  const answers = useRef<Promise<void>>(Promise.resolve());
  const [cardsShown, setCardsShown] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => pickTheme(readSaved(THEME_KEY)));
  // The menu at the side. "auto" shows it on a wide screen and hides it on a phone, until the
  // student opens or closes it themself.
  const [menu, setMenu] = useState<"auto" | "open" | "closed">("auto");
  const wide = useScreen(WIDE_SCREEN);
  const filmScreen = useScreen(FILM_SCREEN);
  // The welcome is shown once each time the website is opened. The demo shows it at every load.
  const [welcome] = useState(() => Boolean(demo) || !welcomeSeen());

  // The page's language attribute follows the chosen language (screen readers use it).
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t(language, "appName");
    save(LANGUAGE_KEY, language);
  }, [language]);

  useEffect(() => {
    applyTheme(theme);
    save(THEME_KEY, theme);
  }, [theme]);

  // The team writes back in the language the student uses the website in.
  useEffect(() => {
    guide.setLanguage(language);
    // Only when the language changes or the student has just agreed. `guide` is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, student?.id, student?.consent_given_at]);

  // Follow the login state: the email link or code signs the student in, "Sign out" signs out.
  useEffect(() => {
    if (demo) {
      setAuth({ state: "signed-in", userId: demo.userId, email: demo.email });
      return;
    }
    let supabase;
    try {
      supabase = getSupabase();
    } catch (error) {
      setAuth({ state: "signed-out" });
      setConnection({ state: "error", message: error instanceof Error ? error.message : String(error) });
      return;
    }
    // A refreshed login token is not a new login: what is on screen stays.
    const follow = (user: { id: string; email?: string } | undefined) =>
      setAuth((current) => {
        if (!user) return { state: "signed-out" };
        if (current.state === "signed-in" && current.userId === user.id) return current;
        return { state: "signed-in", userId: user.id, email: user.email ?? "" };
      });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => follow(session?.user));
    supabase.auth.getSession().then(({ data: { session } }) => follow(session?.user));
    return () => data.subscription.unsubscribe();
  }, [demo]);

  // Shows which environment (test or live) this website talks to.
  useEffect(() => {
    if (demo) {
      setConnection({ state: "connected", health: { ok: true, environment: "demo" } });
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const health = await fetchHealth(getConfig().supabaseUrl);
        if (!cancelled) setConnection({ state: "connected", health });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!cancelled) setConnection({ state: "error", message });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [demo]);

  // Whenever the conversation moves to another step, show the screen of that step.
  useEffect(() => {
    setInChat(false);
  }, [conversation?.id, conversation?.step]);

  // On a phone the menu lies over the screen: moving to another step closes it.
  useEffect(() => {
    setMenu((current) => (current === "open" && !window.matchMedia(WIDE_SCREEN).matches ? "auto" : current));
  }, [conversation?.id, conversation?.step]);

  // Signed out: the next student on this computer starts at the guide, not at a profile.
  useEffect(() => {
    setView("guide");
  }, [userId]);

  // A new conversation has arrived: "Start over" is done.
  useEffect(() => {
    setStartingOverFrom(null);
  }, [conversation?.id]);

  const otherLanguage: Language = language === "nl" ? "en" : "nl";
  const signedIn = auth.state === "signed-in" && status === "ready";
  const starting = !conversation || conversation.id === startingOverFrom || !student?.consent_given_at;
  // On the step-9 screen the form is already on the page. The button then only scrolls to it.
  const onTalkScreen = !starting && !inChat && screenForStep(conversation.step) === "talk";
  // "Step 2 of 5" is shown on every screen of the conversation.
  const step = signedIn ? shownStep(starting, conversation?.step) : null;

  // Returns whether the student went through with it.
  function startOver(): boolean {
    if (!conversation || !window.confirm(t(language, "startOverConfirm"))) return false;
    guide.clearError();
    setStartingOverFrom(conversation.id);
    return true;
  }

  // The question "Where are you now?" fills the whole screen on a wide screen, like the opening
  // of a film (the styles are under "The film" in styles.css).
  const film = filmScreen && signedIn && view === "guide" && starting && Boolean(student?.consent_given_at);
  // The menu is a drawer that slides over the screen on a phone, and during the film.
  const drawer = !wide || film;
  const hasMenu = auth.state === "signed-in";
  const menuShown = hasMenu && (menu === "open" || (menu === "auto" && !drawer));
  // While the menu lies over the screen, Escape closes it.
  useEffect(() => {
    if (menu !== "open" || !drawer) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu("auto");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menu, drawer]);
  const shellClass = ["shell", hasMenu ? (menuShown ? "menu-shown" : "menu-hidden") : "no-menu", hasMenu && drawer && "drawer", film && "film"]
    .filter(Boolean)
    .join(" ");
  const connectionText =
    connection.state === "loading"
      ? t(language, "checkingConnection")
      : connection.state === "connected"
        ? t(language, "connectedTo", { environment: connection.health.environment })
        : t(language, "notConnected", { message: connection.message });
  const openTalk = () => (onTalkScreen && view === "guide" ? window.scrollTo({ top: 0, behavior: "smooth" }) : setTalkOpen(true));
  const signOut = () => (demo ? window.location.reload() : getSupabase().auth.signOut());
  // A choice in the menu shows that screen. A menu that lies over the screen then gets out of the way.
  const show = (next: View) => {
    setView(next);
    if (drawer) setMenu("auto");
  };
  const profile = signedIn && view === "profile";
  const tracker = signedIn && view === "tracker";
  // The guide is what shows when neither of the other two is open.
  const inGuide = !profile && !tracker;
  // A window opened from the menu: a menu that lies over the screen gets out of the way first.
  const fromMenu = (open: () => void) => () => {
    if (drawer) setMenu("auto");
    open();
  };

  // From the step bar: back from the recommendations to the summary, and from a summary the
  // student confirmed on to the recommendations. The same ways as on those screens, but always in
  // view. After a change the summary has to be confirmed again first, on the screen itself. With
  // cards on the screen the bar also has the last step: on to the tracker.
  const screenNow = signedIn && inGuide && !starting && !inChat ? screenForStep(conversation.step) : null;
  const jump: "summary" | "cards" | null =
    screenNow === "recommendations" ? "summary" : screenNow === "analysis" && guide.state.analysis?.confirmed_at ? "cards" : null;
  const jumpTo = (to: "summary" | "cards") => {
    window.scrollTo({ top: 0 });
    void (to === "summary" ? guide.open("analysis") : guide.choose("recommendations"));
  };
  const jumpToTracker = screenNow === "recommendations" && cardsShown;
  // After the likes that are still on their way, so every one of them is there. A card that is
  // just sliding away sends its answer when it is gone.
  const goToTracker = async () => {
    await new Promise((resolve) => setTimeout(resolve, LEAVE_TIME + 30));
    await answers.current;
    window.scrollTo({ top: 0 });
    show("tracker");
  };

  // The step bar stays in view under the green bar, so it has to know how high that bar is: on a
  // phone its buttons can take two lines. The height goes on the page as --top-bar-height, which
  // also keeps what scrolls into view from ending up under the two bars (styles.css).
  const topBar = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = topBar.current;
    if (!bar || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty("--top-bar-height", `${bar.offsetHeight}px`));
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--top-bar-height");
    };
  }, []);

  return (
    <div className={shellClass}>
      {welcome && <Welcome language={language} />}
      <a className="skip-link" href="#content">
        {t(language, "skipToContent")}
      </a>

      <header ref={topBar} className="top-bar">
        {hasMenu && (
          <button
            type="button"
            className="icon-button menu-button"
            aria-label={t(language, menuShown ? "menuClose" : "menuOpen")}
            aria-expanded={menuShown}
            aria-controls="menu"
            onClick={() => setMenu(menuShown ? (drawer ? "auto" : "closed") : "open")}
          >
            <Icon name="menu" />
          </button>
        )}
        <span className="brand">
          <span className="lockup">
            Impact <BridgeMark /> Connect
          </span>
          {/* No separate name: students talk with Impact Connect (decided on 21 December 2026). */}
          {/* On the test project the bar says so, so nobody mistakes this website for the real one. */}
          {connection.state === "connected" && connection.health.environment === "test" && (
            <span className="brand-test">{t(language, "testBadge")}</span>
          )}
        </span>
        <span className="top-actions">
          {signedIn && (
            <button type="button" className="secondary small-button" onClick={openTalk}>
              {t(language, "talkButton")}
            </button>
          )}
          <button
            type="button"
            className="link language-switch"
            lang={otherLanguage}
            aria-label={t(language, "languageSwitchLabel")}
            onClick={() => setLanguage(otherLanguage)}
          >
            <span className="long">{t(language, "languageSwitch")}</span>
            <span className="short">{t(language, "languageSwitchShort")}</span>
          </button>
        </span>
      </header>
      {/* The yellow line under the green bar: the deck of the bridge in the logo. */}
      <div className="top-line" aria-hidden="true" />

      <div className="body">
        {/* The menu at the side: the guide with its steps, the tracker, the profile, and the
            settings at the bottom. On a phone it slides over the screen when the student opens it. */}
        {hasMenu && (
          <>
            <aside id="menu" className="sidebar">
              <div className="sidebar-top">
                <span>{t(language, "navLabel")}</span>
                <button type="button" className="icon-button" aria-label={t(language, "menuClose")} onClick={() => setMenu("auto")}>
                  <Icon name="close" />
                </button>
              </div>
              <nav className="side-nav" aria-label={t(language, "navLabel")}>
                <button type="button" className="nav-item" aria-current={inGuide ? "page" : undefined} onClick={() => show("guide")}>
                  <Icon name="compass" />
                  {t(language, "navGuide")}
                </button>
                {signedIn && (
                  <button type="button" className="nav-item" aria-current={tracker ? "page" : undefined} onClick={() => show("tracker")}>
                    <Icon name="bookmark" />
                    {t(language, "navTracker")}
                  </button>
                )}
                {signedIn && (
                  <button type="button" className="nav-item" aria-current={profile ? "page" : undefined} onClick={() => show("profile")}>
                    <Icon name="user" />
                    {t(language, "navProfile")}
                  </button>
                )}
                {/* Back to the first question, with a new conversation. It asks first, because the open one closes. */}
                {signedIn && !starting && (
                  <button
                    type="button"
                    className="nav-item nav-restart"
                    disabled={guide.state.busy}
                    onClick={() => {
                      if (startOver()) show("guide");
                    }}
                  >
                    <Icon name="restart" />
                    {t(language, "startOver")}
                  </button>
                )}
              </nav>
              <AccountMenu
                language={language}
                email={auth.email}
                onLanguage={setLanguage}
                onTalk={signedIn ? fromMenu(openTalk) : undefined}
                onHow={fromMenu(() => setHowOpen(true))}
                onSettings={fromMenu(() => setSettingsOpen(true))}
                onSignOut={signOut}
              />
            </aside>
            <div className="sidebar-backdrop" onClick={() => setMenu("auto")} />
          </>
        )}

        <div className="main">
          <main id="content" className="page">
            {/* The name of the screen, with a small "i" that says what happens in this step. */}
            {profile && (
              <div className="page-head">
                <h1 className="page-title">{t(language, "navProfile")}</h1>
                <InfoNote label={t(language, "profileInfoLabel")} text={t(language, "profileInfo")} />
              </div>
            )}
            {tracker && (
              <div className="page-head">
                <h1 className="page-title">{t(language, "navTracker")}</h1>
                <InfoNote label={t(language, "trackerInfoLabel")} text={t(language, "trackerInfo")} />
              </div>
            )}
            {inGuide && step !== null && (
              <div className="page-head">
                <h1 className="page-title">{t(language, stepName(step))}</h1>
                <InfoNote key={step} label={t(language, "stepInfoLabel")} text={t(language, stepHelp(step))} />
                <span className="step-count">{stepCount(language, step)}</span>
                {jump && (
                  <span className={jumpToTracker ? "step-jumps two" : "step-jumps"}>
                    <button
                      type="button"
                      className="secondary small-button step-jump"
                      disabled={guide.state.busy}
                      aria-label={t(language, jump === "summary" ? "stepJumpSummaryLabel" : "stepJumpCardsLabel")}
                      onClick={() => jumpTo(jump)}
                    >
                      {jump === "summary" && <Icon name="arrowLeft" />}
                      <span className="step-jump-text">{t(language, jump === "summary" ? "stepJumpSummary" : "stepJumpCards")}</span>
                      {jump === "cards" && <Icon name="arrowRight" />}
                    </button>
                    {jumpToTracker && (
                      <button type="button" className="primary small-button step-jump" onClick={() => void goToTracker()}>
                        <span>{t(language, "stepJumpTracker")}</span>
                        <Icon name="arrowRight" />
                      </button>
                    )}
                  </span>
                )}
              </div>
            )}
            {connection.state === "error" && (
              <p className="notice notice-error" role="alert">
                {connectionText}
              </p>
            )}
            {(auth.state === "loading" || (auth.state === "signed-in" && status === "loading")) && (
              <p className="muted" role="status">
                {t(language, "loading")}
              </p>
            )}
            {auth.state === "signed-out" && <Login language={language} />}
            {auth.state === "signed-in" && status === "unavailable" && (
              <section className="card">
                <h2>{t(language, "unavailableTitle")}</h2>
                <p>{t(language, "unavailableText")}</p>
                <button type="button" className="secondary" onClick={() => window.location.reload()}>
                  {t(language, "tryAgain")}
                </button>
              </section>
            )}
            {profile && <Profile language={language} guide={guide} tracker={tracked} email={auth.email} onBack={() => show("guide")} />}
            {tracker && <Tracker language={language} tracker={tracked} />}
            {signedIn && inGuide && starting && (
              <Start
                language={language}
                guide={guide}
                onCancel={
                  conversation && startingOverFrom
                    ? () => {
                        guide.clearError();
                        setStartingOverFrom(null);
                      }
                    : undefined
                }
              />
            )}
            {signedIn && inGuide && !starting && (
              <CurrentScreen
                language={language}
                guide={guide}
                inChat={inChat}
                setInChat={setInChat}
                onTalk={() => setTalkOpen(true)}
                onTracker={() => show("tracker")}
                answers={answers}
                onCardsShown={setCardsShown}
              />
            )}
            {/* Under every screen of the guide, the tracker and the profile: the way to a person.
                It opens the same window as the button at the top. On the screen that is itself
                about talking to an adviser it is left out. */}
            {signedIn && !(onTalkScreen && view === "guide") && (
              <p className="person-link">
                <button type="button" className="link" onClick={() => setTalkOpen(true)}>
                  {t(language, "talkPersonLink")}
                </button>
              </p>
            )}
            {!hasMenu && connection.state !== "error" && (
              <p className="connection-note" role="status">
                {connectionText}
              </p>
            )}
          </main>
        </div>
      </div>

      {signedIn && <TalkDialog open={talkOpen} onClose={() => setTalkOpen(false)} language={language} guide={guide} />}
      {hasMenu && (
        <>
          <HowDialog
            open={howOpen}
            onClose={() => setHowOpen(false)}
            language={language}
            onTalk={
              signedIn
                ? () => {
                    setHowOpen(false);
                    setTalkOpen(true);
                  }
                : undefined
            }
          />
          <SettingsDialog
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            language={language}
            onLanguage={setLanguage}
            theme={theme}
            onTheme={setTheme}
            email={auth.email}
            note={connectionText}
            privacy={
              student
                ? { choices: { team_may_read: student.team_may_read, study_end_year: student.study_end_year }, onChange: guide.setPrivacy }
                : undefined
            }
            onStartOver={
              signedIn && !starting && !guide.state.busy
                ? () => {
                    if (!startOver()) return;
                    setSettingsOpen(false);
                    setView("guide");
                  }
                : undefined
            }
            onSignOut={signOut}
          />
        </>
      )}
    </div>
  );
}

// Whether the screen fits a description such as WIDE_SCREEN, kept up to date while the window
// changes size.
function useScreen(description: string): boolean {
  const [fits, setFits] = useState(() => window.matchMedia(description).matches);
  useEffect(() => {
    const query = window.matchMedia(description);
    const onChange = () => setFits(query.matches);
    onChange();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [description]);
  return fits;
}

// The screen that belongs to the step the conversation is in.
function CurrentScreen({
  language,
  guide,
  inChat,
  setInChat,
  onTalk,
  onTracker,
  answers,
  onCardsShown,
}: {
  language: Language;
  guide: Guide;
  inChat: boolean;
  setInChat: (inChat: boolean) => void;
  onTalk: () => void;
  onTracker: () => void;
  answers: RefObject<Promise<void>>;
  onCardsShown: (shown: boolean) => void;
}) {
  const step = guide.state.conversation?.step ?? 2;
  // "This is right, show my recommendations" is two requests: confirm, then on to the programmes.
  // The analysis stays on the screen until both are done, so no other screen flashes by.
  const [continuing, setContinuing] = useState(false);
  const confirm = async () => {
    setContinuing(true);
    try {
      await guide.confirm();
    } finally {
      setContinuing(false);
    }
  };
  // The open question of the summary the student chose to answer, shown above the message box.
  const [answering, setAnswering] = useState<string | null>(null);
  const screen = inChat ? "chat" : continuing ? "analysis" : screenForStep(step);
  switch (screen) {
    case "chat":
      return (
        <Chat
          language={language}
          guide={guide}
          answering={answering}
          onAnswered={() => setAnswering(null)}
          onShowAnalysis={inChat ? () => (setAnswering(null), setInChat(false)) : undefined}
        />
      );
    case "analysis":
      return (
        <AnalysisScreen
          language={language}
          guide={guide}
          onAddSomething={(question) => {
            setAnswering(question ?? null);
            setInChat(true);
          }}
          onTalk={onTalk}
          onConfirm={() => void confirm()}
        />
      );
    case "choice":
      return <Choice language={language} guide={guide} reaction={guide.state.reaction} onReply={() => setInChat(true)} />;
    case "recommendations":
      return (
        <Cards
          key={guide.state.conversation?.id}
          language={language}
          guide={guide}
          onTalk={onTalk}
          onTracker={onTracker}
          answers={answers}
          onShown={onCardsShown}
        />
      );
    case "talk":
      return <StillUnsure language={language} guide={guide} />;
  }
}

function readSaved(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private browsing or storage switched off: the choice just isn't remembered.
  }
}
