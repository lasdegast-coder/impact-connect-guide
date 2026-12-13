// Helpers for the chat tests: a scripted model in place of Claude, and a ready-made student.

import type { UpdateInput } from "../_shared/analysis.ts";
import { type CallModel, type ModelBlock, ModelError, type ModelRequest } from "../_shared/claude.ts";
import { type MemoryStore, memoryStore } from "../_shared/memory_store.ts";
import { type ChatDependencies, handleChat } from "./handler.ts";

export const STUDENT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const OTHER_STUDENT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

// One answer of the scripted model: text, a tool call, both, or an error.
export type Scripted = {
  text?: string;
  tool?: Partial<UpdateInput>;
  rawTool?: unknown; // a tool call exactly as given, to test broken input
  stopReason?: string;
  error?: ModelError;
  json?: unknown; // for the request that reads a CV
};

export const USAGE = { input_tokens: 100, output_tokens: 20, cache_read_tokens: 900, cache_write_tokens: 50, cost_usd: 0.00123 };

export function scriptedModel(script: Scripted[]): { callModel: CallModel; requests: ModelRequest[] } {
  const requests: ModelRequest[] = [];
  let toolCalls = 0;
  const callModel: CallModel = (request) => {
    // Keep a copy: the conversation grows after this call.
    requests.push({ ...request, messages: structuredClone(request.messages) });
    const next = script.shift();
    if (!next) return Promise.reject(new Error("The scripted model has no answer left."));
    if (next.error) return Promise.reject(next.error);
    const blocks: ModelBlock[] = [{ type: "thinking", thinking: "", signature: `signature-${requests.length}` }];
    const text = next.json !== undefined ? JSON.stringify(next.json) : next.text;
    if (text !== undefined) {
      const half = Math.ceil(text.length / 2);
      request.onText?.(text.slice(0, half));
      request.onText?.(text.slice(half));
      blocks.push({ type: "text", text });
    }
    const hasTool = next.tool !== undefined || next.rawTool !== undefined;
    if (hasTool) {
      toolCalls += 1;
      blocks.push({
        type: "tool_use",
        id: `toolu_${toolCalls}`,
        name: "update_analysis",
        input: next.rawTool ?? {
          add_points: [],
          replace_points: [],
          remove_point_ids: [],
          practical: null,
          open_questions: null,
          present: false,
          student_wants_it_now: false,
          ...next.tool,
        },
      });
    }
    return Promise.resolve({
      model: "scripted-model",
      blocks,
      stopReason: next.stopReason ?? (hasTool ? "tool_use" : "end_turn"),
      usage: USAGE,
    });
  };
  return { callModel, requests };
}

export type World = {
  store: MemoryStore;
  dependencies: ChatDependencies;
  requests: ModelRequest[];
  clock: { now: Date };
  // Sends one action to the chat function and reads the answer, stream or JSON.
  send(body: Record<string, unknown>, as?: string | null): Promise<Answer>;
};

export type Answer = {
  status: number;
  body: Record<string, unknown> | null; // for JSON answers
  events: Record<string, unknown>[]; // for streams
  text: string; // what the browser shows after the stream: pieces of text, cleared at each reset
  done: Record<string, unknown> | undefined;
};

export function world(script: Scripted[] = [], options: { consent?: boolean } = {}): World {
  const clock = { now: new Date("2026-12-10T12:00:00.000Z") };
  // Every look at the clock moves it one second, so rows get distinct times.
  const now = () => {
    clock.now = new Date(clock.now.getTime() + 1000);
    return clock.now;
  };
  const store = memoryStore(now);
  store.students.push(
    { id: STUDENT_ID, email: "anna@example.com", language: "nl", consent_given_at: options.consent === false ? null : "2026-12-10T11:00:00.000Z" },
    { id: OTHER_STUDENT_ID, email: "bram@example.com", language: "en", consent_given_at: "2026-12-10T11:00:00.000Z" },
  );
  const { callModel, requests } = scriptedModel(script);
  let signedInAs: string | null = STUDENT_ID;
  const dependencies: ChatDependencies = {
    store,
    callModel,
    now,
    findStudentId: () => Promise.resolve(signedInAs),
  };
  return {
    store,
    dependencies,
    requests,
    clock,
    async send(body, as = STUDENT_ID) {
      signedInAs = as;
      const response = await handleChat(
        new Request("http://localhost/chat", { method: "POST", body: JSON.stringify(body) }),
        dependencies,
      );
      return readAnswer(response);
    },
  };
}

export async function readAnswer(response: Response): Promise<Answer> {
  const raw = await response.text();
  if (!(response.headers.get("Content-Type") ?? "").startsWith("text/event-stream")) {
    return { status: response.status, body: raw ? JSON.parse(raw) : null, events: [], text: "", done: undefined };
  }
  const events = raw.split("\n\n").filter(Boolean).map((line) => JSON.parse(line.replace(/^data: /, "")));
  let text = "";
  for (const event of events) {
    if (event.type === "text") text += event.delta;
    if (event.type === "reset") text = "";
  }
  return { status: response.status, body: null, events, text, done: events.find((event) => event.type === "done") };
}

// The texts of the website notes the guide was sent in a request.
export function notesIn(request: ModelRequest): string[] {
  return request.messages
    .flatMap((message) => message.role === "user" ? message.content : [])
    .map((block) => String(block.text ?? ""))
    .filter((text) => text.startsWith("<website_note>"));
}
