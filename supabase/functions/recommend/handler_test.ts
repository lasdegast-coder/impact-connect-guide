import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { emptyDraft, type Point } from "../_shared/analysis.ts";
import { ModelError, type ModelRequest } from "../_shared/claude.ts";
import { type MemoryStore, memoryStore } from "../_shared/memory_store.ts";
import type { SavedBatch } from "../_shared/store.ts";
import { programme } from "../_shared/test_programme.ts";
import { type Scripted, scriptedModel, USAGE } from "../chat/test_helpers.ts";
import { DAILY_BATCH_LIMIT, handleRecommend } from "./handler.ts";

const ANNA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BRAM = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const NOW = "2026-12-12T12:00:00.000Z";

type Setup = { store: MemoryStore; conversationId: string; requests: ModelRequest[]; script: Scripted[] };
type Options = {
  confirmed?: boolean;
  presented?: boolean;
  avoid?: string[];
  practical?: Record<string, unknown>;
};

// Anna (an invented student) finished her conversation and confirmed her analysis. She can take
// part in Dutch, in Utrecht, for 8 hours a week, and doesn't want a summer school.
async function setup(options: Options = {}): Promise<Setup> {
  const store = memoryStore(() => new Date(NOW));
  store.students.push(
    { id: ANNA, email: "anna@example.com", language: "nl", consent_given_at: "2026-12-12T11:00:00.000Z" },
    { id: BRAM, email: "bram@example.com", language: "en", consent_given_at: null },
  );
  store.programmes.push(
    programme({ id: "VOL-01", name: "Bermbeheer met vrijwilligers", hours_per_week: "2-4", host: "Stichting Berm", other_fields: ["Cities & Built Environment"] }),
    programme({ id: "VOL-02", name: "Voedselbos onderhouden", main_field: "Food & Agriculture", deadline_status: "Closed" }),
    programme({ id: "VOL-03", name: "Natuurwerkdag elders", location: "Netherlands" }), // not in Utrecht
    programme({ id: "VOL-04", name: "English river clean-up", languages: ["English"] }), // not in Dutch
    programme({ id: "JOB-01", name: "Traineeship", type: "Paid job / traineeship", hours_per_week: "16-20", costs: "Paid" }), // too many hours
    programme({ id: "SUM-01", name: "Zomerschool landschap", type: "Summer school", hours_per_week: "full-time (2 weeks)" }), // ruled out
  );
  const conversation = await store.createConversation({ student_id: ANNA, route: "land", language: "nl" });
  const said = await store.addMessage({
    conversation_id: conversation.id,
    role: "student",
    text: "Ik was bomen aan het planten met een groep en vergat de tijd. Ik wil geen zomerschool.",
    blocks: [{ type: "text", text: "..." }],
    step: 2,
  });
  const point = (id: string, category: Point["category"], text: string, quote: string): Point => ({
    id, category, text, quote, source: "message", message_id: said.id, field: null, corrected_text: null, corrected_at: null,
  });
  await store.addAnalysis({
    ...emptyDraft(),
    points: [
      point("v1p1", "energy", "Je krijgt energie van buiten werken met een groep.", "bomen aan het planten met een groep"),
      { ...point("v1p2", "enjoy", "Je vergeet de tijd bij werk met je handen.", "vergat de tijd"), corrected_text: "Ik vergeet de tijd als ik buiten bezig ben." },
      point("v1p3", "avoid", "Je wilt geen zomerschool.", "Ik wil geen zomerschool"),
    ],
    practical_constraints: options.practical ?? { hours_per_week: 8, languages: ["Dutch"], locations: ["Utrecht"], paid: "unpaid_ok" },
    avoid: options.avoid ?? ["Ik wil geen zomerschool."],
    conversation_id: conversation.id,
    version: 1,
    route: "land",
    written_by: "guide",
    confirmed_at: options.confirmed === false ? null : "2026-12-12T11:50:00.000Z",
  });
  await store.updateConversation(conversation.id, {
    step: 6,
    presented_at: options.presented === false ? null : "2026-12-12T11:45:00.000Z",
  });
  return { store, conversationId: conversation.id, requests: [], script: [] };
}

const NO_SUMMER_SCHOOL = { json: { exclusions: [{ avoid: 1, kind: "type", value: "Summer school" }] } };
const line = (text: string, point_id: string) => ({ text, point_id });
const TWO_CARDS = {
  json: {
    cards: [
      { programme_id: "VOL-01", why: [line("Je werkt hier buiten met een vaste groep vrijwilligers.", "v1p1")] },
      { programme_id: "VOL-02", why: [line("Je bent hier met je handen bezig in het voedselbos.", "v1p2"), line("Het is geen zomerschool.", "v1p3")] },
    ],
  },
};

async function ask(
  s: Setup,
  script: Scripted[],
  options: { as?: string | null; body?: unknown; method?: string } = {},
): Promise<{ status: number; body: Record<string, any> }> {
  const model = scriptedModel(script);
  const response = await handleRecommend(
    new Request("http://localhost/recommend", {
      method: options.method ?? "POST",
      ...(options.method === "GET" ? {} : { body: JSON.stringify(options.body ?? { conversation_id: s.conversationId }) }),
    }),
    {
      findStudentId: () => Promise.resolve(options.as === undefined ? ANNA : options.as),
      store: s.store,
      callModel: model.callModel,
      now: () => new Date(NOW),
    },
  );
  s.requests = model.requests;
  s.script = script;
  return { status: response.status, body: await response.json() };
}

const sentText = (request: ModelRequest) => String(request.messages[0].content[0].text);

Deno.test("the cards: hard filters first, then Claude chooses, and the facts come from the database", async () => {
  const s = await setup();
  const { status, body } = await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  assertEquals(status, 200);
  assertEquals(body.ok, true);

  // Claude was asked twice: once to read what Anna doesn't want, once to choose.
  assertEquals(s.requests.length, 2);
  assertStringIncludes(sentText(s.requests[0]), "1. Ik wil geen zomerschool.");
  const chooseRequest = sentText(s.requests[1]);
  assertStringIncludes(chooseRequest, "Choose 2 programmes. Write the why-lines in Dutch.");
  // Only programmes that passed the hard filters reach Claude.
  for (const id of ["VOL-01", "VOL-02"]) assertStringIncludes(chooseRequest, `"id":"${id}"`);
  for (const id of ["VOL-03", "VOL-04", "JOB-01", "SUM-01"]) assert(!chooseRequest.includes(id), `${id} was sent to Claude`);
  // The student's own correction goes to Claude, not the guide's sentence it replaced.
  assertStringIncludes(chooseRequest, "Ik vergeet de tijd als ik buiten bezig ben.");
  assert(!chooseRequest.includes("Je vergeet de tijd bij werk met je handen."));
  // Nothing that says who the student is.
  for (const request of s.requests) assert(!JSON.stringify(request).includes("anna@example.com"));

  const batch = body.batch;
  assertEquals([batch.batch_number, batch.total, batch.candidates], [1, 6, 2]);
  assertEquals(batch.filters, {
    languages: ["Dutch"],
    locations: ["Utrecht"],
    hours_per_week: 8,
    paid_only: false,
    study_stage: null,
    exclusions: [{ kind: "type", value: "Summer school", avoid: "Ik wil geen zomerschool." }],
    removed: { language: 1, location: 1, hours: 1, paid: 0, study: 0, avoid: 1 },
  });
  assertEquals(batch.cards.map((card: any) => [card.position, card.programme.id, card.closed, card.reaction]), [
    [1, "VOL-01", false, null],
    [2, "VOL-02", true, null],
  ]);
  assertEquals(batch.cards[0].programme.name, "Bermbeheer met vrijwilligers");
  assertEquals(batch.cards[0].programme.host, "Stichting Berm");
  assertEquals(batch.cards[0].programme.hours_per_week, "2-4");
  // The other fields go along too: the alumni of step 8 are shown per field of a programme.
  assertEquals(batch.cards[0].programme.other_fields, ["Cities & Built Environment"]);
  assertEquals(batch.cards[1].programme.other_fields, []);
  // Every why-line comes with the student's own words it rests on.
  assertEquals(batch.cards[0].why, [
    { text: "Je werkt hier buiten met een vaste groep vrijwilligers.", point_id: "v1p1", quote: "bomen aan het planten met een groep" },
  ]);
  assertEquals(batch.cards[1].why.map((why: any) => why.quote), ["vergat de tijd", "Ik wil geen zomerschool"]);

  // Saved with what it cost: both requests to Claude together.
  assertEquals(s.store.batches.length, 1);
  assertEquals(s.store.batches[0].cards.length, 2);
});

Deno.test("cards that were shown are given back as they were, without asking Claude again", async () => {
  const s = await setup();
  const first = await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  const again = await ask(s, []);
  assertEquals(again.status, 200);
  assertEquals(s.requests.length, 0);
  assertEquals(again.body.batch, first.body.batch);

  // Also after the conversation ended, and after a newer version of the analysis exists: the
  // student's words come from the version the cards were made from.
  const said = s.store.messages[0];
  await s.store.addAnalysis({
    ...emptyDraft(),
    points: [{
      id: "v2p1", category: "energy", text: "Je bent graag buiten.", quote: "bomen aan het planten", source: "message",
      message_id: said.id, field: null, corrected_text: null, corrected_at: null,
    }],
    conversation_id: s.conversationId,
    version: 2,
    route: "land",
    written_by: "student",
    confirmed_at: null,
  });
  await s.store.updateConversation(s.conversationId, { ended_at: NOW });
  const later = await ask(s, []);
  assertEquals(later.body.batch, first.body.batch);
  assertEquals(s.store.batches.length, 1);
});

Deno.test("what Claude chooses is checked: no programme outside the filters, no why-line outside the analysis", async () => {
  const s = await setup();
  const { status, body } = await ask(s, [NO_SUMMER_SCHOOL, {
    json: {
      cards: [
        { programme_id: "SUM-01", why: [line("Een zomerschool over landschap.", "v1p1")] }, // ruled out by the student
        { programme_id: "JOB-01", why: [line("Een betaalde plek.", "v1p1")] }, // too many hours
        { programme_id: "XXX-99", why: [line("Dit programma bestaat niet.", "v1p1")] },
        { programme_id: "VOL-02", why: [line("Je bent een geboren leider.", "v9p9")] }, // not in the analysis
        { programme_id: "VOL-01", why: [line("Je werkt hier buiten met een groep.", "v1p1"), line("Bel 06 12345678.", "v1p2")] },
      ],
    },
  }]);
  assertEquals(status, 200);
  // One card holds up. The batch is not filled up with something else.
  assertEquals(body.batch.cards.length, 1);
  assertEquals(body.batch.cards[0].programme.id, "VOL-01");
  assertEquals(body.batch.cards[0].why.map((why: any) => why.point_id), ["v1p1"]);
  assertEquals(body.batch.candidates, 2);
});

Deno.test("when nothing Claude gives holds up, nothing is saved and the student can ask again", async () => {
  const s = await setup();
  const failed = await ask(s, [NO_SUMMER_SCHOOL, { json: { cards: [{ programme_id: "SUM-01", why: [line("Zomerschool.", "v1p1")] }] } }]);
  assertEquals([failed.status, failed.body], [502, { ok: false, code: "failed" }]);
  assertEquals(s.store.batches.length, 0);
  const again = await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  assertEquals(again.status, 200);
  assertEquals(again.body.batch.cards.length, 2);
});

Deno.test("when Claude can't answer, nothing is saved and no hard filter is skipped", async () => {
  const s = await setup();
  // Busy while reading what the student doesn't want: the request stops there.
  const busy = await ask(s, [{ error: new ModelError("busy", "Claude is busy.") }]);
  assertEquals([busy.status, busy.body], [503, { ok: false, code: "busy" }]);
  // When the money for Claude is used up the website says so, instead of "it is busy".
  const broke = await ask(s, [{ error: new ModelError("out_of_budget", "The spending limit is reached.") }]);
  assertEquals([broke.status, broke.body], [503, { ok: false, code: "out_of_budget" }]);
  assertEquals(s.requests.length, 1);

  const cutOff = await ask(s, [NO_SUMMER_SCHOOL, { ...TWO_CARDS, stopReason: "max_tokens" }]);
  assertEquals([cutOff.status, cutOff.body.code], [502, "failed"]);
  const noJson = await ask(s, [NO_SUMMER_SCHOOL, { text: "Here are your cards." }]);
  assertEquals([noJson.status, noJson.body.code], [502, "failed"]);
  const noKey = await ask(s, [{ error: new ModelError("not_configured", "No key.") }]);
  assertEquals([noKey.status, noKey.body.code], [502, "failed"]);
  assertEquals(s.store.batches.length, 0);
});

Deno.test("a student who ruled nothing out: Claude is asked once", async () => {
  const s = await setup({ avoid: [] });
  const { body } = await ask(s, [{
    json: { cards: [{ programme_id: "SUM-01", why: [line("Je bent twee weken buiten bezig met een groep.", "v1p1")] }] },
  }]);
  assertEquals(s.requests.length, 1);
  assertStringIncludes(sentText(s.requests[0]), "Choose 3 programmes.");
  assertEquals(body.batch.candidates, 3);
  assertEquals(body.batch.filters.exclusions, []);
  // A summer school of two weeks is not "more than 8 hours a week", so it can be chosen.
  assertEquals(body.batch.cards.map((card: any) => card.programme.id), ["SUM-01"]);
});

Deno.test("what the student doesn't want only becomes a filter where it matches a tag", async () => {
  const s = await setup({ avoid: ["Ik wil geen zomerschool.", "Niet bij een grote multinational."] });
  await ask(s, [{
    json: {
      exclusions: [
        { avoid: 1, kind: "type", value: "Summer school" },
        { avoid: 2, kind: "type", value: "Multinationals" }, // not a tag
        { avoid: 3, kind: "type", value: "Volunteering" }, // a sentence the student never said
      ],
    },
  }, TWO_CARDS]);
  assertEquals(s.store.batches[0].filters.exclusions, [{ kind: "type", value: "Summer school", avoid: "Ik wil geen zomerschool." }]);
  // The sentence without a tag still reaches the choosing step.
  assertStringIncludes(sentText(s.requests[1]), "Niet bij een grote multinational.");
});

Deno.test("when no programme passes the filters, that is said honestly and Claude is not asked to choose", async () => {
  const s = await setup({ avoid: [], practical: { languages: ["English"], locations: ["International"], paid: "paid_only" } });
  const { status, body } = await ask(s, []);
  assertEquals(status, 200);
  assertEquals(s.requests.length, 0);
  assertEquals([body.batch.total, body.batch.candidates, body.batch.cards], [6, 0, []]);
  assertEquals(body.batch.filters.removed, { language: 5, location: 1, hours: 0, paid: 0, study: 0, avoid: 0 });
  assertEquals(s.store.batches.length, 1);
});

Deno.test("after 'nothing fits', a changed and confirmed analysis starts a new search", async () => {
  const s = await setup({ avoid: [], practical: { languages: ["English"], locations: ["International"] } });
  const empty = await ask(s, []);
  assertEquals(empty.body.batch.cards, []);
  // Asking again without changing anything gives the same answer, without a new search.
  assertEquals((await ask(s, [])).body.batch.id, empty.body.batch.id);

  // Anna goes back, says Utrecht in Dutch is fine too, and gets a new version of her analysis.
  const said = s.store.messages[0];
  const widened = await s.store.addAnalysis({
    ...emptyDraft(),
    points: [{
      id: "v2p1", category: "energy", text: "Je krijgt energie van buiten werken met een groep.", quote: "bomen aan het planten met een groep",
      source: "message", message_id: said.id, field: null, corrected_text: null, corrected_at: null,
    }],
    practical_constraints: { languages: ["Dutch", "English"], locations: ["Utrecht"] },
    conversation_id: s.conversationId,
    version: 2,
    route: "land",
    written_by: "guide",
    confirmed_at: null,
  });
  // Not confirmed yet: the earlier answer stands.
  assertEquals((await ask(s, [])).body.batch.id, empty.body.batch.id);
  await s.store.confirmAnalysis(widened.id, NOW);
  const again = await ask(s, [{
    json: { cards: [{ programme_id: "VOL-01", why: [line("Je werkt hier buiten met een groep.", "v2p1")] }] },
  }]);
  assertEquals(again.status, 200);
  assertEquals([again.body.batch.batch_number, again.body.batch.candidates], [2, 5]);
  assertEquals(again.body.batch.cards.map((card: any) => card.programme.id), ["VOL-01"]);
  assertEquals(s.store.batches.length, 2);
  // From here on these cards are what the student gets.
  assertEquals((await ask(s, [])).body.batch.id, again.body.batch.id);
});

Deno.test("with more than twenty programmes that fit, the first batch holds eight cards", async () => {
  const s = await setup({ avoid: [], practical: {} });
  for (let number = 10; number < 30; number++) s.store.programmes.push(programme({ id: `VOL-${number}` }));
  const ids = s.store.programmes.map((row) => row.id);
  assertEquals(ids.length, 26);
  const { body } = await ask(s, [{
    json: { cards: ids.slice(0, 10).map((id) => ({ programme_id: id, why: [line("Je werkt hier buiten met een groep.", "v1p1")] })) },
  }]);
  assertStringIncludes(sentText(s.requests[0]), "Choose 8 programmes.");
  assertEquals(body.batch.cards.length, 8);
  assertEquals(body.batch.candidates, 26);
});

Deno.test("no cards before the student confirmed the analysis", async () => {
  const notConfirmed = await setup({ confirmed: false });
  assertEquals((await ask(notConfirmed, [])).body, { ok: false, code: "not_confirmed" });
  const notPresented = await setup({ presented: false });
  assertEquals((await ask(notPresented, [])).body, { ok: false, code: "not_presented" });
  const ended = await setup();
  await ended.store.updateConversation(ended.conversationId, { ended_at: NOW });
  assertEquals((await ask(ended, [])).body, { ok: false, code: "ended" });
  for (const s of [notConfirmed, notPresented, ended]) {
    assertEquals(s.requests.length, 0);
    assertEquals(s.store.batches.length, 0);
  }
});

Deno.test("who may ask for cards", async () => {
  const s = await setup();
  assertEquals((await ask(s, [], { as: null })).status, 401);
  assertEquals((await ask(s, [], { as: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" })).body.code, "not_signed_in");
  // Bram never gave consent.
  assertEquals((await ask(s, [], { as: BRAM })).body, { ok: false, code: "no_consent" });
  // With consent, someone else's conversation looks like one that doesn't exist.
  s.store.students[1].consent_given_at = NOW;
  const other = await ask(s, [], { as: BRAM });
  assertEquals([other.status, other.body.code], [404, "not_found"]);

  assertEquals((await ask(s, [], { body: { conversation_id: "not-an-id" } })).status, 400);
  assertEquals((await ask(s, [], { body: ["x"] })).status, 400);
  assertEquals((await ask(s, [], { body: {} })).status, 400);
  assertEquals((await ask(s, [], { method: "GET" })).status, 405);
  assertEquals(s.store.batches.length, 0);
});

Deno.test("a like or dislike is saved on the card, can be changed and taken back, without asking Claude", async () => {
  const s = await setup();
  const first = await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  const [verge, forest] = first.body.batch.cards;
  const react = (card_id: unknown, reaction: unknown) =>
    ask(s, [], { body: { action: "react", conversation_id: s.conversationId, card_id, reaction } });

  const liked = await react(verge.id, "like");
  assertEquals([liked.status, liked.body], [200, { ok: true, card: { id: verge.id, reaction: "like" } }]);
  assertEquals(s.requests.length, 0);
  await react(forest.id, "dislike");

  // The cards come back with the answers on them.
  const again = await ask(s, []);
  assertEquals(again.body.batch.cards.map((card: { reaction: string | null }) => card.reaction), ["like", "dislike"]);

  // Changing your mind, and taking an answer back.
  await react(verge.id, "dislike");
  assertEquals((await react(forest.id, null)).body.card, { id: forest.id, reaction: null });
  assertEquals(s.store.batches[0].cards.map((card) => card.reaction), ["dislike", null]);
});

Deno.test("who may like or dislike, and what counts as an answer", async () => {
  const s = await setup();
  const { body } = await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  const cardId = body.batch.cards[0].id;
  const react = (changes: Record<string, unknown>, as?: string | null) =>
    ask(s, [], { as, body: { action: "react", conversation_id: s.conversationId, card_id: cardId, reaction: "like", ...changes } });

  assertEquals((await react({}, null)).status, 401);
  // Someone else's conversation looks like one that doesn't exist.
  s.store.students[1].consent_given_at = NOW;
  assertEquals((await react({}, BRAM)).body, { ok: false, code: "not_found" });
  // Bram can't reach Anna's card through a conversation of his own either.
  const brams = await s.store.createConversation({ student_id: BRAM, route: "land", language: "en" });
  const through = await react({ conversation_id: brams.id }, BRAM);
  assertEquals([through.status, through.body.code], [404, "not_found"]);
  // A card that doesn't exist.
  assertEquals((await react({ card_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" })).status, 404);

  // Only a like, a dislike or nothing.
  assertEquals((await react({ reaction: "maybe" })).status, 400);
  assertEquals((await react({ reaction: undefined })).status, 400);
  assertEquals((await react({ card_id: "not-an-id" })).status, 400);
  assertEquals((await react({ action: "delete" })).status, 400);
  assertEquals(s.store.batches[0].cards[0].reaction, null);

  // After all that, Anna's own like still works.
  assertEquals((await react({})).status, 200);
  assertEquals(s.store.batches[0].cards[0].reaction, "like");
});

Deno.test("a fuse on the number of batches a day", async () => {
  const s = await setup();
  for (let number = 0; number < DAILY_BATCH_LIMIT; number++) {
    const earlier = await s.store.createConversation({ student_id: ANNA, route: "land", language: "nl" });
    s.store.batches.push({
      id: `batch-${number}`,
      conversation_id: earlier.id,
      analysis_id: null,
      batch_number: 1,
      filters: { languages: [], locations: [], hours_per_week: null, paid_only: false, study_stage: null, exclusions: [], removed: { language: 0, location: 0, hours: 0, paid: 0, study: 0, avoid: 0 } },
      total: 6,
      candidates: 0,
      created_at: "2026-12-12T09:00:00.000Z",
      cards: [],
    });
  }
  const { status, body } = await ask(s, []);
  assertEquals([status, body.code], [429, "daily_limit"]);
  assertEquals(s.requests.length, 0);
  // Batches of more than a day ago don't count.
  for (const batch of s.store.batches) batch.created_at = "2026-12-11T09:00:00.000Z";
  assertEquals((await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS])).status, 200);
});

Deno.test("asked twice at the same moment: the cards that were saved first are shown", async () => {
  const s = await setup();
  const save = s.store.saveBatch;
  // The other request saves its cards while this one is still waiting for Claude.
  s.store.saveBatch = async (batch, cards) => {
    s.store.saveBatch = save;
    await save(batch, cards.slice(0, 1));
    return save(batch, cards);
  };
  const { status, body } = await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  assertEquals(status, 200);
  assertEquals(body.batch.cards.map((card: any) => card.programme.id), ["VOL-01"]);
  assertEquals(s.store.batches.length, 1);
});

Deno.test("the batch is saved with what Claude cost", async () => {
  const s = await setup();
  let saved: Parameters<MemoryStore["saveBatch"]>[0] | undefined;
  const save = s.store.saveBatch;
  s.store.saveBatch = (batch, cards): Promise<SavedBatch> => {
    saved = batch;
    return save(batch, cards);
  };
  await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  assertEquals(saved?.model, "scripted-model");
  assertEquals(saved?.usage, {
    input_tokens: USAGE.input_tokens * 2,
    output_tokens: USAGE.output_tokens * 2,
    cache_read_tokens: USAGE.cache_read_tokens * 2,
    cache_write_tokens: USAGE.cache_write_tokens * 2,
    cost_usd: 0.00246,
  });
  assertEquals(saved?.analysis_id, s.store.analyses[0].id);
});

// Show more -----------------------------------------------------------------------------------------

// Five more programmes that pass Anna's filters, so there is something left after the first cards.
function moreProgrammes(s: Setup) {
  s.store.programmes.push(
    programme({ id: "NET-01", name: "Netwerk groene studenten", type: "Network / community", main_field: "Climate & Energy", topics: ["energy transition"] }),
    programme({ id: "CRS-01", name: "Cursus bodemleven", type: "Course / training", topics: ["soil"] }),
    programme({ id: "VOL-05", name: "Moestuin in de wijk", main_field: "Food & Agriculture", topics: ["urban farming"] }),
    programme({ id: "VOL-06", name: "Heggen leggen", topics: ["hedgerows"] }),
    programme({ id: "YTH-01", name: "Jongeren voor de rivier", type: "Youth organisation", main_field: "Water & Oceans", topics: ["rivers"] }),
  );
}

const more = (s: Setup, script: Scripted[]) => ask(s, script, { body: { action: "more", conversation_id: s.conversationId } });
const reactTo = (s: Setup, card_id: string, reaction: string | null) =>
  ask(s, [], { body: { action: "react", conversation_id: s.conversationId, card_id, reaction } });

// Anna saw two cards, liked the road verges and put the food forest aside.
async function firstCardsAnswered(s: Setup) {
  const first = await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  const [verge, forest] = first.body.batch.cards;
  await reactTo(s, verge.id, "like");
  await reactTo(s, forest.id, "dislike");
  return first.body.batch;
}

Deno.test("show more: new cards from what is left, chosen with the likes and dislikes, and never what was shown", async () => {
  const s = await setup();
  moreProgrammes(s);
  const first = await firstCardsAnswered(s);
  assertEquals([first.candidates, first.left, first.earlier, first.analysis_changed], [7, 5, [], false]);

  const { status, body } = await more(s, [{
    json: {
      cards: [
        { programme_id: "VOL-06", why: [line("Je legt hier heggen met een groep, buiten.", "v1p1")] },
        // Shown before, liked or not: Claude may not bring these back.
        { programme_id: "VOL-01", why: [line("Je vond dit leuk.", "v1p1")] },
        { programme_id: "VOL-02", why: [line("Misschien toch iets voor jou.", "v1p2")] },
        // Outside Anna's filters.
        { programme_id: "VOL-03", why: [line("Een werkdag in de natuur.", "v1p1")] },
        { programme_id: "NET-01", why: [line("Je ontmoet hier andere studenten.", "v1p1")] },
      ],
    },
  }]);
  assertEquals(status, 200);

  // Claude was asked once. What Anna ruled out was read from the same analysis the first time.
  assertEquals(s.requests.length, 1);
  const request = sentText(s.requests[0]);
  assertStringIncludes(request, "Choose 5 programmes. Write the why-lines in Dutch.");
  // What was shown before is not among the programmes to choose from.
  const list = request.slice(request.indexOf("<programmes>"));
  for (const id of ["NET-01", "CRS-01", "VOL-05", "VOL-06", "YTH-01"]) assertStringIncludes(list, `"id":"${id}"`);
  for (const id of ["VOL-01", "VOL-02", "VOL-03", "VOL-04", "JOB-01", "SUM-01"]) assert(!request.includes(id), `${id} was sent to Claude`);
  // The like and the dislike go along as tags, never by name.
  const seenBefore = request.slice(request.indexOf("<seen_before>"), request.indexOf("</seen_before>"));
  const seen = JSON.parse(seenBefore.replace("<seen_before>", ""));
  assertEquals([seen.liked.length, seen.disliked.length], [1, 1]);
  assertEquals([seen.liked[0].type, seen.liked[0].field, seen.liked[0].topics], ["Volunteering", "Nature & Biodiversity", ["road verges"]]);
  assertEquals(seen.disliked[0].field, "Food & Agriculture");
  for (const name of ["Bermbeheer met vrijwilligers", "Voedselbos onderhouden", "Stichting Berm"]) assert(!request.includes(name), `${name} was sent to Claude`);

  // Only the two new programmes that pass the filters become cards.
  const batch = body.batch;
  assertEquals(batch.batch_number, 2);
  assertEquals(batch.cards.map((card: any) => [card.position, card.programme.id, card.reaction]), [[1, "VOL-06", null], [2, "NET-01", null]]);
  // The earlier cards come along for the shortlist, with their answers and the student's words.
  assertEquals(batch.earlier.map((card: any) => [card.programme.id, card.reaction]), [["VOL-01", "like"], ["VOL-02", "dislike"]]);
  assertEquals(batch.earlier[0].why[0].quote, "bomen aan het planten met een groep");
  // Seven programmes fit, two were shown before, two are new: three are left.
  assertEquals([batch.candidates, batch.filters.seen, batch.left], [7, 2, 3]);
  assertEquals(batch.filters.exclusions, first.filters.exclusions);
  assertEquals(batch.filters.removed, first.filters.removed);

  // From here on asking for the cards gives this batch, without asking Claude.
  const again = await ask(s, []);
  assertEquals(again.body.batch, batch);
  assertEquals(s.requests.length, 0);
  assertEquals(s.store.batches.length, 2);
});

Deno.test("show more waits until every card has a like or a dislike", async () => {
  const s = await setup();
  moreProgrammes(s);
  const first = await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  await reactTo(s, first.body.batch.cards[0].id, "like");
  const early = await more(s, []);
  assertEquals([early.status, early.body], [409, { ok: false, code: "not_answered" }]);
  assertEquals(s.requests.length, 0);
  // Also when an answer was taken back.
  await reactTo(s, first.body.batch.cards[1].id, "dislike");
  await reactTo(s, first.body.batch.cards[0].id, null);
  assertEquals((await more(s, [])).body.code, "not_answered");
  assertEquals(s.store.batches.length, 1);
});

Deno.test("when everything that fits was shown, show more says so honestly and nothing is made up", async () => {
  const s = await setup();
  const first = await firstCardsAnswered(s);
  // Two programmes fit and Anna saw both.
  assertEquals([first.candidates, first.left], [2, 0]);
  const { status, body } = await more(s, []);
  assertEquals([status, body], [409, { ok: false, code: "nothing_left" }]);
  assertEquals(s.requests.length, 0);
  assertEquals(s.store.batches.length, 1);
  // Her cards are still there.
  assertEquals((await ask(s, [])).body.batch.id, first.id);
});

Deno.test("show more before there are cards is the same as asking for the cards", async () => {
  const s = await setup();
  const first = await more(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  assertEquals([first.status, first.body.batch.batch_number, first.body.batch.cards.length], [200, 1, 2]);

  // After "nothing fits" it gives that same answer, without a new search.
  const none = await setup({ avoid: [], practical: { languages: ["English"], locations: ["International"] } });
  const empty = await ask(none, []);
  assertEquals(empty.body.batch.cards, []);
  const again = await more(none, []);
  assertEquals([again.status, again.body.batch.id, none.store.batches.length], [200, empty.body.batch.id, 1]);
});

Deno.test("show more follows an analysis the student changed and confirmed", async () => {
  const s = await setup();
  const first = await firstCardsAnswered(s);
  assertEquals(first.left, 0);

  // Anna goes back and says the rest of the Netherlands is fine too, and no paid jobs.
  const said = s.store.messages[0];
  const widened = await s.store.addAnalysis({
    ...emptyDraft(),
    points: [{
      id: "v2p1", category: "energy", text: "Je krijgt energie van buiten werken met een groep.", quote: "bomen aan het planten",
      source: "message", message_id: said.id, field: null, corrected_text: null, corrected_at: null,
    }],
    practical_constraints: { hours_per_week: 8, languages: ["Dutch"], locations: ["Utrecht", "Netherlands"], paid: "unpaid_ok" },
    avoid: ["Ik wil geen betaalde baan."],
    conversation_id: s.conversationId,
    version: 2,
    route: "land",
    written_by: "guide",
    confirmed_at: null,
  });
  // Not confirmed yet: no new cards on an analysis the student hasn't said is right.
  const unconfirmed = await more(s, []);
  assertEquals([unconfirmed.status, unconfirmed.body.code], [409, "not_confirmed"]);
  assertEquals((await ask(s, [])).body.batch.analysis_changed, false);

  await s.store.confirmAnalysis(widened.id, NOW);
  // The website is told, so it can offer a new search although nothing was left.
  const told = (await ask(s, [])).body.batch;
  assertEquals([told.id, told.left, told.analysis_changed], [first.id, 0, true]);

  const { status, body } = await more(s, [
    { json: { exclusions: [{ avoid: 1, kind: "type", value: "Paid job / traineeship" }] } },
    { json: { cards: [{ programme_id: "VOL-03", why: [line("Een dag buiten werken met een groep.", "v2p1"), line("Past bij je handen.", "v1p2")] }] } },
  ]);
  assertEquals(status, 200);
  // What she doesn't want was read again, from the new version.
  assertEquals(s.requests.length, 2);
  assertStringIncludes(sentText(s.requests[0]), "1. Ik wil geen betaalde baan.");
  const batch = body.batch;
  assertEquals([batch.batch_number, batch.candidates, batch.filters.seen, batch.left, batch.analysis_changed], [2, 4, 2, 1, false]);
  assertEquals(batch.filters.locations, ["Utrecht", "Netherlands"]);
  // The why-line on a point of the old version is dropped. The new card rests on the new one.
  assertEquals(batch.cards.map((card: any) => [card.programme.id, card.why]), [
    ["VOL-03", [{ text: "Een dag buiten werken met een groep.", point_id: "v2p1", quote: "bomen aan het planten" }]],
  ]);
  // The earlier cards keep the student's words of the version they were made from.
  assertEquals(batch.earlier.map((card: any) => card.why[0].quote), ["bomen aan het planten met een groep", "vergat de tijd"]);
});

Deno.test("show more counts for the fuse on batches a day, and stops when the conversation has ended", async () => {
  const s = await setup();
  moreProgrammes(s);
  await firstCardsAnswered(s);
  const filters = s.store.batches[0].filters;
  for (let number = 1; number < DAILY_BATCH_LIMIT; number++) {
    const earlier = await s.store.createConversation({ student_id: ANNA, route: "land", language: "nl" });
    s.store.batches.push({
      id: `batch-${number}`, conversation_id: earlier.id, analysis_id: null, batch_number: 1, filters, total: 11, candidates: 0,
      created_at: "2026-12-12T09:00:00.000Z", cards: [],
    });
  }
  const limited = await more(s, []);
  assertEquals([limited.status, limited.body.code], [429, "daily_limit"]);
  assertEquals(s.requests.length, 0);

  s.store.batches.splice(1);
  await s.store.updateConversation(s.conversationId, { ended_at: NOW });
  const ended = await more(s, []);
  assertEquals([ended.status, ended.body.code], [409, "ended"]);
  assertEquals(s.store.batches.length, 1);
});

Deno.test("show more asked twice at the same moment: one new batch, and both get it", async () => {
  const s = await setup();
  moreProgrammes(s);
  await firstCardsAnswered(s);
  const save = s.store.saveBatch;
  // The other request saves its batch while this one is still waiting for Claude.
  s.store.saveBatch = async (batch, cards) => {
    s.store.saveBatch = save;
    await save(batch, cards.slice(0, 1));
    return save(batch, cards);
  };
  const { status, body } = await more(s, [{
    json: {
      cards: [
        { programme_id: "VOL-06", why: [line("Je legt hier heggen met een groep.", "v1p1")] },
        { programme_id: "NET-01", why: [line("Je ontmoet hier andere studenten.", "v1p1")] },
      ],
    },
  }]);
  assertEquals(status, 200);
  assertEquals([body.batch.batch_number, body.batch.cards.map((card: any) => card.programme.id)], [2, ["VOL-06"]]);
  assertEquals(body.batch.earlier.length, 2);
  assertEquals(s.store.batches.length, 2);
});

Deno.test("who may ask for more", async () => {
  const s = await setup();
  moreProgrammes(s);
  await firstCardsAnswered(s);
  assertEquals((await ask(s, [], { as: null, body: { action: "more", conversation_id: s.conversationId } })).status, 401);
  // Someone else's conversation looks like one that doesn't exist.
  s.store.students[1].consent_given_at = NOW;
  const other = await ask(s, [], { as: BRAM, body: { action: "more", conversation_id: s.conversationId } });
  assertEquals([other.status, other.body.code], [404, "not_found"]);
  assertEquals(s.requests.length, 0);
  assertEquals(s.store.batches.length, 1);
});

Deno.test("why a programme was not for the student: only on a dislike, checked, and sent along with the next batch", async () => {
  const s = await setup();
  moreProgrammes(s);
  const first = await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  const [verge, forest] = first.body.batch.cards;
  const give = (card_id: unknown, reason: unknown, as?: string | null) =>
    ask(s, [], { as, body: { action: "reason", conversation_id: s.conversationId, card_id, reason } });

  // Not on a card without an answer, and not on a like.
  assertEquals((await give(forest.id, "Te ver weg.")).body, { ok: false, code: "not_found" });
  await reactTo(s, verge.id, "like");
  assertEquals((await give(verge.id, "Te ver weg.")).status, 404);

  await reactTo(s, forest.id, "dislike");
  const saved = await give(forest.id, "  Ik wil   liever iets met mensen.  ");
  assertEquals([saved.status, saved.body], [
    200,
    { ok: true, card: { id: forest.id, reaction: "dislike", dislike_reason: "Ik wil liever iets met mensen." } },
  ]);
  assertEquals(s.requests.length, 0);

  // Checked before it is saved, and only for the student's own card.
  assertEquals((await give(forest.id, "a".repeat(301))).status, 400);
  assertEquals((await give(forest.id, "Mail me op anna@example.org")).body, { ok: false, code: "contact_details" });
  assertEquals((await give(forest.id, 12)).status, 400);
  assertEquals((await give("not-an-id", "Iets.")).status, 400);
  assertEquals((await give(forest.id, "Iets.", null)).status, 401);
  s.store.students[1].consent_given_at = NOW;
  assertEquals((await give(forest.id, "Iets.", BRAM)).body, { ok: false, code: "not_found" });
  assertEquals(s.store.batches[0].cards[1].dislike_reason, "Ik wil liever iets met mensen.");

  // The cards come back with it.
  assertEquals((await ask(s, [])).body.batch.cards[1].dislike_reason, "Ik wil liever iets met mensen.");

  // The next batch: Claude gets the reason next to what the disliked programme was like.
  await more(s, [{ json: { cards: [{ programme_id: "VOL-06", why: [line("Je legt hier heggen met een groep, buiten.", "v1p1")] }] } }]);
  const request = sentText(s.requests[0]);
  const seen = JSON.parse(request.slice(request.indexOf("<seen_before>") + "<seen_before>".length, request.indexOf("</seen_before>")));
  assertEquals(seen.disliked[0].student_reason, "Ik wil liever iets met mensen.");
  assertEquals(seen.liked[0].student_reason, undefined);

  // An empty reason takes it away, and so does a like over the dislike.
  assertEquals((await give(forest.id, "  ")).body.card.dislike_reason, null);
  await give(forest.id, "Te ver weg.");
  await reactTo(s, forest.id, "like");
  assertEquals(s.store.batches[0].cards[1].dislike_reason, null);
});

Deno.test("a card carries the translation, the logo and who can join that the sync made, when there are any", async () => {
  const s = await setup();
  s.store.extras.translations.push({ programme_id: "VOL-01", language: "nl", texts: { description: "Bomen planten met een vaste groep." } });
  s.store.extras.logos.push({ programme_id: "VOL-02", path: "VOL-02-0123456789ab.png" });
  const checked = s.store.programmes.find((programme) => programme.id === "VOL-02");
  if (checked) checked.who_can_join = "Students only";

  const { body } = await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  const [first, second] = body.batch.cards.map((card: any) => card.programme);
  assertEquals(first.translation, { language: "nl", texts: { description: "Bomen planten met een vaste groep." } });
  assertEquals([first.logo_path, first.who_can_join], [null, null]);
  assertEquals(second.translation, null);
  assertEquals([second.logo_path, second.who_can_join], ["VOL-02-0123456789ab.png", "Students only"]);
});

Deno.test("a card says how many students saved the programme, only from five on", async () => {
  const s = await setup();
  // The database never gives a number under five, but the code checks it again.
  s.store.extras.savedBy.push({ programme_id: "VOL-01", students: 4 }, { programme_id: "VOL-02", students: 12 });
  const { body } = await ask(s, [NO_SUMMER_SCHOOL, TWO_CARDS]);
  const [first, second] = body.batch.cards.map((card: any) => card.programme);
  assertEquals([first.id, first.saved_by], ["VOL-01", null]);
  assertEquals([second.id, second.saved_by], ["VOL-02", 12]);

  // The number is looked up again every time the cards are shown, so it stays current.
  s.store.extras.savedBy[1].students = 13;
  const again = await ask(s, []);
  assertEquals(again.body.batch.cards[1].programme.saved_by, 13);
});
