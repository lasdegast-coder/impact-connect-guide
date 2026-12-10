import { type ReactNode, useId, useState } from "react";
import { LANGUAGE_NAMES } from "../components/AccountMenu";
import { Dialog } from "../components/Dialog";
import { Icon, type IconName } from "../components/Icon";
import { type Theme, THEMES } from "../components/theme";
import { type Language, LANGUAGES, t, type TextKey } from "../i18n";

type Section = "general" | "privacy" | "account";

const SECTIONS: { id: Section; icon: IconName; name: TextKey; intro: TextKey }[] = [
  { id: "general", icon: "settings", name: "settingsGeneral", intro: "settingsGeneralIntro" },
  { id: "privacy", icon: "shield", name: "settingsPrivacy", intro: "settingsPrivacyIntro" },
  { id: "account", icon: "user", name: "settingsAccount", intro: "settingsAccountIntro" },
];

const THEME_TEXTS: Record<Theme, TextKey> = { auto: "themeAuto", light: "themeLight", dark: "themeDark" };

// The settings window: on the left the parts (general, privacy, account), on the right the
// rows of the part that is open. Every row says in a sentence what it is about.
export function SettingsDialog({
  open,
  onClose,
  language,
  onLanguage,
  theme,
  onTheme,
  email,
  note,
  onStartOver,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  language: Language;
  onLanguage: (language: Language) => void;
  theme: Theme;
  onTheme: (theme: Theme) => void;
  email: string;
  note: string; // which environment the website is connected to
  onStartOver?: () => void;
  onSignOut: () => void;
}) {
  const [section, setSection] = useState<Section>("general");
  const titleId = useId();
  const current = SECTIONS.find((item) => item.id === section) ?? SECTIONS[0];

  return (
    <Dialog open={open} onClose={onClose} language={language} labelledBy={titleId} wide>
      <div className="settings">
        <nav className="settings-nav" aria-label={t(language, "settings")}>
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="nav-item"
              aria-current={item.id === section ? "page" : undefined}
              onClick={() => setSection(item.id)}
            >
              <Icon name={item.icon} />
              {t(language, item.name)}
            </button>
          ))}
        </nav>

        <div className="settings-panel">
          <h2 id={titleId}>{t(language, current.name)}</h2>
          <p className="muted">{t(language, current.intro)}</p>

          {section === "general" && (
            <div className="rows">
              <Row title={t(language, "settingsLanguage")} text={t(language, "settingsLanguageHelp")}>
                <div className="segmented" role="group" aria-label={t(language, "settingsLanguage")}>
                  {LANGUAGES.map((option) => (
                    <button key={option} type="button" lang={option} aria-pressed={option === language} onClick={() => onLanguage(option)}>
                      {LANGUAGE_NAMES[option]}
                    </button>
                  ))}
                </div>
              </Row>
              <Row title={t(language, "settingsTheme")} text={t(language, "settingsThemeHelp")}>
                <div className="segmented" role="group" aria-label={t(language, "settingsTheme")}>
                  {THEMES.map((option) => (
                    <button key={option} type="button" aria-pressed={option === theme} onClick={() => onTheme(option)}>
                      {t(language, THEME_TEXTS[option])}
                    </button>
                  ))}
                </div>
              </Row>
            </div>
          )}

          {section === "privacy" && (
            <div className="rows">
              <Row title={t(language, "privacyStoredTitle")} text={t(language, "consentStored")} />
              <Row title={t(language, "privacyTeamTitle")} text={t(language, "consentTransparency")} />
              <Row title={t(language, "privacyCvTitle")} text={t(language, "privacyCvText")} />
              <Row title={t(language, "privacySendTitle")} text={t(language, "privacySendText")} />
            </div>
          )}

          {section === "account" && (
            <>
              <div className="rows">
                <Row title={t(language, "accountEmail")} text={t(language, "accountEmailHelp")}>
                  <span className="row-value">{email}</span>
                </Row>
                {onStartOver && (
                  <Row title={t(language, "startOver")} text={t(language, "startOverHelp")}>
                    <button type="button" className="secondary small-button" onClick={onStartOver}>
                      {t(language, "startOver")}
                    </button>
                  </Row>
                )}
                <Row title={t(language, "signOut")} text={t(language, "signOutHelp")}>
                  <button type="button" className="secondary small-button" onClick={onSignOut}>
                    {t(language, "signOut")}
                  </button>
                </Row>
              </div>
              <p className="muted small rows-note" role="status">
                {note}
              </p>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}

// One row: what it is and a sentence about it on the left, the thing to click on the right.
export function Row({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="row">
      <div className="row-text">
        <strong>{title}</strong>
        {text && <p>{text}</p>}
      </div>
      {children}
    </div>
  );
}
