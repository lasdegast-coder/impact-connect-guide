import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { fetchHealth, type Health } from "./health";
import { type Language, pickLanguage, t } from "./i18n";
import { Login } from "./screens/Login";
import { getConfig, getSupabase } from "./supabase";

const LANGUAGE_KEY = "impact-connect-guide.language";

type Connection =
  | { state: "loading" }
  | { state: "connected"; health: Health }
  | { state: "error"; message: string };

type Auth = { state: "loading" } | { state: "signed-out" } | { state: "signed-in"; session: Session };

export function App() {
  const [language, setLanguage] = useState<Language>(() =>
    pickLanguage(readSaved(LANGUAGE_KEY), navigator.languages ?? [navigator.language]),
  );
  const [auth, setAuth] = useState<Auth>({ state: "loading" });
  const [connection, setConnection] = useState<Connection>({ state: "loading" });

  // The page's language attribute follows the chosen language (screen readers use it).
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t(language, "appName");
    save(LANGUAGE_KEY, language);
  }, [language]);

  // Follow the login state: the email link or code signs the student in, "Sign out" signs out.
  useEffect(() => {
    let supabase;
    try {
      supabase = getSupabase();
    } catch (error) {
      setAuth({ state: "signed-out" });
      setConnection({ state: "error", message: error instanceof Error ? error.message : String(error) });
      return;
    }
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuth(session ? { state: "signed-in", session } : { state: "signed-out" });
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      setAuth(session ? { state: "signed-in", session } : { state: "signed-out" });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Shows which environment (test or live) this website talks to.
  useEffect(() => {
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
  }, []);

  const otherLanguage: Language = language === "nl" ? "en" : "nl";

  return (
    <>
      <a className="skip-link" href="#content">
        {t(language, "skipToContent")}
      </a>
      <header className="top-bar">
        <span className="brand">{t(language, "appName")}</span>
        <button
          type="button"
          className="link"
          lang={otherLanguage}
          aria-label={t(language, "languageSwitchLabel")}
          onClick={() => setLanguage(otherLanguage)}
        >
          {t(language, "languageSwitch")}
        </button>
      </header>

      <main id="content" className="page">
        {auth.state === "loading" && <p className="muted" role="status">…</p>}
        {auth.state === "signed-out" && <Login language={language} />}
        {auth.state === "signed-in" && (
          <section className="card">
            <p>{t(language, "comingSoon")}</p>
            <p className="muted small">{t(language, "signedInAs", { email: auth.session.user.email ?? "" })}</p>
            <button type="button" className="secondary" onClick={() => getSupabase().auth.signOut()}>
              {t(language, "signOut")}
            </button>
          </section>
        )}
      </main>

      <footer className="status" role="status">
        {connection.state === "loading" && t(language, "checkingConnection")}
        {connection.state === "connected" && t(language, "connectedTo", { environment: connection.health.environment })}
        {connection.state === "error" && t(language, "notConnected", { message: connection.message })}
      </footer>
    </>
  );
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
