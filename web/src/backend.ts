// Everything the screens need from outside the browser, as one list. The website uses the real
// one below (the database and the server functions). The demo page (demo.html) puts a pretend
// one in its place, so the screens can be tried without logging in or calling the guide.

import { askForCards, askGuide, sendTalkRequest, type TalkRequest, type TalkResult } from "./api";
import type { CardsResult } from "./cards";
import { loadEverything, type Loaded, saveConsent, saveLanguage } from "./data";
import type { GuideResult, Progress } from "./guide";
import type { Language } from "./i18n";

export type Backend = {
  load(userId: string): Promise<Loaded>;
  saveConsent(userId: string, language: Language): Promise<string>; // returns the moment of consent
  saveLanguage(userId: string, language: Language): Promise<void>;
  ask(body: Record<string, unknown>, onProgress?: (progress: Progress) => void): Promise<GuideResult>;
  sendTalkRequest(request: TalkRequest): Promise<TalkResult>;
  recommend(conversationId: string): Promise<CardsResult>;
};

export const realBackend: Backend = {
  load: loadEverything,
  saveConsent,
  saveLanguage,
  ask: askGuide,
  sendTalkRequest,
  recommend: askForCards,
};
