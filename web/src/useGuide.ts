// Connects the screens to the guide: keeps the conversation's state (state.ts), reads what the
// database holds when the page opens (data.ts) and sends the student's actions to the chat
// function (api.ts).

import { useCallback, useEffect, useReducer, useRef } from "react";
import type { AlumniRequest, AlumniRequestResult, AlumniResult } from "./alumni";
import type { TalkResult } from "./api";
import type { Backend } from "./backend";
import type { CardsResult, Reaction, ReactionResult } from "./cards";
import type { GuideResult, Preferences, Route } from "./guide";
import type { Language } from "./i18n";
import type { PrivacyChoices } from "./privacy";
import { type GuideState, initialState, reduce, waitsForGuide } from "./state";

export type Guide = {
  state: GuideState;
  agree(language: Language, choices: PrivacyChoices): Promise<void>;
  // A privacy choice changed in the settings. False when it could not be saved.
  setPrivacy(changes: Partial<PrivacyChoices>): Promise<boolean>;
  start(route: Route, language: Language): Promise<GuideResult>;
  // `language` is the language the website is in now: the guide follows it when it changed.
  // `answering` is the open question of the analysis the student answers, when they chose one.
  send(text: string, language: Language, answering?: string): Promise<void>;
  // The text of a CV the student saw and chose to share. It is read once and not kept.
  shareCv(text: string): Promise<GuideResult>;
  retry(): Promise<void>;
  open(screen: "analysis" | "check"): Promise<void>;
  correct(pointId: string, text: string): Promise<GuideResult>;
  setPreferences(preferences: Preferences): Promise<GuideResult>;
  confirm(): Promise<void>;
  choose(choice: "recommendations" | "unsure"): Promise<void>;
  // The recommendation cards of this conversation (steps 6 and 7).
  recommend(): Promise<CardsResult>;
  // "Show more": new cards, chosen with the likes and dislikes on the ones before.
  more(): Promise<CardsResult>;
  // A like or dislike on one of those cards, or null to take it back.
  react(cardId: string, reaction: Reaction | null): Promise<ReactionResult>;
  // Why a disliked card was not for the student, or null to take it away.
  reason(cardId: string, reason: string | null): Promise<ReactionResult>;
  // The alumni who work in a field of those cards (step 8).
  alumni(): Promise<AlumniResult>;
  // Asks Impact Connect for a conversation with one of them: only ever called from the button
  // the student clicks.
  requestAlumnus(request: AlumniRequest): Promise<AlumniRequestResult>;
  // "I want a conversation with a person": only ever called from the button the student clicks.
  talk(request: { shareAnalysis: boolean; message: string }): Promise<TalkResult>;
  setLanguage(language: Language): void;
  clearError(): void;
  takeDraft(): void;
};

export function useGuide(userId: string | null, backend: Backend): Guide {
  const [state, dispatch] = useReducer(reduce, initialState);
  // The actions below run over several moments. This always holds the newest state for them.
  const latest = useRef(state);
  latest.current = state;

  const load = useCallback(async (id: string, resumed: boolean) => {
    try {
      const loaded = await backend.load(id);
      dispatch({ type: "loaded", ...loaded, resumed: resumed && loaded.conversation !== null });
      return loaded;
    } catch {
      dispatch({ type: "unavailable" });
      return null;
    }
  }, [backend]);

  useEffect(() => {
    if (!userId) {
      dispatch({ type: "signedOut" });
      return;
    }
    void load(userId, true);
  }, [userId, load]);

  // One request to the guide at a time. `chained` is for a request that follows straight on the
  // answer to another one: the screen then still says "busy" about the first, and that is fine.
  const ask = useCallback(
    async (body: Record<string, unknown>, { chained = false, ...options }: { studentText?: string; writing: boolean; chained?: boolean }): Promise<GuideResult> => {
      if (latest.current.busy && !chained) return { ok: false, code: "busy" };
      dispatch({ type: "asking", ...options });
      const result = await backend.ask(body, (progress) => dispatch({ type: "progress", progress }));
      dispatch({ type: "answered", result });
      return result;
    },
    [backend],
  );

  const conversationId = () => latest.current.conversation?.id;
  // The request for cards that is under way, so the same conversation is never asked twice at
  // the same moment (the first time, the guide chooses the programmes and that costs money).
  const cardsRequest = useRef<{ id: string; result: Promise<CardsResult> } | null>(null);
  // The same for "show more": one request at a time, also when the student left the cards
  // screen and came back while the guide was still choosing.
  const moreRequest = useRef<{ id: string; result: Promise<CardsResult> } | null>(null);

  return {
    state,

    async agree(language, choices) {
      if (!userId) return;
      try {
        dispatch({ type: "consented", at: await backend.saveConsent(userId, language, choices), choices });
      } catch {
        dispatch({ type: "failed", code: "failed" });
      }
    },

    async setPrivacy(changes) {
      if (!userId) return false;
      try {
        await backend.savePrivacy(userId, changes);
        dispatch({ type: "privacy", changes });
        return true;
      } catch {
        return false;
      }
    },

    start(route, language) {
      return ask({ action: "start", route, language }, { writing: true });
    },

    async send(text, language, answering) {
      const message = text.trim();
      if (message === "" || !conversationId()) return;
      await ask(
        { action: "message", conversation_id: conversationId(), text: message, language, ...(answering ? { answering } : {}) },
        { studentText: message, writing: true },
      );
    },

    shareCv(text) {
      const cv = text.trim();
      if (cv === "" || !conversationId()) return Promise.resolve({ ok: false, code: "invalid_request" });
      return ask({ action: "cv", conversation_id: conversationId(), text: cv }, { writing: true });
    },

    // "Try again" after a failure. First look at what was really saved: the answer may have
    // arrived after all, or the student's message may never have reached the server.
    async retry() {
      if (!userId || latest.current.busy) return;
      const unsent = latest.current.messages.filter((message) => message.pending).map((message) => message.text).join("\n");
      dispatch({ type: "asking", writing: false });
      const loaded = await load(userId, false);
      if (!loaded?.conversation) return;
      if (waitsForGuide(loaded.messages)) {
        await ask({ action: "retry", conversation_id: loaded.conversation.id }, { writing: true });
      } else if (unsent !== "" && !loaded.messages.some((message) => message.role === "student" && message.text === unsent)) {
        dispatch({ type: "draft", text: unsent });
      }
    },

    async open(screen) {
      if (!conversationId()) return;
      await ask({ action: "open", conversation_id: conversationId(), screen }, { writing: false });
    },

    correct(pointId, text) {
      return ask({ action: "correct", conversation_id: conversationId(), point_id: pointId, text: text.trim() }, { writing: false });
    },

    // The student sets by hand what the programme search filters on.
    setPreferences(preferences) {
      return ask({ action: "preferences", conversation_id: conversationId(), preferences }, { writing: false });
    },

    async confirm() {
      if (!conversationId()) return;
      const result = await ask({ action: "confirm", conversation_id: conversationId() }, { writing: false });
      // The analysis is confirmed even when the guide's short thank-you failed. That message is
      // not worth stopping the student for.
      if (!result.ok && result.conversation && result.conversation.step >= 5) dispatch({ type: "errorCleared" });
      if (result.ok) dispatch({ type: "reaction", text: result.text ?? null });
      // The student changed nothing, so the guide has nothing to say: straight on to the
      // programmes. When the guide did react to a change, the student reads that first and
      // goes on from there.
      if (result.ok && !result.text) {
        await ask({ action: "choose", conversation_id: result.conversation?.id ?? conversationId(), choice: "recommendations" }, { writing: false, chained: true });
      }
    },

    async choose(choice) {
      if (!conversationId()) return;
      await ask({ action: "choose", conversation_id: conversationId(), choice }, { writing: false });
    },

    recommend() {
      const id = conversationId();
      if (!id) return Promise.resolve({ ok: false, code: "not_found" });
      if (cardsRequest.current?.id === id) return cardsRequest.current.result;
      const result = backend.recommend(id).finally(() => {
        if (cardsRequest.current?.result === result) cardsRequest.current = null;
      });
      cardsRequest.current = { id, result };
      return result;
    },

    more() {
      const id = conversationId();
      if (!id) return Promise.resolve({ ok: false, code: "not_found" });
      if (moreRequest.current?.id === id) return moreRequest.current.result;
      const result = backend.more(id).finally(() => {
        if (moreRequest.current?.result === result) moreRequest.current = null;
      });
      moreRequest.current = { id, result };
      return result;
    },

    react(cardId, reaction) {
      const id = conversationId();
      if (!id) return Promise.resolve({ ok: false, code: "not_found" });
      return backend.react(id, cardId, reaction);
    },

    reason(cardId, reason) {
      const id = conversationId();
      if (!id) return Promise.resolve({ ok: false, code: "not_found" });
      return backend.reason(id, cardId, reason);
    },

    alumni() {
      const id = conversationId();
      if (!id) return Promise.resolve({ ok: false, code: "not_found" });
      return backend.alumni(id);
    },

    requestAlumnus(request) {
      const id = conversationId();
      if (!id) return Promise.resolve({ ok: false, code: "not_found" });
      return backend.requestAlumnus(id, request);
    },

    talk({ shareAnalysis, message }) {
      const { conversation, analysis } = latest.current;
      // The analysis can only go along when the student has seen it.
      const canShare = Boolean(conversation?.presented_at && analysis && analysis.points.length > 0);
      return backend.sendTalkRequest({
        conversationId: conversation?.id ?? null,
        shareAnalysis: shareAnalysis && canShare,
        message,
      });
    },

    // The team writes back in the language the student uses the website in. Not important
    // enough to bother the student when saving it fails.
    setLanguage(language) {
      const { student } = latest.current;
      if (userId && student?.consent_given_at && student.language !== language) {
        void backend.saveLanguage(userId, language).catch(() => {});
      }
    },

    clearError() {
      dispatch({ type: "errorCleared" });
    },

    takeDraft() {
      dispatch({ type: "draft", text: "" });
    },
  };
}
