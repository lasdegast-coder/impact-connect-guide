// Everything the chat and talk-request functions read from and write to the database, as one
// list of operations (`Store`). `databaseStore` does them through the Supabase Data API with the
// project's secret key. `memoryStore` (memory_store.ts) does them in memory for tests and for
// the conversation test set.
//
// The secret key skips row level security, so the functions themselves make sure a student only
// reaches their own rows: every conversation that is looked up is checked against the student
// who is signed in (see chat/handler.ts).

import type { Analysis, AnalysisDraft, Route } from "./analysis.ts";
import type { ModelBlock, ModelUsage } from "./claude.ts";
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
// call. note: something the website tells the guide.
export type MessageRole = "student" | "guide" | "tool_result" | "note";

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
  addAnalysis(row: NewAnalysis): Promise<Analysis>;
  confirmAnalysis(id: string, at: string): Promise<Analysis>;

  addTalkRequest(row: NewTalkRequest): Promise<TalkRequest>;
  updateTalkRequest(id: string, changes: Partial<Pick<TalkRequest, "delivered_at" | "error">>): Promise<void>;
  countTalkRequestsSince(studentId: string, since: string): Promise<number>;
}

const CONVERSATION_COLUMNS = "id,student_id,route,language,step,guide_turns,presented_at,created_at,ended_at";
const MESSAGE_COLUMNS = "id,seq,conversation_id,role,text,blocks,step,created_at";
const ANALYSIS_COLUMNS =
  "id,conversation_id,version,route,points,practical_constraints,avoid,open_questions,written_by,confirmed_at,created_at";
const TALK_REQUEST_COLUMNS =
  "id,student_id,conversation_id,analysis_id,analysis_shared,message,created_at,delivered_at,error";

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
  };
}
