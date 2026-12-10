import { useEffect, useState } from "react";
import { type Backend, realBackend } from "./backend";
import { screenForStep } from "./guide";
import { fetchHealth, type Health } from "./health";
import { type Language, pickLanguage, t } from "./i18n";
import { AnalysisScreen } from "./screens/AnalysisScreen";
import { Chat } from "./screens/Chat";
import { Choice, Recommendations, StillUnsure } from "./screens/Choice";
import { Login } from "./screens/Login";
import { Start } from "./screens/Start";
import { TalkDialog } from "./screens/Talk";
import { getConfig, getSupabase } from "./supabase";
import { type Guide, useGuide } from "./useGuide";

const LANGUAGE_KEY = "impact-connect-guide.language";

type Connection =
  | { state: "loading" }
  | { state: "connected"; health: Health }
  | { state: "error"; message: string };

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
  const guide = useGuide(userId, demo?.backend ?? realBackend);
  const { student, conversation, status } = guide.state;

  // The student can step from the analysis back into the conversation ("I want to add something").
  const [inChat, setInChat] = useState(false);
  // While set, the start screen is shown instead of this conversation ("Start over").
  const [startingOverFrom, setStartingOverFrom] = useState<string | null>(null);
  const [talkOpen, setTalkOpen] = useState(false);

  // The page's language attribute follows the chosen language (screen readers use it).
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t(language, "appName");
    save(LANGUAGE_KEY, language);
  }, [language]);

  // The team writes back in the language the student uses the website in.
  useEffect(() => {
    guide.setLanguage(language);
    // Only when the language changes or the student has just agreed; `guide` is new on every render.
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

  // A new conversation has arrived: "Start over" is done.
  useEffect(() => {
    setStartingOverFrom(null);
  }, [conversation?.id]);

  const otherLanguage: Language = language === "nl" ? "en" : "nl";
  const signedIn = auth.state === "signed-in" && status === "ready";
  const starting = !conversation || conversation.id === startingOverFrom || !student?.consent_given_at;
  // On the step-9 screen the form is already on the page; the button then only scrolls to it.
  const onTalkScreen = !starting && !inChat && screenForStep(conversation.step) === "talk";

  function startOver() {
    if (!conversation || !window.confirm(t(language, "startOverConfirm"))) return;
    guide.clearError();
    setStartingOverFrom(conversation.id);
  }

  return (
    <>
      <a className="skip-link" href="#content">
        {t(language, "skipToContent")}
      </a>
      <header className="top-bar">
        <span className="brand">{t(language, "appName")}</span>
        <span className="top-actions">
          {signedIn && (
            <button
              type="button"
              className="secondary small-button"
              onClick={() => (onTalkScreen ? window.scrollTo({ top: 0, behavior: "smooth" }) : setTalkOpen(true))}
            >
              {t(language, "talkButton")}
            </button>
          )}
          <button
            type="button"
            className="link"
            lang={otherLanguage}
            aria-label={t(language, "languageSwitchLabel")}
            onClick={() => setLanguage(otherLanguage)}
          >
            {t(language, "languageSwitch")}
          </button>
        </span>
      </header>

      <main id="content" className="page">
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
        {signedIn && starting && (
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
        {signedIn && !starting && (
          <CurrentScreen
            language={language}
            guide={guide}
            inChat={inChat}
            setInChat={setInChat}
            onTalk={() => setTalkOpen(true)}
          />
        )}
      </main>

      {signedIn && <TalkDialog open={talkOpen} onClose={() => setTalkOpen(false)} language={language} guide={guide} />}

      <footer className="status">
        {auth.state === "signed-in" && (
          <p>
            {t(language, "signedInAs", { email: auth.email })}
            {" · "}
            <button type="button" className="link" onClick={() => (demo ? window.location.reload() : getSupabase().auth.signOut())}>
              {t(language, "signOut")}
            </button>
            {signedIn && !starting && (
              <>
                {" · "}
                <button type="button" className="link" disabled={guide.state.busy} onClick={startOver}>
                  {t(language, "startOver")}
                </button>
              </>
            )}
          </p>
        )}
        <p role="status">
          {connection.state === "loading" && t(language, "checkingConnection")}
          {connection.state === "connected" && t(language, "connectedTo", { environment: connection.health.environment })}
          {connection.state === "error" && t(language, "notConnected", { message: connection.message })}
        </p>
      </footer>
    </>
  );
}

// The screen that belongs to the step the conversation is in.
function CurrentScreen({
  language,
  guide,
  inChat,
  setInChat,
  onTalk,
}: {
  language: Language;
  guide: Guide;
  inChat: boolean;
  setInChat: (inChat: boolean) => void;
  onTalk: () => void;
}) {
  const step = guide.state.conversation?.step ?? 2;
  const screen = inChat ? "chat" : screenForStep(step);
  switch (screen) {
    case "chat":
      return <Chat language={language} guide={guide} onShowAnalysis={inChat ? () => setInChat(false) : undefined} />;
    case "analysis":
      return <AnalysisScreen key="view" language={language} guide={guide} mode="view" onAddSomething={() => setInChat(true)} />;
    case "check":
      return <AnalysisScreen key="check" language={language} guide={guide} mode="check" onAddSomething={() => setInChat(true)} />;
    case "choice":
      return <Choice language={language} guide={guide} reaction={guide.state.reaction} onReply={() => setInChat(true)} />;
    case "recommendations":
      return <Recommendations language={language} guide={guide} onTalk={onTalk} />;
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
