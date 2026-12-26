// Everything the chat, talk-request and recommend functions read from and write to the database,
// as one list of operations (`Store`). `databaseStore` does them through the Supabase Data API
// with the project's secret key. `memoryStore` (memory_store.ts) does them in memory for tests and for
// the conversation test set.
//
// The secret key skips row level security, so the functions themselves make sure a student only
// reaches their own rows: every conversation that is looked up is checked against the student
// who is signed in (see chat/handler.ts).

import type { Analysis, AnalysisDraft, Route } from "./analysis.ts";
import type { ModelBlock, ModelUsage } from "./claude.ts";
import { type ChosenCard, type FilterName, type Filters, type Programme, PROGRAMME_COLUMNS, type Why } from "./recommendations.ts";
import { readSecretKey } from "../sync/store.ts";

export type Language = "nl" | "en";

export type Student = {
  id: string;
  email: string;
  language: Language;
  consent_given_at: string | null;
};

export type Conversation = {
  id: string;
  student_id: string;
  route: Route;
  language: Language;
  step: number; // 2 to 9, the nine-step flow
  guide_turns: number;
  presented_at: string | null;
  created_at: string;
  ended_at: string | null;
};

// student: typed by the student. guide: written by Claude. tool_result: the answer to a tool
// call. note: something the website tells the guide. cv: what was noted from a CV the student
// shared, to ask about (chat/cv.ts). It is never an answer and never quoted.
export type MessageRole = "student" | "guide" | "tool_result" | "note" | "cv";

export type Message = {
  id: string;
  seq: number;
  conversation_id: string;
  role: MessageRole;
  text: string | null;
  blocks: ModelBlock[];
  step: number;
  created_at: string;
};

export type NewMessage = {
  conversation_id: string;
  role: MessageRole;
  text: string | null;
  blocks: ModelBlock[];
  step: number;
  model?: string;
  usage?: ModelUsage;
};

export type NewAnalysis = AnalysisDraft & {
  conversation_id: string;
  version: number;
  route: Route;
  written_by: "guide" | "student";
  confirmed_at: string | null;
};

// Exactly the columns of a new analysis row, whatever else the given object carries.
export function analysisColumns(row: NewAnalysis): NewAnalysis {
  return {
    conversation_id: row.conversation_id,
    version: row.version,
    route: row.route,
    points: row.points,
    practical_constraints: row.practical_constraints,
    avoid: row.avoid,
    open_questions: row.open_questions,
    written_by: row.written_by,
    confirmed_at: row.confirmed_at,
  };
}

export type TalkRequest = {
  id: string;
  student_id: string;
  conversation_id: string | null;
  analysis_id: string | null;
  analysis_shared: boolean;
  message: string | null;
  created_at: string;
  delivered_at: string | null;
  error: string | null;
};

export type NewTalkRequest = Pick<
  TalkRequest,
  "student_id" | "conversation_id" | "analysis_id" | "analysis_shared" | "message"
>;

// An alumnus who gave permission to be in the guide. The app holds no phone number or email
// address of them: those never leave the team's own sheet.
export type Alumnus = {
  id: string;
  full_name: string;
  bachelor: string | null;
  master: string | null;
  current_occupation: string | null;
  previous_occupation: string | null;
  fields_of_interest: string | null; // free text, as the alumnus wrote it
  linkedin_url: string | null;
};

// A student's request for a conversation with an alumnus (step 8).
export type AlumniRequest = {
  id: string;
  student_id: string;
  alumnus_id: string;
  conversation_id: string | null;
  programme_id: string | null; // the card it came from
  field: string; // the field the student found the alumnus under
  question: string;
  created_at: string;
  delivered_at: string | null;
  error: string | null;
};

export type NewAlumniRequest = Pick<
  AlumniRequest,
  "student_id" | "alumnus_id" | "conversation_id" | "programme_id" | "field" | "question"
>;

// The hard filters of one batch, with how many programmes each filter took out.
// `seen` is only there from the second batch of cards on: how many of the programmes that passed
// the filters the student had already been shown.
export type BatchFilters = Filters & { removed: Record<FilterName, number>; seen?: number };

// A programme's free text in the other language (public.programme_translations), where its
// logo is kept in the bucket "logos" (public.programme_logos), and how many students have it on
// their tracker (public.programme_save_counts(), which only gives numbers of five and up).
export type ProgrammeTranslation = { programme_id: string; language: Language; texts: Record<string, unknown> };
export type CardExtras = {
  translations: ProgrammeTranslation[];
  logos: { programme_id: string; path: string }[];
  savedBy: { programme_id: string; students: number }[];
};

// What a student can say about a card.
export type Reaction = "like" | "dislike";

export type SavedCard = {
  id: string;
  programme_id: string;
  position: number; // the order on the screen, best fit first
  why: Why[];
  reaction: Reaction | null; // empty until the student answers
  dislike_reason?: string | null; // why it was not for them, in their own words: only on a dislike
};

// One time the student asked for cards. A batch without cards means: nothing passed the filters.
export type SavedBatch = {
  id: string;
  conversation_id: string;
  analysis_id: string | null; // the confirmed analysis it was made from
  batch_number: number;
  filters: BatchFilters;
  total: number; // programmes in the database at that moment
  candidates: number; // programmes that passed the hard filters
  created_at: string;
  cards: SavedCard[];
};

export type NewBatch = Pick<SavedBatch, "conversation_id" | "batch_number" | "filters" | "total" | "candidates"> & {
  analysis_id: string;
  model: string | null;
  usage: ModelUsage | null;
};

export interface Store {
  getStudent(id: string): Promise<Student | null>;

  createConversation(row: { student_id: string; route: Route; language: Language }): Promise<Conversation>;
  getConversation(id: string): Promise<Conversation | null>;
  updateConversation(
    id: string,
    changes: Partial<Pick<Conversation, "step" | "guide_turns" | "presented_at" | "ended_at" | "language">>,
  ): Promise<Conversation>;
  // Closes the student's earlier conversations when they start a new one.
  endOpenConversations(studentId: string, at: string): Promise<void>;
  countConversationsSince(studentId: string, since: string): Promise<number>;

  listMessages(conversationId: string): Promise<Message[]>; // in the order they were written
  addMessage(row: NewMessage): Promise<Message>;
  countMessagesSince(studentId: string, role: MessageRole, since: string): Promise<number>;

  latestAnalysis(conversationId: string): Promise<Analysis | null>;
  getAnalysis(id: string): Promise<Analysis | null>; // one version, for the cards that were made from it
  addAnalysis(row: NewAnalysis): Promise<Analysis>;
  confirmAnalysis(id: string, at: string): Promise<Analysis>;

  addTalkRequest(row: NewTalkRequest): Promise<TalkRequest>;
  updateTalkRequest(id: string, changes: Partial<Pick<TalkRequest, "delivered_at" | "error">>): Promise<void>;
  countTalkRequestsSince(studentId: string, since: string): Promise<number>;

  listAlumni(): Promise<Alumnus[]>; // everyone who gave permission
  listAlumniRequests(studentId: string): Promise<AlumniRequest[]>;
  // One request per student and alumnus: the database refuses a second one.
  addAlumniRequest(row: NewAlumniRequest): Promise<AlumniRequest>;
  updateAlumniRequest(
    id: string,
    changes: Partial<Pick<AlumniRequest, "conversation_id" | "programme_id" | "field" | "question" | "delivered_at" | "error">>,
  ): Promise<void>;
  countAlumniRequestsSince(studentId: string, since: string): Promise<number>;

  listProgrammes(ids?: string[]): Promise<Programme[]>; // all of them, or only the ones with these ids
  // For the cards: each programme's translation and logo, made at the sync. Not every programme has them.
  listCardExtras(ids: string[]): Promise<CardExtras>;
  listBatches(conversationId: string): Promise<SavedBatch[]>; // with their cards, in order
  // Saves a batch and its cards together or not at all. The database checks the why-lines again.
  saveBatch(batch: NewBatch, cards: ChosenCard[]): Promise<SavedBatch>;
  // A like or dislike on a card of this conversation, or null to take it back. Gives null when
  // the conversation has no such card.
  setReaction(conversationId: string, cardId: string, reaction: Reaction | null, at: string): Promise<SavedCard | null>;
  // Why a disliked card was not for the student, or null to take it away. Gives null when the
  // conversation has no such card, or when the card is not a dislike.
  setDislikeReason(conversationId: string, cardId: string, reason: string | null): Promise<SavedCard | null>;
  countBatchesSince(studentId: string, since: string): Promise<number>;
}

const CONVERSATION_COLUMNS = "id,student_id,route,language,step,guide_turns,presented_at,created_at,ended_at";
const MESSAGE_COLUMNS = "id,seq,conversation_id,role,text,blocks,step,created_at";
const ANALYSIS_COLUMNS =
  "id,conversation_id,version,route,points,practical_constraints,avoid,open_questions,written_by,confirmed_at,created_at";
const TALK_REQUEST_COLUMNS =
  "id,student_id,conversation_id,analysis_id,analysis_shared,message,created_at,delivered_at,error";
const ALUMNUS_COLUMNS = "id,full_name,bachelor,master,current_occupation,previous_occupation,fields_of_interest,linkedin_url";
const ALUMNI_REQUEST_COLUMNS =
  "id,student_id,alumnus_id,conversation_id,programme_id,field,question,created_at,delivered_at,error";
const BATCH_COLUMNS = "id,conversation_id,analysis_id,batch_number,filters,total,candidates,created_at";
const CARD_COLUMNS = "id,batch_id,programme_id,position,why,reaction,dislike_reason";

// Supabase gives every server function SUPABASE_URL and SUPABASE_SECRET_KEYS automatically.
export function databaseStore(
  supabaseUrl: string | undefined,
  secretKeys: string | undefined,
  fetchFn: typeof fetch = fetch,
): Store {
  // Sends one request to the Data API and returns the rows it answers with.
  async function call<Row>(
    method: "GET" | "POST" | "PATCH",
    table: string,
    query: Record<string, string>,
    body?: unknown,
    extraHeaders: Record<string, string> = {},
  ): Promise<{ rows: Row[]; total: number | null }> {
    if (!supabaseUrl) throw new Error("SUPABASE_URL is missing.");
    const response = await fetchFn(`${supabaseUrl}/rest/v1/${table}?${new URLSearchParams(query)}`, {
      method,
      headers: {
        // Secret keys go in the apikey header only (not in Authorization).
        "apikey": readSecretKey(secretKeys),
        "Content-Type": "application/json",
        "Prefer": "return=representation",
        ...extraHeaders,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const answer = await response.json().catch(() => null);
    if (!response.ok) {
      // The database's own message ("Refused: ...") says which rule was broken, without the data.
      const reason = [answer?.message, answer?.hint].filter(Boolean).join(" ");
      throw new Error(reason || `The database answered with status ${response.status}.`);
    }
    // With a count request the total comes after the slash, as in "0-0/57" or "*/0".
    const total = Number(response.headers.get("Content-Range")?.split("/")[1]);
    return { rows: Array.isArray(answer) ? answer : [], total: Number.isFinite(total) ? total : null };
  }

  async function count(table: string, query: Record<string, string>): Promise<number> {
    const { total } = await call(
      "GET",
      table,
      { select: "id", limit: "1", ...query },
      undefined,
      { "Prefer": "count=exact" },
    );
    if (total === null) throw new Error("The database did not return a count.");
    return total;
  }

  async function one<Row>(result: Promise<{ rows: Row[] }>, what: string): Promise<Row> {
    const { rows } = await result;
    if (rows.length !== 1) throw new Error(`Expected one ${what}, got ${rows.length}.`);
    return rows[0];
  }

  return {
    async getStudent(id) {
      const { rows } = await call<Student>("GET", "students", {
        select: "id,email,language,consent_given_at",
        id: `eq.${id}`,
      });
      return rows[0] ?? null;
    },

    createConversation(row) {
      return one(call<Conversation>("POST", "conversations", { select: CONVERSATION_COLUMNS }, row), "conversation");
    },
    async getConversation(id) {
      const { rows } = await call<Conversation>("GET", "conversations", {
        select: CONVERSATION_COLUMNS,
        id: `eq.${id}`,
      });
      return rows[0] ?? null;
    },
    updateConversation(id, changes) {
      return one(
        call<Conversation>("PATCH", "conversations", { select: CONVERSATION_COLUMNS, id: `eq.${id}` }, changes),
        "conversation",
      );
    },
    async endOpenConversations(studentId, at) {
      await call("PATCH", "conversations", { student_id: `eq.${studentId}`, ended_at: "is.null" }, { ended_at: at }, {
        "Prefer": "return=minimal",
      });
    },
    countConversationsSince(studentId, since) {
      return count("conversations", { student_id: `eq.${studentId}`, created_at: `gt.${since}` });
    },

    async listMessages(conversationId) {
      const { rows } = await call<Message>("GET", "messages", {
        select: MESSAGE_COLUMNS,
        conversation_id: `eq.${conversationId}`,
        order: "seq.asc",
      });
      return rows;
    },
    addMessage(row) {
      const { usage, ...rest } = row;
      return one(call<Message>("POST", "messages", { select: MESSAGE_COLUMNS }, { ...rest, ...usage }), "message");
    },
    countMessagesSince(studentId, role, since) {
      return count("messages", { student_id: `eq.${studentId}`, role: `eq.${role}`, created_at: `gt.${since}` });
    },

    async latestAnalysis(conversationId) {
      const { rows } = await call<Analysis>("GET", "analyses", {
        select: ANALYSIS_COLUMNS,
        conversation_id: `eq.${conversationId}`,
        order: "version.desc",
        limit: "1",
      });
      return rows[0] ?? null;
    },
    async getAnalysis(id) {
      const { rows } = await call<Analysis>("GET", "analyses", { select: ANALYSIS_COLUMNS, id: `eq.${id}`, limit: "1" });
      return rows[0] ?? null;
    },
    addAnalysis(row) {
      return one(call<Analysis>("POST", "analyses", { select: ANALYSIS_COLUMNS }, analysisColumns(row)), "analysis");
    },
    confirmAnalysis(id, at) {
      return one(
        call<Analysis>("PATCH", "analyses", { select: ANALYSIS_COLUMNS, id: `eq.${id}` }, { confirmed_at: at }),
        "analysis",
      );
    },

    addTalkRequest(row) {
      return one(call<TalkRequest>("POST", "talk_requests", { select: TALK_REQUEST_COLUMNS }, row), "talk request");
    },
    async updateTalkRequest(id, changes) {
      await call("PATCH", "talk_requests", { id: `eq.${id}` }, changes, { "Prefer": "return=minimal" });
    },
    countTalkRequestsSince(studentId, since) {
      return count("talk_requests", { student_id: `eq.${studentId}`, created_at: `gt.${since}` });
    },

    async listAlumni() {
      const { rows } = await call<Alumnus>("GET", "alumni", { select: ALUMNUS_COLUMNS, order: "id.asc" });
      return rows;
    },
    async listAlumniRequests(studentId) {
      const { rows } = await call<AlumniRequest>("GET", "alumni_requests", {
        select: ALUMNI_REQUEST_COLUMNS,
        student_id: `eq.${studentId}`,
        order: "created_at.asc",
      });
      return rows;
    },
    addAlumniRequest(row) {
      return one(
        call<AlumniRequest>("POST", "alumni_requests", { select: ALUMNI_REQUEST_COLUMNS }, row),
        "alumni request",
      );
    },
    async updateAlumniRequest(id, changes) {
      await call("PATCH", "alumni_requests", { id: `eq.${id}` }, changes, { "Prefer": "return=minimal" });
    },
    countAlumniRequestsSince(studentId, since) {
      return count("alumni_requests", { student_id: `eq.${studentId}`, created_at: `gt.${since}` });
    },

    async listProgrammes(ids) {
      if (ids && ids.length === 0) return [];
      const { rows } = await call<Programme>("GET", "programmes", {
        select: PROGRAMME_COLUMNS,
        order: "id.asc",
        ...(ids ? { id: `in.(${ids.map((id) => `"${id.replace(/["\\]/g, "")}"`).join(",")})` } : {}),
      });
      return rows;
    },
    async listCardExtras(ids) {
      if (ids.length === 0) return { translations: [], logos: [], savedBy: [] };
      const unique = [...new Set(ids)];
      const filter = { programme_id: `in.(${unique.map((id) => `"${id.replace(/["\\]/g, "")}"`).join(",")})` };
      const [translations, logos, savedBy] = await Promise.all([
        call<ProgrammeTranslation>("GET", "programme_translations", { select: "programme_id,language,texts", ...filter }),
        call<{ programme_id: string; path: string }>("GET", "programme_logos", { select: "programme_id,path", path: "not.is.null", ...filter }),
        // The counts are extra: when they can't be read, the cards still come, without them.
        call<{ programme_id: string; students: number }>("POST", "rpc/programme_save_counts", {}, { programme_ids: unique })
          .catch(() => ({ rows: [] })),
      ]);
      return { translations: translations.rows, logos: logos.rows, savedBy: savedBy.rows };
    },
    listBatches,
    async saveBatch(batch, cards) {
      const { usage, ...rest } = batch;
      // public.save_recommendations() saves the batch and its cards in one transaction.
      await call("POST", "rpc/save_recommendations", {}, {
        batch: { ...rest, ...usage },
        cards: cards.map((card, index) => ({ programme_id: card.programme_id, position: index + 1, why: card.why })),
      });
      const saved = (await listBatches(batch.conversation_id)).find((row) => row.batch_number === batch.batch_number);
      if (!saved) throw new Error("The batch was saved but could not be read back.");
      return saved;
    },
    async setReaction(conversationId, cardId, reaction, at) {
      // The database keeps the moment next to the answer, and both are empty when it is taken back.
      const { rows } = await call<SavedCard & { batch_id: string }>(
        "PATCH",
        "recommendations",
        { select: CARD_COLUMNS, id: `eq.${cardId}`, conversation_id: `eq.${conversationId}` },
        // A reason belongs to a dislike only (the database checks that too).
        { reaction, reacted_at: reaction === null ? null : at, ...(reaction === "dislike" ? {} : { dislike_reason: null }) },
      );
      if (!rows[0]) return null;
      const { batch_id: _batch, ...card } = rows[0];
      return card;
    },
    async setDislikeReason(conversationId, cardId, reason) {
      const { rows } = await call<SavedCard & { batch_id: string }>(
        "PATCH",
        "recommendations",
        { select: CARD_COLUMNS, id: `eq.${cardId}`, conversation_id: `eq.${conversationId}`, reaction: "eq.dislike" },
        { dislike_reason: reason },
      );
      if (!rows[0]) return null;
      const { batch_id: _batch, ...card } = rows[0];
      return card;
    },
    countBatchesSince(studentId, since) {
      return count("recommendation_batches", { student_id: `eq.${studentId}`, created_at: `gt.${since}` });
    },
  };

  async function listBatches(conversationId: string): Promise<SavedBatch[]> {
    const [batches, cards] = await Promise.all([
      call<Omit<SavedBatch, "cards">>("GET", "recommendation_batches", {
        select: BATCH_COLUMNS,
        conversation_id: `eq.${conversationId}`,
        order: "batch_number.asc",
      }),
      call<SavedCard & { batch_id: string }>("GET", "recommendations", {
        select: CARD_COLUMNS,
        conversation_id: `eq.${conversationId}`,
        order: "position.asc",
      }),
    ]);
    return batches.rows.map((batch) => ({
      ...batch,
      cards: cards.rows.filter((card) => card.batch_id === batch.id).map(({ batch_id: _batch, ...card }) => card),
    }));
  }
}
