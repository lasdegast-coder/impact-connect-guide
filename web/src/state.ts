// Everything the screens show about the conversation, and how it changes. Each change is one
// named action, so the tests can walk through a conversation without a browser or a server.

import { type Analysis, type ChatMessage, type Conversation, type GuideResult, messageKept, type Progress, type Student } from "./guide";
import type { PrivacyChoices } from "./privacy";

export type ShownMessage = ChatMessage & { pending?: boolean }; // pending: sent, not yet confirmed by the server

export type GuideState = {
  status: "loading" | "ready" | "unavailable";
  student: Student | null;
  conversation: Conversation | null; // the open conversation, if there is one
  messages: ShownMessage[];
  analysis: Analysis | null;
  writing: string | null; // the guide's message while it is being written, null when it isn't writing
  busy: boolean; // a request is under way
  error: string | null; // the code of what went wrong (guide.ts turns it into a friendly text)
  draft: string; // a message that couldn't be sent, to put back in the message box
  resumed: boolean; // the student came back to a conversation from an earlier visit
  reaction: string | null; // what the guide said right after the student confirmed the analysis
};

export const initialState: GuideState = {
  status: "loading",
  student: null,
  conversation: null,
  messages: [],
  analysis: null,
  writing: null,
  busy: false,
  error: null,
  draft: "",
  resumed: false,
  reaction: null,
};

export type GuideAction =
  // What the database holds for this student, read when the page opens (and before a retry).
  | { type: "loaded"; student: Student | null; conversation: Conversation | null; messages: ChatMessage[]; analysis: Analysis | null; resumed: boolean }
  | { type: "unavailable" } // the database or the functions can't be reached
  | { type: "consented"; at: string; choices: PrivacyChoices }
  | { type: "privacy"; changes: Partial<PrivacyChoices> } // a choice changed in the settings
  // A request to the guide starts. `studentText` is the message the student just sent. `writing`
  // says whether an answer in text is expected.
  | { type: "asking"; studentText?: string; writing: boolean }
  | { type: "progress"; progress: Progress }
  | { type: "answered"; result: GuideResult }
  | { type: "failed"; code: string }
  | { type: "draft"; text: string }
  | { type: "reaction"; text: string | null }
  | { type: "errorCleared" }
  | { type: "signedOut" };

let counter = 0;
const localId = (kind: string) => `${kind}-${++counter}`;

export function reduce(state: GuideState, action: GuideAction): GuideState {
  switch (action.type) {
    case "loaded":
      return {
        ...state,
        status: "ready",
        student: action.student,
        conversation: action.conversation,
        messages: action.messages,
        analysis: action.analysis,
        resumed: action.resumed,
        writing: null,
        busy: false,
      };

    case "unavailable":
      return { ...initialState, status: "unavailable" };

    case "signedOut":
      return initialState;

    case "consented":
      return state.student ? { ...state, student: { ...state.student, ...action.choices, consent_given_at: action.at }, error: null } : state;

    case "privacy":
      return state.student ? { ...state, student: { ...state.student, ...action.changes } } : state;

    case "asking":
      return {
        ...state,
        busy: true,
        error: null,
        draft: "",
        reaction: action.studentText === undefined ? state.reaction : null,
        writing: action.writing ? "" : null,
        messages: action.studentText === undefined
          ? state.messages
          : [...state.messages, { id: localId("student"), role: "student", text: action.studentText, pending: true }],
      };

    case "progress": {
      const { progress } = action;
      if (progress.type === "text") return { ...state, writing: (state.writing ?? "") + progress.delta };
      if (progress.type === "reset") return { ...state, writing: "" };
      if (progress.type === "cv") {
        return { ...state, messages: [...state.messages, { id: localId("cv"), role: "cv", text: progress.topics.join("\n") }] };
      }
      // A new conversation was opened: the earlier one is closed, so its messages go.
      if (state.conversation?.id === progress.conversation.id) return { ...state, conversation: progress.conversation };
      return {
        ...state,
        conversation: progress.conversation,
        messages: [],
        analysis: null,
        resumed: false,
        reaction: null,
      };
    }

    case "answered": {
      const { result } = action;
      const conversation = result.conversation ?? state.conversation;
      if (!result.ok) {
        // After a refusal (a limit, a message that is too long) the message was not saved: take
        // it out of the conversation and give it back to the message box. After a failure of
        // Claude it was saved, so it stays.
        const refused = messageKept(result.code) ? [] : state.messages.filter((message) => message.pending);
        return {
          ...state,
          conversation,
          busy: false,
          writing: null,
          error: result.code,
          draft: refused.map((message) => message.text).join("\n") || state.draft,
          messages: refused.length > 0 ? state.messages.filter((message) => !message.pending) : state.messages,
        };
      }
      const messages: ShownMessage[] = state.messages.map((message) => message.pending ? { ...message, pending: false } : message);
      if (result.text) messages.push({ id: localId("guide"), role: "guide", text: result.text });
      return {
        ...state,
        conversation,
        messages,
        analysis: result.analysis !== undefined ? result.analysis : state.analysis,
        busy: false,
        writing: null,
        error: null,
        resumed: false,
      };
    }

    case "failed":
      return { ...state, busy: false, writing: null, error: action.code };

    case "draft":
      return { ...state, draft: action.text };

    case "reaction":
      return { ...state, reaction: action.text };

    case "errorCleared":
      return { ...state, error: null };
  }
}

// The last thing the guide said (shown above the analysis and on the choice screen).
export function lastGuideText(state: GuideState): string | null {
  for (let index = state.messages.length - 1; index >= 0; index--) {
    if (state.messages[index].role === "guide") return state.messages[index].text;
  }
  return null;
}

// True when the last message is the student's, or the list from their CV, and the guide hasn't
// answered it.
export function waitsForGuide(messages: ShownMessage[]): boolean {
  return messages.length === 0 || messages[messages.length - 1].role !== "guide";
}

// Whether the student already shared a CV in this conversation. One CV per conversation.
export function cvShared(messages: ShownMessage[]): boolean {
  return messages.some((message) => message.role === "cv");
}
