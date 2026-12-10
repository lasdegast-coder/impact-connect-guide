import { describe, expect, it } from "vitest";
import { LANGUAGES, pickLanguage, t, TEXTS } from "./i18n";

describe("texts", () => {
  it("exist in both languages with the same keys", () => {
    const [first, ...rest] = LANGUAGES.map((language) => Object.keys(TEXTS[language]).sort());
    for (const keys of rest) expect(keys).toEqual(first);
  });

  it("are never empty", () => {
    for (const language of LANGUAGES) {
      for (const [key, value] of Object.entries(TEXTS[language])) {
        expect(value.trim(), `${language}.${key}`).not.toBe("");
      }
    }
  });

  it("use the same placeholders in both languages", () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(TEXTS.nl) as (keyof typeof TEXTS.nl)[]) {
      expect(placeholders(TEXTS.en[key]), key).toEqual(placeholders(TEXTS.nl[key]));
    }
  });
});

describe("house style", () => {
  it("uses no semicolon and no middle dot in any text a student reads", () => {
    for (const [language, texts] of Object.entries(TEXTS)) {
      for (const [key, text] of Object.entries(texts)) {
        expect(text, `${language}.${key}`).not.toMatch(/[;\u00b7]/);
      }
    }
  });
});

describe("t", () => {
  it("fills in placeholders", () => {
    expect(t("nl", "loginSent", { email: "anna@example.org" })).toBe(
      "We hebben een e-mail gestuurd naar anna@example.org.",
    );
    expect(t("en", "connectedTo", { environment: "test" })).toBe("Connected to the test environment.");
  });

  it("leaves an unknown placeholder visible rather than hiding it", () => {
    expect(t("en", "loginSent", {})).toBe("We've sent an email to {email}.");
  });
});

describe("pickLanguage", () => {
  it("keeps a saved choice", () => {
    expect(pickLanguage("en", ["nl-NL"])).toBe("en");
    expect(pickLanguage("nl", ["en-GB"])).toBe("nl");
  });

  it("follows a Dutch browser, and falls back to English", () => {
    expect(pickLanguage(null, ["nl-NL", "en"])).toBe("nl");
    expect(pickLanguage(null, ["nl"])).toBe("nl");
    expect(pickLanguage(null, ["de-DE"])).toBe("en");
    expect(pickLanguage(null, [])).toBe("en");
    expect(pickLanguage("fr", ["fr"])).toBe("en");
  });
});
