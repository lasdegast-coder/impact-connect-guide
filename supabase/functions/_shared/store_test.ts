import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { emptyDraft } from "./analysis.ts";
import { databaseStore } from "./store.ts";

type Call = { method: string; url: URL; headers: Headers; body: unknown };

// A stand-in for the Supabase Data API: records what was asked and answers with the given rows.
function fakeApi(rows: unknown[] = [{}], options: { status?: number; contentRange?: string; error?: unknown } = {}) {
  const calls: Call[] = [];
  const fetchFn = ((input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      method: init?.method ?? "GET",
      url: new URL(String(input)),
      headers: new Headers(init?.headers),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const headers = new Headers(options.contentRange ? { "Content-Range": options.contentRange } : {});
    return Promise.resolve(Response.json(options.error ?? rows, { status: options.status ?? 200, headers }));
  }) as typeof fetch;
  return { calls, store: databaseStore("https://example.supabase.co", '{"default": "sb_secret_test"}', fetchFn) };
}

const CONVERSATION = "10000000-0000-4000-8000-000000000001";
const STUDENT = "00000000-0000-4000-8000-00000000000a";

Deno.test("the store talks to the Data API with the secret key in the apikey header only", async () => {
  const { calls, store } = fakeApi([{ id: STUDENT }]);
  await store.getStudent(STUDENT);
  assertEquals(calls[0].url.origin + calls[0].url.pathname, "https://example.supabase.co/rest/v1/students");
  assertEquals(calls[0].url.searchParams.get("id"), `eq.${STUDENT}`);
  assertEquals(calls[0].headers.get("apikey"), "sb_secret_test");
  assertEquals(calls[0].headers.get("Authorization"), null);
});

Deno.test("a row that doesn't exist reads as null", async () => {
  const { store } = fakeApi([]);
  assertEquals(await store.getStudent(STUDENT), null);
  assertEquals(await store.getConversation(CONVERSATION), null);
  assertEquals(await store.latestAnalysis(CONVERSATION), null);
});

Deno.test("messages are read in the order they were written", async () => {
  const { calls, store } = fakeApi([]);
  await store.listMessages(CONVERSATION);
  assertEquals(calls[0].url.searchParams.get("order"), "seq.asc");
  assertEquals(calls[0].url.searchParams.get("conversation_id"), `eq.${CONVERSATION}`);
});

Deno.test("a guide message is saved with its model, token use and cost", async () => {
  const { calls, store } = fakeApi();
  await store.addMessage({
    conversation_id: CONVERSATION,
    role: "guide",
    text: "Hoi",
    blocks: [{ type: "text", text: "Hoi" }],
    step: 2,
    model: "claude-opus-5-5",
    usage: { input_tokens: 100, output_tokens: 20, cache_read_tokens: 900, cache_write_tokens: 50, cost_usd: 0.00123 },
  });
  assertEquals(calls[0].method, "POST");
  assertEquals(calls[0].body, {
    conversation_id: CONVERSATION,
    role: "guide",
    text: "Hoi",
    blocks: [{ type: "text", text: "Hoi" }],
    step: 2,
    model: "claude-opus-5-5",
    input_tokens: 100,
    output_tokens: 20,
    cache_read_tokens: 900,
    cache_write_tokens: 50,
    cost_usd: 0.00123,
  });
});

Deno.test("a new analysis is saved with exactly its own columns", async () => {
  const { calls, store } = fakeApi();
  const fromAnEarlierVersion = { id: "old-id", created_at: "2026-12-01T00:00:00Z" };
  await store.addAnalysis({
    ...fromAnEarlierVersion,
    ...emptyDraft(),
    conversation_id: CONVERSATION,
    version: 2,
    route: "island",
    written_by: "student",
    confirmed_at: null,
  });
  assertEquals(Object.keys(calls[0].body as object).sort(), [
    "avoid",
    "confirmed_at",
    "conversation_id",
    "open_questions",
    "points",
    "practical_constraints",
    "route",
    "version",
    "written_by",
  ]);
});

Deno.test("the latest analysis is the one with the highest version", async () => {
  const { calls, store } = fakeApi([]);
  await store.latestAnalysis(CONVERSATION);
  assertEquals(calls[0].url.searchParams.get("order"), "version.desc");
  assertEquals(calls[0].url.searchParams.get("limit"), "1");
});

Deno.test("counting a student's messages of the last day uses the database's own count", async () => {
  const { calls, store } = fakeApi([{ id: "x" }], { status: 206, contentRange: "0-0/57" });
  assertEquals(await store.countMessagesSince(STUDENT, "student", "2026-12-09T12:00:00.000Z"), 57);
  assertEquals(calls[0].headers.get("Prefer"), "count=exact");
  assertEquals(calls[0].url.searchParams.get("student_id"), `eq.${STUDENT}`);
  assertEquals(calls[0].url.searchParams.get("role"), "eq.student");
  assertEquals(calls[0].url.searchParams.get("created_at"), "gt.2026-12-09T12:00:00.000Z");

  const none = fakeApi([], { contentRange: "*/0" });
  assertEquals(await none.store.countConversationsSince(STUDENT, "2026-12-09T12:00:00.000Z"), 0);
  await assertRejects(() => fakeApi([]).store.countTalkRequestsSince(STUDENT, "2026-12-09T12:00:00.000Z"));
});

Deno.test("starting a new conversation closes only this student's open ones", async () => {
  const { calls, store } = fakeApi([]);
  await store.endOpenConversations(STUDENT, "2026-12-10T12:00:00.000Z");
  assertEquals(calls[0].method, "PATCH");
  assertEquals(calls[0].url.searchParams.get("student_id"), `eq.${STUDENT}`);
  assertEquals(calls[0].url.searchParams.get("ended_at"), "is.null");
  assertEquals(calls[0].body, { ended_at: "2026-12-10T12:00:00.000Z" });
});

Deno.test("a like is written on one card of one conversation, with the moment it was given", async () => {
  const CARD = "20000000-0000-4000-8000-000000000002";
  const row = {
    id: CARD, batch_id: "30000000-0000-4000-8000-000000000003", programme_id: "VOL-01", position: 1, why: [], reaction: "like",
    dislike_reason: null,
  };
  const { calls, store } = fakeApi([row]);
  const card = await store.setReaction(CONVERSATION, CARD, "like", "2026-12-12T12:00:00.000Z");
  assertEquals(card, { id: CARD, programme_id: "VOL-01", position: 1, why: [], reaction: "like", dislike_reason: null });
  assertEquals(calls[0].method, "PATCH");
  assertEquals(calls[0].url.pathname, "/rest/v1/recommendations");
  // Both the card and the conversation have to match, so a card of someone else is never touched.
  assertEquals(calls[0].url.searchParams.get("id"), `eq.${CARD}`);
  assertEquals(calls[0].url.searchParams.get("conversation_id"), `eq.${CONVERSATION}`);
  // A reason belongs to a dislike only, so a like clears it.
  assertEquals(calls[0].body, { reaction: "like", reacted_at: "2026-12-12T12:00:00.000Z", dislike_reason: null });
});

Deno.test("a dislike keeps its reason, and a reason is written on a disliked card of the conversation only", async () => {
  const CARD = "20000000-0000-4000-8000-000000000002";
  const disliked = await (async () => {
    const { calls, store } = fakeApi([]);
    await store.setReaction(CONVERSATION, CARD, "dislike", "2026-12-12T12:00:00.000Z");
    return calls[0].body;
  })();
  assertEquals(disliked, { reaction: "dislike", reacted_at: "2026-12-12T12:00:00.000Z" });

  const row = {
    id: CARD, batch_id: "30000000-0000-4000-8000-000000000003", programme_id: "VOL-01", position: 1, why: [],
    reaction: "dislike", dislike_reason: "Te ver weg.",
  };
  const { calls, store } = fakeApi([row]);
  const card = await store.setDislikeReason(CONVERSATION, CARD, "Te ver weg.");
  assertEquals(card?.dislike_reason, "Te ver weg.");
  assertEquals(calls[0].method, "PATCH");
  assertEquals(calls[0].url.searchParams.get("id"), `eq.${CARD}`);
  assertEquals(calls[0].url.searchParams.get("conversation_id"), `eq.${CONVERSATION}`);
  assertEquals(calls[0].url.searchParams.get("reaction"), "eq.dislike");
  assertEquals(calls[0].body, { dislike_reason: "Te ver weg." });
});

Deno.test("taking a like back empties the answer and its moment, and a card that isn't there reads as null", async () => {
  const CARD = "20000000-0000-4000-8000-000000000002";
  const { calls, store } = fakeApi([]);
  assertEquals(await store.setReaction(CONVERSATION, CARD, null, "2026-12-12T12:00:00.000Z"), null);
  assertEquals(calls[0].body, { reaction: null, reacted_at: null, dislike_reason: null });
});

Deno.test("when the database refuses, the store passes on its reason", async () => {
  const { store } = fakeApi([], { status: 400, error: { message: "Refused: point 1 has no literal quote." } });
  await assertRejects(
    () => store.addAnalysis({ ...emptyDraft(), conversation_id: CONVERSATION, version: 1, route: "island", written_by: "guide", confirmed_at: null }),
    Error,
    "Refused: point 1 has no literal quote.",
  );
});

Deno.test("the counts for the cards come from the database function, and the cards come without them when it fails", async () => {
  const asked: { path: string; body: unknown }[] = [];
  const answers = (countsWork: boolean) =>
    ((input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      asked.push({ path: url.pathname, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url.pathname.endsWith("/rpc/programme_save_counts")) {
        return Promise.resolve(
          countsWork
            ? Response.json([{ programme_id: "VOL-02", students: 7 }])
            : Response.json({ message: "Could not find the function" }, { status: 404 }),
        );
      }
      if (url.pathname.endsWith("/programme_logos")) return Promise.resolve(Response.json([{ programme_id: "VOL-01", path: "VOL-01-0123456789ab.png" }]));
      return Promise.resolve(Response.json([]));
    }) as typeof fetch;

  const working = databaseStore("https://example.supabase.co", '{"default": "sb_secret_test"}', answers(true));
  assertEquals((await working.listCardExtras(["VOL-01", "VOL-02", "VOL-01"])).savedBy, [{ programme_id: "VOL-02", students: 7 }]);
  assertEquals(asked.find((call) => call.path.endsWith("/rpc/programme_save_counts"))?.body, { programme_ids: ["VOL-01", "VOL-02"] });

  const failing = databaseStore("https://example.supabase.co", '{"default": "sb_secret_test"}', answers(false));
  const extras = await failing.listCardExtras(["VOL-01", "VOL-02"]);
  assertEquals(extras.savedBy, []);
  assertEquals(extras.logos, [{ programme_id: "VOL-01", path: "VOL-01-0123456789ab.png" }]);
});
