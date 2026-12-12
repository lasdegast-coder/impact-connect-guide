import { useId, useRef, useState } from "react";
import { type Language, LANGUAGES, t } from "../i18n";
import { Icon } from "./Icon";
import { useCloseOnOutside } from "./popover";

// Every language is named in its own language, so a student who can't read the current one
// still finds theirs.
export const LANGUAGE_NAMES: Record<Language, string> = { nl: "Nederlands", en: "English" };

// The button at the bottom of the menu, with the student's email address. It opens a small
// window: the language, help (book an adviser, how it works), the settings and "Sign out".
export function AccountMenu({
  language,
  email,
  onLanguage,
  onTalk,
  onHow,
  onSettings,
  onSignOut,
}: {
  language: Language;
  email: string;
  onLanguage: (language: Language) => void;
  onTalk?: () => void;
  onHow: () => void;
  onSettings: () => void;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useCloseOnOutside(open, box, (byKey) => {
    setOpen(false);
    if (byKey) button.current?.focus();
  });

  const pick = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <div className="account" ref={box}>
      {open && (
        <div className="account-menu" id={menuId}>
          <p className="menu-label">{t(language, "settingsLanguage")}</p>
          {LANGUAGES.map((option) => (
            <button
              key={option}
              type="button"
              className="menu-item"
              lang={option}
              aria-pressed={option === language}
              onClick={pick(() => onLanguage(option))}
            >
              <span className="menu-dot" aria-hidden="true" />
              {LANGUAGE_NAMES[option]}
            </button>
          ))}
          <div className="menu-separator" />
          <p className="menu-label">{t(language, "settingsHelp")}</p>
          {onTalk && (
            <button type="button" className="menu-item" onClick={pick(onTalk)}>
              <Icon name="calendar" />
              {t(language, "talkButton")}
            </button>
          )}
          <button type="button" className="menu-item" onClick={pick(onHow)}>
            <Icon name="help" />
            {t(language, "howItWorks")}
          </button>
          <div className="menu-separator" />
          <button type="button" className="menu-item" onClick={pick(onSettings)}>
            <Icon name="settings" />
            {t(language, "settings")}
          </button>
          <button type="button" className="menu-item" onClick={pick(onSignOut)}>
            <Icon name="signOut" />
            {t(language, "signOut")}
          </button>
        </div>
      )}
      <button
        ref={button}
        type="button"
        className="account-button"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${t(language, "settings")}, ${email}`}
        onClick={() => setOpen(!open)}
      >
        <Icon name="settings" />
        <span className="account-email">{email}</span>
        <Icon name="chevrons" />
      </button>
    </div>
  );
}
