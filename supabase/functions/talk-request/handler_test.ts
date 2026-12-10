import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { emptyDraft } from "../_shared/analysis.ts";
import { type MemoryStore, memoryStore } from "../_shared/memory_store.ts";
import { analysisAsText, type Deliver, formDelivery, type TalkRequestDelivery, toFormFields } from "./deliver.ts";
import { handleTalkRequest } from "./handler.ts";

const ANNA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BRAM = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

type Setup = { store: MemoryStore; delivered: TalkRequestDelivery[]; conversationId: string };

// Anna has a conversation with an analysis of one point. Bram has nothing yet.
async function setup(): Promise<Setup> {
  const store = memoryStore(() => new Date("2026-12-10T12:00:00.000Z"));
  store.students.push(
    { id: ANNA, email: "anna@example.com", language: "nl", consent_given_at: "2026-12-10T11:00:00.000Z" },
    { id: BRAM, email: "bram@example.com", language: "en", consent_given_at: null },
  );
  const conversation = await store.createConversation({ student_id: ANNA, route: "island", language: "nl" });
  const said = await store.addMessage({
    conversation_id: conversation.id,
    role: "student",
    text: "Ik vergat de tijd tijdens veldwerk.",
    blocks: [{ type: "text", text: "Ik vergat de tijd tijdens veldwerk." }],
    step: 2,
  });
  await store.addAnalysis({
    ...emptyDraft(),
    points: [{
      id: "v1p1",
      category: "energy",
      text: "Je krijgt energie van veldwerk.",
      quote: "Ik vergat de tijd tijdens veldwerk",
      source: "message",
      message_id: said.id,
      field: null,
      corrected_text: "Vooral van veldwerk met anderen.",
      corrected_at: "2026-12-10T11:30:00.000Z",
    }],
    open_questions: ["Direct effect of beleid?"],
    conversation_id: conversation.id,
    version: 1,
    route: "island",
    written_by: "student",
    confirmed_at: "2026-12-10T11:40:00.000Z",
  });
  return { store, delivered: [], conversationId: conversation.id };
}

async function ask(
  s: Setup,
  body: unknown,
  options: { as?: string | null; environment?: string; deliver?: Deliver } = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  const deliver: Deliver = options.deliver ?? ((request) => {
    s.delivered.push(request);
    return Promise.resolve("delivered");
  });
  const response = await handleTalkRequest(
    new Request("http://localhost/talk-request", { method: "POST", body: JSON.stringify(body) }),
    {
      environment: options.environment ?? "test",
      findStudentId: () => Promise.resolve(options.as === undefined ? ANNA : options.as),
      store: s.store,
      deliver,
      now: () => new Date("2026-12-10T12:00:00.000Z"),
    },
  );
  return { status: response.status, body: await response.json() };
}

Deno.test("a talk request needs a signed-in student", async () => {
  const s = await setup();
  const answer = await ask(s, { share_analysis: false }, { as: null });
  assertEquals([answer.status, answer.body], [401, { ok: false, code: "not_signed_in" }]);
  assertEquals(s.store.talkRequests.length, 0);
});

Deno.test("a request without the analysis is sent without the analysis", async () => {
  const s = await setup();
  const answer = await ask(s, { conversation_id: s.conversationId, share_analysis: false, message: "  Ik kom er niet uit.  " });
  assertEquals([answer.status, answer.body], [200, { ok: true, delivered: true }]);
  assertEquals(s.delivered.length, 1);
  assertEquals(s.delivered[0].analysis_text, null);
  assertEquals(s.delivered[0].message, "Ik kom er niet uit.");
  assertEquals(s.delivered[0].student_email, "anna@example.com");
  const [saved] = s.store.talkRequests;
  assertEquals([saved.analysis_shared, saved.analysis_id, saved.error], [false, null, null]);
  assert(saved.delivered_at !== null);
});

Deno.test("the analysis goes along only when the student said yes, with their own words and corrections", async () => {
  const s = await setup();
  const answer = await ask(s, { conversation_id: s.conversationId, share_analysis: true });
  assertEquals(answer.body, { ok: true, delivered: true });
  const text = s.delivered[0].analysis_text!;
  assertStringIncludes(text, "confirmed by the student on 2026-12-10");
  assertStringIncludes(text, 'Vooral van veldwerk met anderen. — the student said: "Ik vergat de tijd tijdens veldwerk"');
  assertStringIncludes(text, "the guide wrote: Je krijgt energie van veldwerk.");
  assertStringIncludes(text, "Direct effect of beleid?");
  assertEquals(s.store.talkRequests[0].analysis_id, s.store.analyses[0].id);
});

Deno.test("sharing is refused when there is nothing to share, and for someone else's conversation", async () => {
  const s = await setup();
  assertEquals((await ask(s, { share_analysis: true })).body, { ok: false, code: "nothing_to_share" });
  const other = await ask(s, { conversation_id: s.conversationId, share_analysis: true }, { as: BRAM });
  assertEquals([other.status, other.body], [404, { ok: false, code: "not_found" }]);
  assertEquals(s.delivered.length, 0);
  assertEquals(s.store.talkRequests.length, 0);
});

Deno.test("a student without a conversation can still ask to talk to a person", async () => {
  const s = await setup();
  const answer = await ask(s, { share_analysis: false }, { as: BRAM });
  assertEquals(answer.body, { ok: true, delivered: true });
  assertEquals(s.delivered[0].student_email, "bram@example.com");
});

Deno.test("too long, malformed or too many requests are refused", async () => {
  const s = await setup();
  assertEquals((await ask(s, { share_analysis: false, message: "x".repeat(2001) })).body, { ok: false, code: "too_long" });
  assertEquals((await ask(s, { share_analysis: false, message: 12 })).body, { ok: false, code: "invalid_request" });
  assertEquals((await ask(s, { share_analysis: false, conversation_id: "nope" })).body, { ok: false, code: "invalid_request" });
  assertEquals((await ask(s, ["not", "an", "object"])).body, { ok: false, code: "invalid_request" });
  for (let count = 0; count < 3; count++) await ask(s, { share_analysis: false });
  const fourth = await ask(s, { share_analysis: false });
  assertEquals([fourth.status, fourth.body], [429, { ok: false, code: "daily_limit" }]);
});

Deno.test("when the team's form fails, the student is told and the reason is kept", async () => {
  const s = await setup();
  const answer = await ask(s, { share_analysis: false }, { deliver: () => Promise.reject(new Error("status 500")) });
  assertEquals([answer.status, answer.body], [502, { ok: false, code: "delivery_failed" }]);
  assertEquals([s.store.talkRequests[0].delivered_at, s.store.talkRequests[0].error], [null, "status 500"]);
});

Deno.test("STUB: without the form's address, test saves the request and says it was not sent, and live refuses", async () => {
  const s = await setup();
  const notConfigured = formDelivery(undefined);
  const onTest = await ask(s, { share_analysis: false }, { deliver: notConfigured, environment: "test" });
  assertEquals([onTest.status, onTest.body], [200, { ok: true, delivered: false, stub: true }]);
  assertEquals(s.store.talkRequests[0].delivered_at, null);
  assertStringIncludes(s.store.talkRequests[0].error!, "stub");

  const onLive = await ask(s, { share_analysis: false }, { deliver: notConfigured, environment: "live" });
  assertEquals([onLive.status, onLive.body], [503, { ok: false, code: "not_configured" }]);
});

Deno.test("STUB: the request is posted to the form's address with placeholder field names", async () => {
  const posted: { url: string; body: unknown }[] = [];
  const fetchFn = ((input: string | URL | Request, init?: RequestInit) => {
    posted.push({ url: String(input), body: JSON.parse(String(init?.body)) });
    return Promise.resolve(new Response("ok"));
  }) as typeof fetch;
  const request: TalkRequestDelivery = {
    environment: "test",
    requested_at: "2026-12-10T12:00:00.000Z",
    student_email: "anna@example.com",
    language: "nl",
    message: null,
    analysis_text: null,
  };
  assertEquals(await formDelivery("https://script.example/exec", fetchFn)(request), "delivered");
  assertEquals(posted, [{ url: "https://script.example/exec", body: toFormFields(request) }]);
  assertEquals(toFormFields(request).student_email, "anna@example.com");
  assertEquals(analysisAsText({ ...emptyDraft(), id: "a", conversation_id: "c", version: 1, route: "land", written_by: "guide", confirmed_at: null, created_at: "" })
    .split("\n")[0], "Analysis, not yet confirmed by the student (route: land)");
});
