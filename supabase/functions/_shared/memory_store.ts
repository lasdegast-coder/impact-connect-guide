// A Store that keeps everything in memory. Used by the tests and by the conversation test set,
// so a whole conversation can run without a database. It applies the same rules as the database
// where they matter: a message belongs to an existing conversation, an analysis version is used
// once, and the quote of every point must be word for word in one of the student's messages.

import type { Analysis } from "./analysis.ts";
import { hasContactDetails } from "./contact_details.ts";
import type { Programme } from "./recommendations.ts";
import {
  type AlumniRequest,
  type Alumnus,
  type CardExtras,
  analysisColumns,
  type Conversation,
  type Message,
  type SavedBatch,
  type Store,
  type Student,
  type TalkRequest,
} from "./store.ts";

export type MemoryStore = Store & {
  students: Student[];
  conversations: Conversation[];
  messages: Message[];
  analyses: Analysis[];
  talkRequests: TalkRequest[];
  alumni: Alumnus[];
  alumniRequests: AlumniRequest[];
  programmes: Programme[];
  extras: CardExtras;
  batches: SavedBatch[];
};

export function memoryStore(now: () => Date = () => new Date()): MemoryStore {
  const students: Student[] = [];
  const conversations: Conversation[] = [];
  const messages: Message[] = [];
  const analyses: Analysis[] = [];
  const talkRequests: TalkRequest[] = [];
  const alumni: Alumnus[] = [];
  const alumniRequests: AlumniRequest[] = [];
  const programmes: Programme[] = [];
  const extras: CardExtras = { translations: [], logos: [], savedBy: [] };
  const batches: SavedBatch[] = [];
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
      if (point.source !== "message") throw new Error(`Refused: point ${number} does not rest on a message of the student.`);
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
    alumni,
    alumniRequests,
    programmes,
    extras,
    batches,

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
      if ((row.role === "student" || row.role === "cv") && row.text === null) {
        return Promise.reject(new Error("Refused: this message needs text."));
      }
      // The same as the unique index messages_one_cv_per_conversation: a CV is read once.
      if (row.role === "cv" && messages.some((message) => message.conversation_id === row.conversation_id && message.role === "cv")) {
        return Promise.reject(new Error("Refused: this conversation already has a CV."));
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
    getAnalysis: (id) => Promise.resolve(copy(analyses.find((analysis) => analysis.id === id) ?? null)),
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

    listAlumni: () => Promise.resolve(copy(alumni)),
    listAlumniRequests: (studentId) => Promise.resolve(copy(alumniRequests.filter((row) => row.student_id === studentId))),
    // The same rules as the alumni_requests table: an alumnus who is in the guide, a question,
    // and one request per student and alumnus.
    addAlumniRequest(row) {
      if (!alumni.some((alumnus) => alumnus.id === row.alumnus_id)) {
        return Promise.reject(new Error("Refused: the alumnus does not exist."));
      }
      if (row.question.trim() === "" || row.question.length > 1000) {
        return Promise.reject(new Error("Refused: a request needs a question of at most 1000 characters."));
      }
      if (alumniRequests.some((other) => other.student_id === row.student_id && other.alumnus_id === row.alumnus_id)) {
        return Promise.reject(new Error("Refused: this student already asked this alumnus."));
      }
      const request: AlumniRequest = { id: newId(), ...row, created_at: stamp(), delivered_at: null, error: null };
      alumniRequests.push(request);
      return Promise.resolve(copy(request));
    },
    updateAlumniRequest(id, changes) {
      Object.assign(find(alumniRequests, id, "alumni request"), changes);
      return Promise.resolve();
    },
    countAlumniRequestsSince(studentId, since) {
      return Promise.resolve(
        alumniRequests.filter((row) => row.student_id === studentId && row.created_at > since).length,
      );
    },

    listProgrammes: (ids) => Promise.resolve(copy(programmes.filter((programme) => !ids || ids.includes(programme.id)))),
    listCardExtras: (ids) =>
      Promise.resolve(copy({
        translations: extras.translations.filter((row) => ids.includes(row.programme_id)),
        logos: extras.logos.filter((row) => ids.includes(row.programme_id)),
        savedBy: extras.savedBy.filter((row) => ids.includes(row.programme_id)),
      })),
    listBatches(conversationId) {
      return Promise.resolve(copy(batches.filter((batch) => batch.conversation_id === conversationId)));
    },
    // The same checks as public.save_recommendations() and public.check_recommendation() in the database.
    saveBatch(row, cards) {
      try {
        const own = batches.filter((batch) => batch.conversation_id === row.conversation_id);
        if (!conversations.some((conversation) => conversation.id === row.conversation_id)) {
          throw new Error("Refused: the conversation does not exist.");
        }
        if (own.some((batch) => batch.batch_number === row.batch_number)) {
          throw new Error("Refused: this batch number already exists.");
        }
        const analysis = analyses.find((candidate) => candidate.id === row.analysis_id);
        if (!analysis) throw new Error("Refused: a batch needs the analysis it was made from.");
        const shown = new Set(own.flatMap((batch) => batch.cards.map((card) => card.programme_id)));
        cards.forEach((card, index) => {
          const number = index + 1;
          if (!programmes.some((programme) => programme.id === card.programme_id)) {
            throw new Error(`Refused: the programme of card ${number} does not exist.`);
          }
          if (shown.has(card.programme_id)) throw new Error(`Refused: card ${number} was shown before.`);
          shown.add(card.programme_id);
          if (card.why.length === 0) throw new Error(`Refused: card ${number} needs at least one why-line.`);
          for (const line of card.why) {
            if (line.text.trim() === "") throw new Error(`Refused: a why-line of card ${number} has no sentence.`);
            if (hasContactDetails(line.text)) throw new Error(`Refused: a why-line of card ${number} holds contact details.`);
            if (!analysis.points.some((point) => point.id === line.point_id)) {
              throw new Error(`Refused: a why-line of card ${number} does not rest on a point of the analysis.`);
            }
          }
        });
      } catch (error) {
        return Promise.reject(error);
      }
      const { usage: _usage, model: _model, ...rest } = row;
      const batch: SavedBatch = {
        ...copy(rest),
        id: newId(),
        created_at: stamp(),
        cards: cards.map((card, index) => ({ id: newId(), ...copy(card), position: index + 1, reaction: null })),
      };
      batches.push(batch);
      return Promise.resolve(copy(batch));
    },
    setReaction(conversationId, cardId, reaction, _at) {
      const card = batches
        .filter((batch) => batch.conversation_id === conversationId)
        .flatMap((batch) => batch.cards)
        .find((candidate) => candidate.id === cardId);
      if (!card) return Promise.resolve(null);
      card.reaction = reaction;
      if (reaction !== "dislike") card.dislike_reason = null;
      return Promise.resolve(copy(card));
    },
    setDislikeReason(conversationId, cardId, reason) {
      const card = batches
        .filter((batch) => batch.conversation_id === conversationId)
        .flatMap((batch) => batch.cards)
        .find((candidate) => candidate.id === cardId && candidate.reaction === "dislike");
      if (!card) return Promise.resolve(null);
      card.dislike_reason = reason;
      return Promise.resolve(copy(card));
    },
    countBatchesSince(studentId, since) {
      const own = new Set(conversations.filter((row) => row.student_id === studentId).map((row) => row.id));
      return Promise.resolve(
        batches.filter((batch) => own.has(batch.conversation_id) && batch.created_at > since).length,
      );
    },
  };
}
