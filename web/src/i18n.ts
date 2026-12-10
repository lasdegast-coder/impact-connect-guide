// All text the website shows, in Dutch and English. Every key exists in both languages
// (a test checks this). Components call t(language, "key").

export type Language = "nl" | "en";

export const LANGUAGES: Language[] = ["nl", "en"];

const texts = {
  nl: {
    appName: "Impact Connect gids",
    languageSwitch: "English",
    languageSwitchLabel: "Switch to English",
    skipToContent: "Naar de inhoud",

    // Footer
    connectedTo: "Verbonden met de {environment}-omgeving.",
    checkingConnection: "Verbinding controleren…",
    notConnected: "Geen verbinding: {message}",

    // Login
    loginTitle: "Inloggen",
    loginIntro:
      "Je logt in met een link in je e-mail, zonder wachtwoord. Zo kun je later terugkomen en verdergaan waar je was.",
    loginEmailLabel: "Je e-mailadres",
    loginEmailPlaceholder: "naam@student.uu.nl",
    loginSend: "Stuur mij een inloglink",
    loginSending: "Versturen…",
    loginInvalidEmail: "Dat lijkt geen geldig e-mailadres. Controleer het en probeer het opnieuw.",
    loginSent: "We hebben een e-mail gestuurd naar {email}.",
    loginSentHelp:
      "Klik op de link in de e-mail om in te loggen. Lees je je mail op een ander apparaat? Typ dan hier de code uit de e-mail.",
    loginCodeLabel: "Code uit de e-mail",
    loginCodeSubmit: "Inloggen met code",
    loginCodeChecking: "Controleren…",
    loginCodeInvalid: "Die code klopt niet of is verlopen. Vraag een nieuwe link aan.",
    loginResend: "Nieuwe link aanvragen",
    loginOtherEmail: "Ander e-mailadres",
    loginRateLimited: "Je hebt net al een e-mail gekregen. Wacht een minuut en probeer het dan opnieuw.",
    loginFailed: "Inloggen is nu niet mogelijk. Probeer het over een paar minuten opnieuw.",
    loginPrivacy:
      "We gebruiken je e-mailadres alleen om je in te loggen en om je gesprek te bewaren.",

    // Signed in
    signedInAs: "Ingelogd als {email}",
    signOut: "Uitloggen",
    comingSoon: "De gids komt eraan. Dit is nog een testversie.",
  },
  en: {
    appName: "Impact Connect guide",
    languageSwitch: "Nederlands",
    languageSwitchLabel: "Overschakelen naar Nederlands",
    skipToContent: "Skip to content",

    // Footer
    connectedTo: "Connected to the {environment} environment.",
    checkingConnection: "Checking the connection…",
    notConnected: "Not connected: {message}",

    // Login
    loginTitle: "Sign in",
    loginIntro:
      "You sign in with a link in your email, no password needed. That way you can come back later and continue where you were.",
    loginEmailLabel: "Your email address",
    loginEmailPlaceholder: "name@students.uu.nl",
    loginSend: "Send me a sign-in link",
    loginSending: "Sending…",
    loginInvalidEmail: "That doesn't look like a valid email address. Check it and try again.",
    loginSent: "We've sent an email to {email}.",
    loginSentHelp:
      "Click the link in the email to sign in. Reading your mail on another device? Then type the code from the email here.",
    loginCodeLabel: "Code from the email",
    loginCodeSubmit: "Sign in with the code",
    loginCodeChecking: "Checking…",
    loginCodeInvalid: "That code is wrong or has expired. Request a new link.",
    loginResend: "Request a new link",
    loginOtherEmail: "Use another email address",
    loginRateLimited: "You've just received an email. Wait a minute and try again.",
    loginFailed: "Signing in isn't possible right now. Please try again in a few minutes.",
    loginPrivacy: "We use your email address only to sign you in and to keep your conversation.",

    // Signed in
    signedInAs: "Signed in as {email}",
    signOut: "Sign out",
    comingSoon: "The guide is on its way. This is still a test version.",
  },
} satisfies Record<Language, Record<string, string>>;

export type TextKey = keyof typeof texts.nl;

export const TEXTS: Record<Language, Record<TextKey, string>> = texts;

// Returns the text for a key, with {placeholders} filled in.
export function t(language: Language, key: TextKey, values: Record<string, string> = {}): string {
  const template = texts[language][key];
  return template.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}

// Dutch for browsers set to Dutch, English for everyone else. A saved choice wins.
export function pickLanguage(saved: string | null | undefined, browserLanguages: readonly string[]): Language {
  if (saved === "nl" || saved === "en") return saved;
  const first = browserLanguages[0]?.toLowerCase() ?? "";
  return first.startsWith("nl") ? "nl" : "en";
}
