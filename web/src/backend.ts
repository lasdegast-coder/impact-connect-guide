// Everything the screens need from outside the browser, as one list. The website uses the real
// one below (the database and the server functions). The demo page (demo.html) puts a pretend
// one in its place, so the screens can be tried without logging in or calling the guide.

import type { AlumniRequest, AlumniRequestResult, AlumniResult } from "./alumni";
import { askForAlumni, askForCards, askForMore, askGuide, keepEarlier, sendAlumniRequest, sendReaction, sendReason, sendTalkRequest, type TalkRequest, type TalkResult } from "./api";
import type { CardsResult, Reaction, ReactionResult } from "./cards";
import { discardEarlier, loadEarlier, loadEverything, type Loaded, loadTracker, moveTracked, removeTracked, saveConsent, saveLanguage, savePrivacy } from "./data";
import type { GuideResult, Progress } from "./guide";
import type { Language } from "./i18n";
import type { PrivacyChoices } from "./privacy";
import type { Earlier, Stage, Tracked } from "./tracker";

export type Backend = {
  load(userId: string): Promise<Loaded>;
  saveConsent(userId: string, language: Language, choices: PrivacyChoices): Promise<string>; // returns the moment of consent
  // A changed privacy choice: may the team read along, the year the studies end.
  savePrivacy(userId: string, changes: Partial<PrivacyChoices>): Promise<void>;
  saveLanguage(userId: string, language: Language): Promise<void>;
  ask(body: Record<string, unknown>, onProgress?: (progress: Progress) => void): Promise<GuideResult>;
  sendTalkRequest(request: TalkRequest): Promise<TalkResult>;
  recommend(conversationId: string): Promise<CardsResult>;
  // "Show more": a next batch of cards, chosen with the likes and dislikes.
  more(conversationId: string): Promise<CardsResult>;
  // A like or dislike on a card, or null to take it back.
  react(conversationId: string, cardId: string, reaction: Reaction | null): Promise<ReactionResult>;
  // Why a disliked card was not for the student, or null to take it away.
  reason(conversationId: string, cardId: string, reason: string | null): Promise<ReactionResult>;
  // The alumni who work in a field of this conversation's cards, and a request for a
  // conversation with one of them.
  alumni(conversationId: string): Promise<AlumniResult>;
  requestAlumnus(conversationId: string, request: AlumniRequest): Promise<AlumniRequestResult>;
  // The tracker: the programmes the student saved with a like, and the stage each one is in.
  loadTracker(userId: string): Promise<Tracked[]>;
  moveTracked(id: string, stage: Stage): Promise<void>;
  removeTracked(id: string): Promise<void>;
  // The programmes recommended in conversations the student closed with "Start over": read them,
  // put one on the tracker, or throw them all away.
  loadEarlier(userId: string): Promise<Earlier[]>;
  keepEarlier(item: Earlier): Promise<void>;
  discardEarlier(userId: string): Promise<void>;
};

export const realBackend: Backend = {
  load: loadEverything,
  saveConsent,
  savePrivacy,
  saveLanguage,
  ask: askGuide,
  sendTalkRequest,
  recommend: askForCards,
  more: askForMore,
  react: sendReaction,
  reason: sendReason,
  alumni: askForAlumni,
  requestAlumnus: sendAlumniRequest,
  loadTracker,
  moveTracked,
  removeTracked,
  loadEarlier,
  keepEarlier,
  discardEarlier,
};
