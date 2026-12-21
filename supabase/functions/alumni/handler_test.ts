import { assert, assertEquals } from "jsr:@std/assert@1";
import { emptyDraft } from "../_shared/analysis.ts";
import { type MemoryStore, memoryStore } from "../_shared/memory_store.ts";
import { programme } from "../_shared/test_programme.ts";
import { type AlumniRequestDelivery, type Deliver, formDelivery, toFormFields } from "./deliver.ts";
import { type AlumnusView, DAILY_ALUMNI_REQUEST_LIMIT, handleAlumni } from "./handler.ts";

const ANNA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BRAM = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const id = (number: number) => `cccccccc-cccc-4ccc-8ccc-${String(number).padStart(12, "0")}`;
const NOW = "2026-12-13T12:00:00.000Z";

type Setup = {
  store: MemoryStore;
  delivered: AlumniRequestDelivery[];
  conversationId: string;
  natureCard: string; // the card of VOL-01: Nature & Biodiversity
  energyCard: string; // the card of NET-01: Climate & Energy, and Policy & Governance as another field
};

// Anna has a conversation with two cards. Bram is signed in and has nothing. All alumni are
// invented.
async function setup(): Promise<Setup> {
  const store = memoryStore(() => new Date(NOW));
  store.students.push(
    { id: ANNA, email: "anna@example.com", language: "nl", consent_given_at: "2026-12-13T10:00:00.000Z" },
    { id: BRAM, email: "bram@example.com", language: "en", consent_given_at: "2026-12-13T10:00:00.000Z" },
  );
  store.programmes.push(
    programme(),
    programme({ id: "NET-01", name: "Netwerk groene studenten", type: "Network / community", main_field: "Climate & Energy", other_fields: ["Policy & Governance"] }),
    programme({ id: "CRS-01", name: "Cursus circulair ontwerpen", type: "Course / training", main_field: "Circular Economy & Materials" }),
  );
  store.alumni.push(
    alumnus(1, "Noor Voorbeeld", "Biodiversity, nature policy"),
    alumnus(2, "Daan Proef", "Energy transition, grid congestion"),
    alumnus(3, "Iris Test", "Circular economy, LCA"),
    alumnus(4, "Sam Verzonnen", "Sustainability"),
    alumnus(5, "Lotte Bedacht", "Natuurherstel"),
  );
  const conversation = await store.createConversation({ student_id: ANNA, route: "land", language: "nl" });
  const said = await store.addMessage({
    conversation_id: conversation.id,
    role: "student",
    text: "Ik ben graag buiten bezig.",
    blocks: [{ type: "text", text: "Ik ben graag buiten bezig." }],
    step: 2,
  });
  const analysis = await store.addAnalysis({
    ...emptyDraft(),
    points: [{
      id: "v1p1", category: "enjoy", text: "Je bent graag buiten bezig.", quote: "graag buiten bezig", source: "message",
      message_id: said.id, field: null, corrected_text: null, corrected_at: null,
    }],
    conversation_id: conversation.id,
    version: 1,
    route: "land",
    written_by: "guide",
    confirmed_at: "2026-12-13T11:00:00.000Z",
  });
  const batch = await store.saveBatch(
    {
      conversation_id: conversation.id, analysis_id: analysis.id, batch_number: 1, total: 3, candidates: 3, model: null, usage: null,
      filters: { languages: [], locations: [], hours_per_week: null, paid_only: false, not_a_student: false, exclusions: [], removed: { language: 0, location: 0, hours: 0, paid: 0, study: 0, avoid: 0 } },
    },
    [
      { programme_id: "VOL-01", why: [{ text: "Je bent hier buiten bezig.", point_id: "v1p1" }] },
      { programme_id: "NET-01", why: [{ text: "Je doet dit samen met anderen buiten.", point_id: "v1p1" }] },
    ],
  );
  return { store, delivered: [], conversationId: conversation.id, natureCard: batch.cards[0].id, energyCard: batch.cards[1].id };
}

function alumnus(number: number, name: string, interests: string) {
  return {
    id: id(number),
    full_name: name,
    bachelor: "BSc Voorbeeld",
    master: number % 2 ? "MSc Voorbeeld" : null,
    current_occupation: `Functie ${number} bij een voorbeeldorganisatie`,
    previous_occupation: null,
    fields_of_interest: interests,
    linkedin_url: `https://www.linkedin.com/in/voorbeeld-${number}`,
  };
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
  const response = await handleAlumni(
    new Request("http://localhost/alumni", { method: "POST", body: JSON.stringify(body) }),
    {
      environment: options.environment ?? "test",
      findStudentId: () => Promise.resolve(options.as === undefined ? ANNA : options.as),
      store: s.store,
      deliver,
      now: () => new Date(NOW),
    },
  );
  return { status: response.status, body: await response.json() };
}

const list = async (s: Setup) => (await ask(s, { conversation_id: s.conversationId })).body.alumni as AlumnusView[];
const names = (alumni: AlumnusView[]) => alumni.map((one) => one.name).sort();

// A complete request for Noor, from the nature card.
const request = (s: Setup, changes: Record<string, unknown> = {}) => ({
  action: "request",
  conversation_id: s.conversationId,
  card_id: s.natureCard,
  alumnus_id: id(1),
  field: "Nature & Biodiversity",
  name: "Anna de Student",
  study: "BSc Global Sustainability Science",
  question: "Hoe ben je in dit werk terechtgekomen?",
  ...changes,
});

Deno.test("alumni are only for a signed-in student, and only for their own conversation", async () => {
  const s = await setup();
  const visitor = await ask(s, { conversation_id: s.conversationId }, { as: null });
  assertEquals([visitor.status, visitor.body], [401, { ok: false, code: "not_signed_in" }]);
  const other = await ask(s, { conversation_id: s.conversationId }, { as: BRAM });
  assertEquals([other.status, other.body], [404, { ok: false, code: "not_found" }]);
  const stolen = await ask(s, request(s), { as: BRAM });
  assertEquals([stolen.status, stolen.body], [404, { ok: false, code: "not_found" }]);
  assertEquals(s.store.alumniRequests.length, 0);
});

Deno.test("a malformed question is refused", async () => {
  const s = await setup();
  assertEquals((await ask(s, ["not", "an", "object"])).body, { ok: false, code: "invalid_request" });
  assertEquals((await ask(s, {})).body, { ok: false, code: "invalid_request" });
  assertEquals((await ask(s, { conversation_id: "nope" })).body, { ok: false, code: "invalid_request" });
  assertEquals((await ask(s, { conversation_id: s.conversationId, action: "delete" })).body, { ok: false, code: "invalid_request" });
});

Deno.test("the list holds the alumni who belong to a field of the student's cards, with those fields", async () => {
  const s = await setup();
  const alumni = await list(s);
  // Iris (circular) and Sam (only "sustainability") belong to no field of Anna's two cards.
  assertEquals(names(alumni), ["Daan Proef", "Lotte Bedacht", "Noor Voorbeeld"]);
  const fields = Object.fromEntries(alumni.map((one) => [one.name, one.fields]));
  // Noor wrote about nature and about policy. Policy is another field of the energy card.
  assertEquals(fields["Noor Voorbeeld"], ["Nature & Biodiversity", "Policy & Governance"]);
  assertEquals(fields["Daan Proef"], ["Climate & Energy"]);
  assertEquals(fields["Lotte Bedacht"], ["Nature & Biodiversity"]);
});

Deno.test("an alumnus is shown with what the guide holds of them, which is never a phone number or an email address", async () => {
  const s = await setup();
  const noor = (await list(s)).find((one) => one.name === "Noor Voorbeeld")!;
  assertEquals(noor, {
    id: id(1),
    name: "Noor Voorbeeld",
    current_occupation: "Functie 1 bij een voorbeeldorganisatie",
    previous_occupation: null,
    bachelor: "BSc Voorbeeld",
    master: "MSc Voorbeeld",
    interests: "Biodiversity, nature policy",
    linkedin_url: "https://www.linkedin.com/in/voorbeeld-1",
    fields: ["Nature & Biodiversity", "Policy & Governance"],
    requested: null,
  });
});

Deno.test("the order is steady for one student and not the same for every student", async () => {
  const s = await setup();
  const first = (await list(s)).map((one) => one.id);
  assertEquals((await list(s)).map((one) => one.id), first);
  // With forty alumni in one field, two students would only get the same order by a rare accident.
  for (let number = 10; number < 50; number++) s.store.alumni.push(alumnus(number, `Alumnus ${number}`, "Biodiversity"));
  const conversation = await s.store.createConversation({ student_id: BRAM, route: "land", language: "en" });
  s.store.batches.push({ ...structuredClone(s.store.batches[0]), id: id(900), conversation_id: conversation.id });
  const anna = (await list(s)).map((one) => one.id);
  const bram = ((await ask(s, { conversation_id: conversation.id }, { as: BRAM })).body.alumni as AlumnusView[]).map((one) => one.id);
  assertEquals([...anna].sort(), [...bram].sort());
  assert(anna.join() !== bram.join());
});

Deno.test("before there are cards there are no alumni to show", async () => {
  const s = await setup();
  s.store.batches.length = 0;
  assertEquals((await ask(s, { conversation_id: s.conversationId })).body, { ok: true, alumni: [] });
});

Deno.test("a request is saved and handed to the team's flow, with the student's own name, study and question", async () => {
  const s = await setup();
  const answer = await ask(s, request(s, { question: "  Hoe ben je in dit werk terechtgekomen?  " }));
  assertEquals([answer.status, answer.body], [200, { ok: true, delivered: true }]);
  assertEquals(s.delivered, [{
    environment: "test",
    requested_at: NOW,
    student_name: "Anna de Student",
    student_email: "anna@example.com",
    study: "BSc Global Sustainability Science",
    language: "nl",
    question: "Hoe ben je in dit werk terechtgekomen?",
    field: "Nature & Biodiversity",
    alumnus_name: "Noor Voorbeeld",
    programme_name: "Bermbeheer met vrijwilligers",
  }]);
  const [saved] = s.store.alumniRequests;
  assertEquals(
    [saved.student_id, saved.alumnus_id, saved.conversation_id, saved.programme_id, saved.field, saved.question, saved.error],
    [ANNA, id(1), s.conversationId, "VOL-01", "Nature & Biodiversity", "Hoe ben je in dit werk terechtgekomen?", null],
  );
  assertEquals(saved.delivered_at, NOW);
  // The name and the study are passed on and not kept.
  assert(!JSON.stringify(saved).includes("Anna de Student"));
  assert(!JSON.stringify(saved).includes("Global Sustainability Science"));
  const noor = (await list(s)).find((one) => one.name === "Noor Voorbeeld")!;
  assertEquals(noor.requested, "sent");
});

Deno.test("the form gets the columns of the alumni-linking tab", () => {
  const fields = toFormFields({
    environment: "live", requested_at: NOW, student_name: "Anna de Student", student_email: "anna@example.com",
    study: "BSc Voorbeeld", language: "nl", question: "Een vraag.", field: "Nature & Biodiversity",
    alumnus_name: "Noor Voorbeeld", programme_name: "Bermbeheer met vrijwilligers",
  });
  assertEquals(fields, {
    "source": "Impact Connect guide (live)",
    "requested_at": NOW,
    "Student": "Anna de Student",
    "E-mail student": "anna@example.com",
    "Studie": "BSc Voorbeeld",
    "Vraag": "Een vraag.",
    "Thema's": "Nature & Biodiversity",
    "Kandidaten": "Noor Voorbeeld",
    "programme": "Bermbeheer met vrijwilligers",
    "language": "nl",
  });
});

Deno.test("without the form's address nothing is sent: saved and said so on test, refused on live", async () => {
  const s = await setup();
  const notConfigured = formDelivery(undefined);
  const onTest = await ask(s, request(s), { deliver: notConfigured });
  assertEquals([onTest.status, onTest.body], [200, { ok: true, delivered: false, stub: true }]);
  assertEquals(s.store.alumniRequests.length, 1);
  assertEquals(s.store.alumniRequests[0].delivered_at, null);
  assert(s.store.alumniRequests[0].error?.includes("ALUMNI_REQUEST_URL"));
  assertEquals((await list(s)).find((one) => one.id === id(1))!.requested, "not_sent");

  const onLive = await ask(s, request(s, { alumnus_id: id(5) }), { deliver: notConfigured, environment: "live" });
  assertEquals([onLive.status, onLive.body], [503, { ok: false, code: "not_configured" }]);
});

Deno.test("the form is called with the request, and a refusal by the form is an error for the student", async () => {
  const s = await setup();
  const calls: { url: string; body: unknown }[] = [];
  const deliver = formDelivery("https://example.org/form", (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    return Promise.resolve(new Response("ok"));
  });
  assertEquals((await ask(s, request(s), { deliver })).body, { ok: true, delivered: true });
  assertEquals(calls.length, 1);
  assertEquals(calls[0].url, "https://example.org/form");
  assertEquals((calls[0].body as Record<string, string>)["Kandidaten"], "Noor Voorbeeld");

  const broken = formDelivery("https://example.org/form", () => Promise.resolve(new Response("no", { status: 500 })));
  const failed = await ask(s, request(s, { alumnus_id: id(5) }), { deliver: broken });
  assertEquals([failed.status, failed.body], [502, { ok: false, code: "delivery_failed" }]);
  const saved = s.store.alumniRequests.find((row) => row.alumnus_id === id(5))!;
  assertEquals(saved.delivered_at, null);
  assert(saved.error?.includes("500"));
});

Deno.test("a request that was not sent can be tried again, and uses the same row", async () => {
  const s = await setup();
  const broken: Deliver = () => Promise.reject(new Error("The form is down."));
  assertEquals((await ask(s, request(s), { deliver: broken })).body, { ok: false, code: "delivery_failed" });
  const again = await ask(s, request(s, { question: "Mijn vraag, iets anders gezegd." }));
  assertEquals(again.body, { ok: true, delivered: true });
  assertEquals(s.store.alumniRequests.length, 1);
  assertEquals([s.store.alumniRequests[0].question, s.store.alumniRequests[0].error], ["Mijn vraag, iets anders gezegd.", null]);
  assertEquals(s.delivered.length, 1);
});

Deno.test("a student asks an alumnus once", async () => {
  const s = await setup();
  await ask(s, request(s));
  const second = await ask(s, request(s));
  assertEquals([second.status, second.body], [409, { ok: false, code: "already_requested" }]);
  assertEquals(s.delivered.length, 1);
});

Deno.test("a request needs a name, a study and a question, and none of them too long", async () => {
  const s = await setup();
  for (const missing of ["name", "study", "question"]) {
    assertEquals((await ask(s, request(s, { [missing]: "   " }))).body, { ok: false, code: "incomplete" }, missing);
    assertEquals((await ask(s, request(s, { [missing]: 12 }))).body, { ok: false, code: "invalid_request" }, missing);
  }
  assertEquals((await ask(s, request(s, { name: "x".repeat(101) }))).body, { ok: false, code: "too_long" });
  assertEquals((await ask(s, request(s, { study: "x".repeat(151) }))).body, { ok: false, code: "too_long" });
  assertEquals((await ask(s, request(s, { question: "x".repeat(1001) }))).body, { ok: false, code: "too_long" });
  assertEquals(s.store.alumniRequests.length, 0);
  assertEquals(s.delivered.length, 0);
});

Deno.test("a request is only for an alumnus the student was shown under that card", async () => {
  const s = await setup();
  // Daan belongs to Climate & Energy, which is not a field of the nature card.
  assertEquals((await ask(s, request(s, { alumnus_id: id(2), field: "Climate & Energy" }))).body, { ok: false, code: "invalid_request" });
  // Noor belongs to nature, but not to Climate & Energy.
  assertEquals((await ask(s, request(s, { card_id: s.energyCard, field: "Climate & Energy" }))).body, { ok: false, code: "invalid_request" });
  // Iris belongs to no field of either card.
  assertEquals((await ask(s, request(s, { alumnus_id: id(3), field: "Nature & Biodiversity" }))).body, { ok: false, code: "invalid_request" });
  // Through another field of the energy card Noor can be asked.
  assertEquals((await ask(s, request(s, { card_id: s.energyCard, field: "Policy & Governance" }))).body, { ok: true, delivered: true });
  assertEquals(s.store.alumniRequests[0].programme_id, "NET-01");
});

Deno.test("a card of another conversation, a card that is gone and an alumnus who left are refused", async () => {
  const s = await setup();
  const unknownCard = await ask(s, request(s, { card_id: id(777) }));
  assertEquals([unknownCard.status, unknownCard.body], [404, { ok: false, code: "not_found" }]);
  const unknownAlumnus = await ask(s, request(s, { alumnus_id: id(778) }));
  assertEquals([unknownAlumnus.status, unknownAlumnus.body], [404, { ok: false, code: "alumnus_not_found" }]);
  assertEquals((await ask(s, request(s, { card_id: "nope" }))).body, { ok: false, code: "invalid_request" });
  assertEquals((await ask(s, request(s, { alumnus_id: 5 }))).body, { ok: false, code: "invalid_request" });
  assertEquals((await ask(s, request(s, { field: null }))).body, { ok: false, code: "invalid_request" });
  assertEquals(s.delivered.length, 0);
});

Deno.test("a student can ask a few alumni a day and no more", async () => {
  const s = await setup();
  for (let number = 10; number < 14; number++) s.store.alumni.push(alumnus(number, `Alumnus ${number}`, "Biodiversity"));
  for (let count = 0; count < DAILY_ALUMNI_REQUEST_LIMIT; count++) {
    assertEquals((await ask(s, request(s, { alumnus_id: id(10 + count) }))).body, { ok: true, delivered: true });
  }
  const next = await ask(s, request(s, { alumnus_id: id(13) }));
  assertEquals([next.status, next.body], [429, { ok: false, code: "daily_limit" }]);
  assertEquals(s.store.alumniRequests.length, DAILY_ALUMNI_REQUEST_LIMIT);
  // A day later there is room again.
  for (const row of s.store.alumniRequests) row.created_at = "2026-12-12T11:00:00.000Z";
  assertEquals((await ask(s, request(s, { alumnus_id: id(13) }))).body, { ok: true, delivered: true });
});

Deno.test("only POST is answered, and a browser's preflight gets the headers it needs", async () => {
  const s = await setup();
  const dependencies = { environment: "test", findStudentId: () => Promise.resolve(ANNA), store: s.store, deliver: formDelivery(undefined) };
  const preflight = await handleAlumni(new Request("http://localhost/alumni", { method: "OPTIONS" }), dependencies);
  assertEquals(preflight.status, 200);
  assert(preflight.headers.get("Access-Control-Allow-Origin") !== null);
  const get = await handleAlumni(new Request("http://localhost/alumni"), dependencies);
  assertEquals(get.status, 405);
});
