// A Store that keeps everything in memory. Used by the tests and by the conversation test set,
// so a whole conversation can run without a database. It applies the same rules as the database
// where they matter: a message belongs to an existing conversation, an analysis version is used
// once, and the quote of every point must be word for word in one of the student's messages.

import type { Analysis } from "./analysis.ts";
import { hasContactDetails } from "./contact_details.ts";
import { analysisColumns, type Conversation, type Message, type Store, type Student, type TalkRequest } from "./store.ts";

export type MemoryStore = Store & {
  students: Student[];
  conversations: Conversation[];
  messages: Message[];
  analyses: Analysis[];
  talkRequests: TalkRequest[];
};

export function memoryStore(now: () => Date = () => new Date()): MemoryStore {
  const students: Student[] = [];
  const conversations: Conversation[] = [];
  const messages: Message[] = [];
  const analyses: Analysis[] = [];
  const talkRequests: TalkRequest[] = [];
  let nextId = 1;
  // Ids look like the database's (uuid-shaped) and count up, so tests can predict them.
  const newId = () => `00000000-0000-4000-8000-${String(nextId++).padStart(12, "0")}`;
  const stamp = () => now().toISOString();
  const copy = <Value>(value: Value): Value => structuredClone(value);
  const squeeze = (text: string) => text.replace(/\s+/g, " ");

  // The same checks as public.check_analysis() in the database.
  const checkAnalysis = (analysis: Pick<Analysis, "conversation_id" | "points">) => {
    analysis.points.forEach((point, index) => {
      const number = index + 1;
      if (point.text.trim() === "") throw new Error(`Refused: point ${number} has no sentence.`);
      if (point.quote.trim() === "") throw new Error(`Refused: point ${number} has no literal quote.`);
      if ([point.text, point.quote, point.corrected_text ?? ""].some(hasContactDetails)) {
        throw new Error(`Refused: point ${number} holds contact details.`);
      }
      if (point.source === "cv") return;
      const quoted = messages.find((message) =>
        message.id === point.message_id &&
        message.conversation_id === analysis.conversation_id &&
        message.role === "student" &&
        squeeze(message.text ?? "").includes(squeeze(point.quote))
      );
      if (!quoted) {
        throw new Error(`Refused: the quote of point ${number} is not word for word in the student's message.`);
      }
    });
  };

  const find = <Row extends { id: string }>(rows: Row[], id: string, what: string): Row => {
    const row = rows.find((candidate) => candidate.id === id);
    if (!row) throw new Error(`Expected one ${what}, got 0.`);
    return row;
  };

  return {
    students,
    conversations,
    messages,
    analyses,
    talkRequests,

    getStudent: (id) => Promise.resolve(copy(students.find((student) => student.id === id) ?? null)),

    createConversation(row) {
      if (!students.some((student) => student.id === row.student_id)) {
        return Promise.reject(new Error("Refused: the student does not exist."));
      }
      const conversation: Conversation = {
        id: newId(),
        ...row,
        step: 2,
        guide_turns: 0,
        presented_at: null,
        created_at: stamp(),
        ended_at: null,
      };
      conversations.push(conversation);
      return Promise.resolve(copy(conversation));
    },
    getConversation: (id) => Promise.resolve(copy(conversations.find((row) => row.id === id) ?? null)),
    updateConversation(id, changes) {
      return Promise.resolve(copy(Object.assign(find(conversations, id, "conversation"), changes)));
    },
    endOpenConversations(studentId, at) {
      for (const conversation of conversations) {
        if (conversation.student_id === studentId && conversation.ended_at === null) conversation.ended_at = at;
      }
      return Promise.resolve();
    },
    countConversationsSince(studentId, since) {
      return Promise.resolve(
        conversations.filter((row) => row.student_id === studentId && row.created_at > since).length,
      );
    },

    listMessages(conversationId) {
      return Promise.resolve(copy(messages.filter((message) => message.conversation_id === conversationId)));
    },
    addMessage(row) {
      if (!conversations.some((conversation) => conversation.id === row.conversation_id)) {
        return Promise.reject(new Error("Refused: the conversation does not exist."));
      }
      if (row.role === "student" && row.text === null) {
        return Promise.reject(new Error("Refused: a student message needs text."));
      }
      const { usage: _usage, model: _model, ...rest } = row;
      const message: Message = { id: newId(), seq: messages.length + 1, ...copy(rest), created_at: stamp() };
      messages.push(message);
      return Promise.resolve(copy(message));
    },
    countMessagesSince(studentId, role, since) {
      const own = new Set(conversations.filter((row) => row.student_id === studentId).map((row) => row.id));
      return Promise.resolve(
        messages.filter((message) =>
          own.has(message.conversation_id) && message.role === role && message.created_at > since
        ).length,
      );
    },

    latestAnalysis(conversationId) {
      const versions = analyses.filter((analysis) => analysis.conversation_id === conversationId);
      return Promise.resolve(copy(versions.sort((a, b) => b.version - a.version)[0] ?? null));
    },
    addAnalysis(row) {
      try {
        if (analyses.some((a) => a.conversation_id === row.conversation_id && a.version === row.version)) {
          throw new Error("Refused: this analysis version already exists.");
        }
        checkAnalysis(row);
      } catch (error) {
        return Promise.reject(error);
      }
      const analysis: Analysis = { ...copy(analysisColumns(row)), id: newId(), created_at: stamp() };
      analyses.push(analysis);
      return Promise.resolve(copy(analysis));
    },
    confirmAnalysis(id, at) {
      return Promise.resolve(copy(Object.assign(find(analyses, id, "analysis"), { confirmed_at: at })));
    },

    addTalkRequest(row) {
      const request: TalkRequest = { id: newId(), ...row, created_at: stamp(), delivered_at: null, error: null };
      talkRequests.push(request);
      return Promise.resolve(copy(request));
    },
    updateTalkRequest(id, changes) {
      Object.assign(find(talkRequests, id, "talk request"), changes);
      return Promise.resolve();
    },
    countTalkRequestsSince(studentId, since) {
      return Promise.resolve(
        talkRequests.filter((row) => row.student_id === studentId && row.created_at > since).length,
      );
    },
  };
}
