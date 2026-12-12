import { useEffect, useState } from "react";
import { type Language, t } from "../i18n";
import { BridgeMark } from "./BridgeMark";

const SEEN_KEY = "impact-connect-guide.welcome-seen";
// How long the welcome stays, and how long it takes to slide away, in milliseconds. The second
// number is also in styles.css, under "The welcome".
const STAYS = 1800;
const LEAVES = 600;

// Whether this tab has shown the welcome already. It is shown once each time the website is
// opened, and not again when the student reloads the page in the same tab.
export function welcomeSeen(): boolean {
  try {
    return window.sessionStorage.getItem(SEEN_KEY) !== null;
  } catch {
    return false;
  }
}

// The welcome: the first thing a student sees when the website opens. The whole screen is the
// green of the top bar, with "Welcome to" and the logo in the middle, as the opening title of a
// film. After two seconds it slides up like a curtain and the website is there. A click or a
// key sends it away at once. Screen readers skip it: the page under it says the same.
export function Welcome({ language }: { language: Language }) {
  const [stage, setStage] = useState<"shown" | "leaving" | "gone">("shown");

  useEffect(() => {
    try {
      window.sessionStorage.setItem(SEEN_KEY, "yes");
    } catch {
      // Private browsing or storage switched off: the welcome is then shown at every load.
    }
    const leave = () => setStage((now) => (now === "shown" ? "leaving" : now));
    const timer = window.setTimeout(leave, STAYS);
    window.addEventListener("keydown", leave);
    window.addEventListener("pointerdown", leave);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", leave);
      window.removeEventListener("pointerdown", leave);
    };
  }, []);

  useEffect(() => {
    if (stage !== "leaving") return;
    const timer = window.setTimeout(() => setStage("gone"), LEAVES);
    return () => window.clearTimeout(timer);
  }, [stage]);

  if (stage === "gone") return null;
  return (
    <div className={stage === "leaving" ? "welcome leaving" : "welcome"} aria-hidden="true">
      <p className="welcome-line">
        <span className="welcome-to">{t(language, "welcomeTo")}</span>
        <span className="welcome-brand">
          Impact <BridgeMark /> Connect
        </span>
      </p>
    </div>
  );
}
