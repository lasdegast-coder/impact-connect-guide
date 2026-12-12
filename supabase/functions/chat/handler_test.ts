import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { ModelError } from "../_shared/claude.ts";
import { DAILY_MESSAGE_LIMIT, handleChat, SHOW_NOTE } from "./handler.ts";
import { notesIn, OTHER_STUDENT_ID, readAnswer, type Scripted, STUDENT_ID, world, type World } from "./test_helpers.ts";

const OPENING: Scripted = { text: "Welkom! Wat maakte dat je dit gesprek nu wilde voeren?" };

// Starts a conversation and returns its id.
async function started(w: World, route = "island"): Promise<string> {
  const answer = await w.send({ action: "start", route, language: "nl" });
  return (answer.done!.conversation as { id: string }).id;
}

const energyPoint = { category: "energy", text: "Je krijgt energie van veldwerk.", quote: "ik vergat de tijd tijdens veldwerk", field: null };
const timePoint = { category: "time", text: "Je hebt ongeveer 8 uur per week.", quote: "8 uur per week", field: null };

// Who gets in -----------------------------------------------------------------------------------------

Deno.test("chat answers the browser's CORS preflight and only accepts POST", async () => {
  const w = world();
  const preflight = await handleChat(new Request("http://localhost/chat", { method: "OPTIONS" }), w.dependencies);
  assertEquals(preflight.headers.get("Access-Control-Allow-Origin"), "*");
  const get = await readAnswer(await handleChat(new Request("http://localhost/chat"), w.dependencies));
  assertEquals([get.status, get.body], [405, { ok: false, code: "invalid_request" }]);
});

Deno.test("a visitor who isn't signed in gets nothing", async () => {
  const w = world([OPENING]);
  const answer = await w.send({ action: "start", route: "island", language: "nl" }, null);
  assertEquals([answer.status, answer.body], [401, { ok: false, code: "not_signed_in" }]);
  assertEquals(w.store.conversations.length, 0);
  assertEquals(w.requests.length, 0);
});

Deno.test("without consent on the start screen nothing is stored or sent to Claude", async () => {
  const w = world([OPENING], { consent: false });
  const answer = await w.send({ action: "start", route: "island", language: "nl" });
  assertEquals([answer.status, answer.body], [403, { ok: false, code: "no_consent" }]);
  assertEquals(w.store.conversations.length, 0);
  assertEquals(w.requests.length, 0);
});

Deno.test("an unknown action, route or language is refused", async () => {
  const w = world();
  assertEquals((await w.send({ action: "dance" })).status, 400);
  assertEquals((await w.send({ action: "start", route: "mountain", language: "nl" })).status, 400);
  assertEquals((await w.send({ action: "start", route: "island", language: "fr" })).status, 400);
  assertEquals((await w.send({ action: "message", conversation_id: "not-an-id", text: "hoi" })).status, 400);
});

Deno.test("when the student switches the website to another language, the guide is told once and follows", async () => {
  const w = world([OPENING, { text: "Fieldwork, then. What made that moment good?" }, { text: "Clear. And how much time do you have?" }, { text: "Helder." }]);
  const id = await started(w);

  // The website is now in English. The conversation was started in Dutch.
  await w.send({ action: "message", conversation_id: id, text: "I lost track of time during fieldwork.", language: "en" });
  assertEquals(w.store.conversations[0].language, "en");
  const told = "The student switched the website to English. Write in English from this message on.";
  assertEquals(w.store.messages.filter((row) => row.role === "note" && row.text === told).length, 1);
  assert(notesIn(w.requests[1]).some((note) => note.includes(told)));
  // What was said before is not touched.
  assertEquals(w.store.messages[1].text, OPENING.text);

  // The next message in the same language needs no new note, and a page that names no language changes nothing.
  await w.send({ action: "message", conversation_id: id, text: "About eight hours a week.", language: "en" });
  await w.send({ action: "message", conversation_id: id, text: "Dat is het." });
  assertEquals(w.store.messages.filter((row) => row.role === "note" && row.text?.startsWith("The student switched")).length, 1);
  assertEquals(w.store.conversations[0].language, "en");

  // A language the website doesn't have is refused, and nothing is saved.
  const before = w.store.messages.length;
  assertEquals((await w.send({ action: "message", conversation_id: id, text: "Bonjour", language: "fr" })).body, { ok: false, code: "invalid_request" });
  assertEquals(w.store.messages.length, before);
});

Deno.test("a student can't reach another student's conversation", async () => {
  const w = world([OPENING]);
  const id = await started(w);
  for (const body of [
    { action: "message", conversation_id: id, text: "hoi" },
    { action: "retry", conversation_id: id },
    { action: "show", conversation_id: id },
    { action: "open", conversation_id: id, screen: "analysis" },
    { action: "correct", conversation_id: id, point_id: "v1p1", text: "anders" },
    { action: "confirm", conversation_id: id },
    { action: "choose", conversation_id: id, choice: "unsure" },
  ]) {
    const answer = await w.send(body, OTHER_STUDENT_ID);
    assertEquals([body.action, answer.status, answer.body], [body.action, 404, { ok: false, code: "not_found" }]);
  }
  assertEquals(w.requests.length, 1);
});

// Starting --------------------------------------------------------------------------------------------

Deno.test("start opens a conversation and streams the guide's first message", async () => {
  const w = world([OPENING]);
  const answer = await w.send({ action: "start", route: "land", language: "nl" });
  assertEquals(answer.status, 200);
  assertEquals(answer.text, OPENING.text);
  assertEquals(answer.done!.text, OPENING.text);
  assertEquals(answer.done!.experience_read, null);

  const [conversation] = w.store.conversations;
  assertEquals([conversation.student_id, conversation.route, conversation.language, conversation.step], [STUDENT_ID, "land", "nl", 2]);
  assertEquals(w.store.messages.map((row) => row.role), ["note", "guide"]);
  assertEquals(w.store.messages[1].text, OPENING.text);

  // What Claude was sent: the common rules (reusable), the rules of this route, the tool, and one note.
  const [request] = w.requests;
  assertEquals(request.system.length, 2);
  assertEquals(request.system[0].cache, true);
  assertStringIncludes(request.system[1].text, "route: land");
  assertEquals(request.tools?.map((tool) => tool.name), ["update_analysis"]);
  assertEquals(request.messages.length, 1);
  assertStringIncludes(notesIn(request)[0], "Route chosen by the student: land. Website language: Dutch.");
});

Deno.test("starting again closes the earlier conversation", async () => {
  const w = world([OPENING, OPENING]);
  const first = await started(w);
  const second = await started(w, "on_track");
  assert(w.store.conversations.find((row) => row.id === first)!.ended_at !== null);
  assertEquals(w.store.conversations.find((row) => row.id === second)!.ended_at, null);
  const answer = await w.send({ action: "message", conversation_id: first, text: "hoi" });
  assertEquals([answer.status, answer.body], [409, { ok: false, code: "ended" }]);
});

Deno.test("a CV is cleaned, read once and not kept, and only points with a literal quote reach the analysis", async () => {
  const cv = "Anna Jansen, anna@student.uu.nl, 06-12345678\nStage bij Waterschap Rijnland: meetcampagne grondwater opgezet.\nHobby: zeilen op het IJsselmeer.";
  const w = world([
    {
      json: {
        points: [
          { text: "Je liep stage bij een waterschap, waar je een meetcampagne opzette.", quote: "Stage bij Waterschap Rijnland: meetcampagne grondwater opgezet." },
          { text: "Je werkte bij Shell.", quote: "Werkstudent bij Shell" },
        ],
      },
    },
    OPENING,
  ]);
  const answer = await w.send({ action: "start", route: "on_track", language: "nl", experience_text: cv });
  assertEquals(answer.done!.experience_read, true);

  // Claude never saw the email address or the phone number.
  const sentToClaude = JSON.stringify(w.requests[0].messages);
  assert(!sentToClaude.includes("anna@student.uu.nl") && !sentToClaude.includes("06-12345678"));
  assertStringIncludes(sentToClaude, "Stage bij Waterschap Rijnland");
  assert(w.requests[0].jsonSchema !== undefined);

  const [analysis] = w.store.analyses;
  assertEquals(analysis.points.map((point) => [point.source, point.category, point.quote]), [
    ["cv", "experience", "Stage bij Waterschap Rijnland: meetcampagne grondwater opgezet."],
  ]);
  // Nothing that was saved holds the parts of the CV that were not quoted.
  const saved = JSON.stringify([w.store.messages, w.store.analyses, w.store.conversations]);
  assert(!saved.includes("zeilen op het IJsselmeer") && !saved.includes("Anna Jansen"));
  // The guide is told which points were recorded, not the CV itself.
  const note = notesIn(w.requests[1])[0];
  assertStringIncludes(note, "v1p1 (experience): Je liep stage bij een waterschap");
  assert(!note.includes("zeilen"));
  // What reading the CV cost is kept with the first note.
  assertEquals((answer.done!.analysis as { version: number }).version, 1);
});

Deno.test("when the CV can't be read the conversation still starts", async () => {
  const w = world([{ error: new ModelError("busy", "busy") }, OPENING]);
  const answer = await w.send({ action: "start", route: "island", language: "en", experience_text: "Some experience." });
  assertEquals(answer.done!.experience_read, false);
  assertEquals(answer.text, OPENING.text);
  assertEquals(w.store.analyses.length, 0);
  assertStringIncludes(notesIn(w.requests[1])[0], "nothing could be recorded");
});

// Talking ---------------------------------------------------------------------------------------------

Deno.test("a message is saved, the guide records what was said and answers after the tool result", async () => {
  const w = world([
    OPENING,
    { text: "Even noteren.", tool: { add_points: [energyPoint, { ...energyPoint, text: "Je bent een geboren leider.", quote: "ik ben een geboren leider" }] } },
    { text: "Veldwerk dus. Wat maakte dat moment goed?" },
  ]);
  const id = await started(w);
  const answer = await w.send({ action: "message", conversation_id: id, text: "  Ik vergat de tijd tijdens veldwerk in Zeeland.\r\n" });

  // The browser first saw "Even noteren.", which was cleared when the tool call came.
  assertEquals(answer.events.filter((event) => event.type === "reset").length, 1);
  assertEquals(answer.text, "Veldwerk dus. Wat maakte dat moment goed?");
  assertEquals(answer.done!.text, answer.text);

  assertEquals(w.store.messages.map((row) => [row.role, row.text]), [
    ["note", w.store.messages[0].text],
    ["guide", OPENING.text],
    ["student", "Ik vergat de tijd tijdens veldwerk in Zeeland."],
    ["guide", null],
    ["tool_result", null],
    ["guide", "Veldwerk dus. Wat maakte dat moment goed?"],
  ]);

  // Only the point with a literal quote was saved, with the student's own typing and message.
  const [analysis] = w.store.analyses;
  assertEquals(analysis.points.length, 1);
  assertEquals(analysis.points[0].quote, "Ik vergat de tijd tijdens veldwerk");
  assertEquals(analysis.points[0].message_id, w.store.messages[2].id);
  assertEquals([analysis.version, analysis.written_by, analysis.confirmed_at], [1, "guide", null]);

  // The guide was told what was dropped, what is still missing and how far the round is.
  const toolAnswer = JSON.parse(String(w.store.messages[4].blocks[0].content));
  assertEquals(toolAnswer.added, [{ id: "v1p1", category: "energy" }]);
  assertEquals(toolAnswer.dropped.length, 1);
  assertStringIncludes(toolAnswer.dropped[0].why, "word for word");
  assertEquals([toolAnswer.answers_given, toolAnswer.presented], [1, false]);
  // No limit is named: how long the round takes is not decided by a count.
  assertEquals("answer_limit" in toolAnswer, false);
  assert(toolAnswer.still_missing.includes("time") && !toolAnswer.still_missing.includes("energy"));
  // And which subjects the conversation has not touched yet, so it doesn't offer a list of labels.
  assertEquals(toolAnswer.not_yet_talked_about, ["what_they_are_good_at", "direction", "kind_of_opportunity", "what_they_dont_want"]);

  // The conversation goes back to Claude exactly as it was saved, in order, reasoning included.
  const last = w.requests[2].messages;
  assertEquals(last.map((message) => message.role), ["user", "assistant", "user", "assistant", "user"]);
  assertEquals(last[3].content.map((block) => block.type), ["thinking", "text", "tool_use"]);
  assertEquals(last[3].content[0].signature, "signature-2");
  assertEquals(last[4].content[0].tool_use_id, last[3].content[2].id);
  assertEquals(w.store.conversations[0].guide_turns, 1);
});

Deno.test("the guide can't quote its own words or a note from the website", async () => {
  const w = world([
    OPENING,
    {
      tool: {
        add_points: [
          { category: "enjoy", text: "Je wilde dit gesprek nu voeren.", quote: "Wat maakte dat je dit gesprek nu wilde voeren", field: null },
          { category: "enjoy", text: "Je koos de eilandroute.", quote: "Route chosen by the student: island", field: null },
        ],
      },
    },
    { text: "Vertel eens." },
  ]);
  const id = await started(w);
  await w.send({ action: "message", conversation_id: id, text: "Geen idee eigenlijk." });
  assertEquals(w.store.analyses.length, 0);
  const toolAnswer = JSON.parse(String(w.store.messages[4].blocks[0].content));
  assertEquals([toolAnswer.saved, toolAnswer.dropped.length], [false, 2]);
});

Deno.test("a broken tool call is not carried out, the guide is told and can try again", async () => {
  const w = world([OPENING, { rawTool: { add_points: [{ category: "energy" }] } }, { text: "Vertel eens meer." }]);
  const id = await started(w);
  const answer = await w.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk." });
  assertEquals(answer.text, "Vertel eens meer.");
  assertEquals(w.store.analyses.length, 0);
  const result = w.store.messages[4].blocks[0];
  assertEquals(result.is_error, true);
  assertStringIncludes(String(result.content), "INVALID_JSON");
});

Deno.test("presenting the analysis moves the student to step 3", async () => {
  const w = world([
    OPENING,
    { tool: { add_points: [energyPoint], present: true } },
    { text: "Dit is wat ik van je heb begrepen." },
  ]);
  const id = await started(w);
  const answer = await w.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk." });
  const conversation = answer.done!.conversation as { step: number; presented_at: string | null };
  assertEquals(conversation.step, 3);
  assert(conversation.presented_at !== null);
  assertEquals(JSON.parse(String(w.store.messages[4].blocks[0].content)).presented, true);
});

Deno.test("an analysis without points can't be presented", async () => {
  const w = world([OPENING, { tool: { present: true } }, { text: "Vertel eerst iets meer." }]);
  const id = await started(w);
  const answer = await w.send({ action: "message", conversation_id: id, text: "idk" });
  assertEquals((answer.done!.conversation as { step: number }).step, 2);
  assertStringIncludes(JSON.parse(String(w.store.messages[4].blocks[0].content)).remark, "no points");
});

Deno.test("the question round has no limit on the number of answers: the guide is not told to stop and nothing is shown on its own", async () => {
  const answers = 20;
  const w = world([
    OPENING,
    { tool: { add_points: [energyPoint] } },
    ...Array.from({ length: answers }, (_, number) => ({ text: `Vraag ${number + 2}?` })),
  ]);
  const id = await started(w, "on_track"); // the shortest route
  let last = await w.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk." });
  for (let count = 1; count < answers; count++) {
    last = await w.send({ action: "message", conversation_id: id, text: `Antwoord ${count + 1}.` });
  }
  const conversation = last.done!.conversation as { step: number; presented_at: string | null };
  assertEquals([conversation.step, conversation.presented_at], [2, null]);
  // The only note is the one from the start: the website never tells the guide to stop.
  assertEquals(notesIn(w.requests.at(-1)!).length, 1);
  assertEquals(w.store.messages.filter((row) => row.role === "student").length, answers);
});

Deno.test("the button shows the analysis as it is, and the guide is told and writes the message that goes with it", async () => {
  const summary = "Dit is wat ik tot nu toe van je heb begrepen. Je kunt altijd terugkomen om meer te vertellen.";
  const w = world([
    OPENING,
    { tool: { add_points: [energyPoint] } },
    { text: "En hoeveel tijd heb je?" },
    { tool: { present: true } },
    { text: summary },
  ]);
  const id = await started(w);
  await w.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk." });
  assertEquals(w.store.conversations[0].presented_at, null);

  const shown = await w.send({ action: "show", conversation_id: id });
  const conversation = shown.done!.conversation as { step: number; presented_at: string | null };
  assertEquals(conversation.step, 3);
  assert(conversation.presented_at !== null);
  assertEquals(shown.done!.text, summary);
  assertEquals((shown.done!.analysis as { points: unknown[] }).points.length, 1);
  // The guide heard it from the website. Nothing was put in the student's mouth.
  assert(notesIn(w.requests.at(-1)!).some((note) => note.includes(SHOW_NOTE)));
  assertEquals(w.store.messages.filter((row) => row.role === "student").length, 1);
  assertEquals(w.store.messages.filter((row) => row.role === "note" && row.text === SHOW_NOTE).length, 1);
});

Deno.test("the button works whatever the guide does: also when it asks on, and when Claude can't answer", async () => {
  // The guide ignores the note and asks another question. The analysis is on screen anyway.
  const ignoring = world([
    OPENING,
    { tool: { add_points: [energyPoint] } },
    { text: "En hoeveel tijd heb je?" },
    { text: "Nog één vraag: waar woon je?" },
  ]);
  let id = await started(ignoring);
  await ignoring.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk." });
  const shown = await ignoring.send({ action: "show", conversation_id: id });
  assertEquals((shown.done!.conversation as { step: number }).step, 3);
  assert(ignoring.store.conversations[0].presented_at !== null);

  // Claude is busy. The analysis is on screen anyway, and the guide's message can be tried again.
  const busy = world([
    OPENING,
    { tool: { add_points: [energyPoint] } },
    { text: "En hoeveel tijd heb je?" },
    { error: new ModelError("busy", "busy") },
    { text: "Dit is wat ik van je heb begrepen." },
  ]);
  id = await started(busy);
  await busy.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk." });
  const failed = await busy.send({ action: "show", conversation_id: id });
  const last = failed.events.at(-1)!;
  assertEquals([last.type, last.code], ["error", "busy"]);
  assertEquals((last.conversation as { step: number }).step, 3);
  assert(busy.store.conversations[0].presented_at !== null);

  const retried = await busy.send({ action: "retry", conversation_id: id });
  assertEquals(retried.text, "Dit is wat ik van je heb begrepen.");
  assertEquals((retried.done!.conversation as { step: number }).step, 3);
  assertEquals(busy.store.messages.filter((row) => row.text === SHOW_NOTE).length, 1);
});

Deno.test("the button needs something to show, and opens the screen again without Claude when the analysis was shown before", async () => {
  const w = world([
    OPENING,
    { text: "Vertel eens iets meer?" },
    { tool: { add_points: [energyPoint], present: true } },
    { text: "Dit is wat ik van je heb begrepen." },
    { text: "Goed dat je het aanvult." },
  ]);
  const id = await started(w);
  // Nothing is written down yet: there is nothing to show, and nothing changes.
  const empty = await w.send({ action: "show", conversation_id: id });
  assertEquals([empty.status, empty.body], [409, { ok: false, code: "nothing_to_show" }]);
  assertEquals([w.store.conversations[0].step, w.store.conversations[0].presented_at], [2, null]);
  assertEquals(w.requests.length, 1);

  await w.send({ action: "message", conversation_id: id, text: "idk" });
  await w.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk." });
  // The analysis was presented, and the student went back to the conversation.
  const back = await w.send({ action: "message", conversation_id: id, text: "Nog iets: ik werk graag buiten." });
  assertEquals((back.done!.conversation as { step: number }).step, 2);

  const calls = w.requests.length;
  const again = await w.send({ action: "show", conversation_id: id });
  assertEquals(again.status, 200);
  assertEquals((again.body!.conversation as { step: number }).step, 3);
  assertEquals((again.body!.analysis as { points: unknown[] }).points.length, 1);
  assertEquals(w.requests.length, calls);
  assertEquals(w.store.messages.filter((row) => row.text === SHOW_NOTE).length, 0);
});

Deno.test("the button asks the guide for a message, so it stops at the daily limit like every other answer", async () => {
  const w = world([OPENING, { tool: { add_points: [energyPoint] } }, { text: "En hoeveel tijd heb je?" }]);
  const id = await started(w);
  await w.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk." });
  for (let count = 0; count < DAILY_MESSAGE_LIMIT; count++) {
    await w.store.addMessage({ conversation_id: id, role: "student", text: "hoi", blocks: [{ type: "text", text: "hoi" }], step: 2 });
    await w.store.addMessage({ conversation_id: id, role: "guide", text: "hoi", blocks: [{ type: "text", text: "hoi" }], step: 2 });
  }
  const calls = w.requests.length;
  const refused = await w.send({ action: "show", conversation_id: id });
  assertEquals([refused.status, refused.body], [429, { ok: false, code: "daily_limit" }]);
  assertEquals(w.store.conversations[0].presented_at, null);
  assertEquals(w.requests.length, calls);
});

Deno.test("a student who keeps talking after the analysis returns to the conversation", async () => {
  const w = world([
    OPENING,
    { tool: { add_points: [energyPoint], present: true } },
    { text: "Dit is wat ik van je heb begrepen." },
    { text: "Goed dat je het zegt. Wat bedoel je precies?" },
  ]);
  const id = await started(w);
  await w.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk." });
  const answer = await w.send({ action: "message", conversation_id: id, text: "Dat klopt niet helemaal." });
  assertEquals((answer.done!.conversation as { step: number }).step, 2);
  // The website adds no note of its own here: only the one from the start is there.
  assertEquals(notesIn(w.requests[3]).length, 1);
});

// Limits and failures ---------------------------------------------------------------------------------

Deno.test("an empty or too long message is refused", async () => {
  const w = world([OPENING]);
  const id = await started(w);
  assertEquals((await w.send({ action: "message", conversation_id: id, text: "   " })).body, { ok: false, code: "invalid_request" });
  assertEquals((await w.send({ action: "message", conversation_id: id, text: "x".repeat(4001) })).body, { ok: false, code: "too_long" });
  assertEquals((await w.send({ action: "start", route: "island", language: "nl", experience_text: "x".repeat(20001) })).body, { ok: false, code: "too_long" });
  assertEquals(w.store.messages.filter((row) => row.role === "student").length, 0);
});

Deno.test("the daily message limit stops a student, and lifts after a day", async () => {
  const w = world([OPENING, { text: "Hoi!" }]);
  const id = await started(w);
  for (let count = 0; count < DAILY_MESSAGE_LIMIT; count++) {
    await w.store.addMessage({ conversation_id: id, role: "student", text: "hoi", blocks: [{ type: "text", text: "hoi" }], step: 2 });
    await w.store.addMessage({ conversation_id: id, role: "guide", text: "hoi", blocks: [{ type: "text", text: "hoi" }], step: 2 });
  }
  const refused = await w.send({ action: "message", conversation_id: id, text: "nog een" });
  assertEquals([refused.status, refused.body], [429, { ok: false, code: "daily_limit" }]);
  assertEquals(w.requests.length, 1);

  w.clock.now = new Date(w.clock.now.getTime() + 25 * 60 * 60 * 1000);
  const allowed = await w.send({ action: "message", conversation_id: id, text: "nog een" });
  assertEquals(allowed.text, "Hoi!");
});

Deno.test("a student can start a handful of conversations a day, not more", async () => {
  const w = world([OPENING, OPENING, OPENING, OPENING, OPENING]);
  for (let count = 0; count < 5; count++) await started(w);
  const answer = await w.send({ action: "start", route: "island", language: "nl" });
  assertEquals([answer.status, answer.body], [429, { ok: false, code: "daily_limit" }]);
});

Deno.test("when Claude is busy the message is kept and the turn can be tried again", async () => {
  const w = world([OPENING, { error: new ModelError("busy", "busy") }, { text: "Daar ben ik weer. Vertel." }]);
  const id = await started(w);
  const failed = await w.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk." });
  assertEquals(failed.events.at(-1)!.type, "error");
  assertEquals(failed.events.at(-1)!.code, "busy");
  assertEquals(w.store.messages.at(-1)!.role, "student");

  const retried = await w.send({ action: "retry", conversation_id: id });
  assertEquals(retried.text, "Daar ben ik weer. Vertel.");
  assertEquals(w.store.messages.filter((row) => row.role === "student").length, 1);

  // Trying again when nothing failed changes nothing and doesn't call Claude.
  const again = await w.send({ action: "retry", conversation_id: id });
  assertEquals(again.done!.text, "Daar ben ik weer. Vertel.");
  assertEquals(w.requests.length, 3);
});

Deno.test("when Claude declines, the student gets a kind fixed message that names help", async () => {
  const w = world([OPENING, { text: "Ik kan", stopReason: "refusal" }]);
  const id = await started(w);
  const answer = await w.send({ action: "message", conversation_id: id, text: "iets vreemds" });
  assertStringIncludes(answer.done!.text as string, "0800-0113");
  assertStringIncludes(answer.done!.text as string, "Plan adviesgesprek");
  assertEquals(w.store.messages.at(-1)!.text, answer.done!.text);
  assertEquals(w.store.messages.at(-1)!.blocks, [{ type: "text", text: answer.done!.text }]);
});

Deno.test("a tool call that was cut off is not carried out", async () => {
  const w = world([OPENING, { tool: { add_points: [energyPoint] }, stopReason: "max_tokens" }]);
  const id = await started(w);
  const answer = await w.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk." });
  assertEquals(answer.events.at(-1)!.code, "failed");
  assertEquals(w.store.analyses.length, 0);
});

Deno.test("a turn that broke off after a tool call is repaired before the conversation continues", async () => {
  const w = world([OPENING, { text: "Verder dan." }]);
  const id = await started(w);
  await w.store.addMessage({
    conversation_id: id,
    role: "guide",
    text: null,
    step: 2,
    blocks: [{ type: "tool_use", id: "toolu_lost", name: "update_analysis", input: {} }],
  });
  await w.send({ action: "message", conversation_id: id, text: "Ben je er nog?" });
  const sent = w.requests[1].messages;
  assertEquals(sent.map((message) => message.role), ["user", "assistant", "assistant", "user", "user"]);
  assertEquals(sent[3].content[0].tool_use_id, "toolu_lost");
  assertEquals(sent[3].content[0].is_error, true);
});

Deno.test("when Claude writes nothing after saving, the student still gets a message", async () => {
  const w = world([OPENING, { tool: { add_points: [energyPoint] } }, {}]);
  const id = await started(w);
  const answer = await w.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk." });
  assertEquals(answer.done!.text, "Ik heb het genoteerd. Wil je er nog iets aan toevoegen?");
  assertEquals(w.store.messages.at(-1)!.blocks.at(-1), { type: "text", text: answer.done!.text });
});

// Checking, confirming, choosing ----------------------------------------------------------------------

// A conversation with a presented analysis of two points.
async function presented(extra: Scripted[] = []): Promise<{ w: World; id: string }> {
  const w = world([
    OPENING,
    { tool: { add_points: [energyPoint, timePoint], present: true } },
    { text: "Dit is wat ik van je heb begrepen." },
    ...extra,
  ]);
  const id = await started(w);
  await w.send({ action: "message", conversation_id: id, text: "Ik vergat de tijd tijdens veldwerk, en ik heb 8 uur per week." });
  return { w, id };
}

Deno.test("the check screen opens only after the guide presented the analysis", async () => {
  const early = world([OPENING]);
  const earlyId = await started(early);
  for (const body of [
    { action: "open", conversation_id: earlyId, screen: "check" },
    { action: "correct", conversation_id: earlyId, point_id: "v1p1", text: "anders" },
    { action: "confirm", conversation_id: earlyId },
    { action: "choose", conversation_id: earlyId, choice: "recommendations" },
  ]) {
    const answer = await early.send(body);
    assertEquals([body.action, answer.status, answer.body], [body.action, 409, { ok: false, code: "not_presented" }]);
  }

  const { w, id } = await presented();
  const check = await w.send({ action: "open", conversation_id: id, screen: "check" });
  assertEquals((check.body!.conversation as { step: number }).step, 4);
  const back = await w.send({ action: "open", conversation_id: id, screen: "analysis" });
  assertEquals((back.body!.conversation as { step: number }).step, 3);
  assertEquals((await w.send({ action: "open", conversation_id: id, screen: "cards" })).status, 400);
});

Deno.test("a correction is a new version by the student that keeps the original quote", async () => {
  const { w, id } = await presented();
  const answer = await w.send({ action: "correct", conversation_id: id, point_id: "v1p2", text: "Eerder 12 uur, in de zomer meer." });
  assertEquals(answer.status, 200);
  const analysis = answer.body!.analysis as typeof w.store.analyses[number];
  assertEquals([analysis.version, analysis.written_by, analysis.confirmed_at], [2, "student", null]);
  const point = analysis.points.find((candidate) => candidate.id === "v1p2")!;
  assertEquals([point.text, point.quote, point.corrected_text], ["Je hebt ongeveer 8 uur per week.", "8 uur per week", "Eerder 12 uur, in de zomer meer."]);
  assertEquals((answer.body!.conversation as { step: number }).step, 4);
  // The first version is still there, and the guide gets a note about the correction.
  assertEquals(w.store.analyses.map((row) => row.version), [1, 2]);
  assert(w.store.analyses[0].id !== w.store.analyses[1].id);
  assertStringIncludes(w.store.messages.at(-1)!.text!, 'In the student\'s own words it now reads: "Eerder 12 uur, in de zomer meer."');
  assertEquals(w.requests.length, 3);
});

Deno.test("a correction with contact details, without text or for an unknown point is refused", async () => {
  const { w, id } = await presented();
  const refused = async (point_id: string, text: string) => (await w.send({ action: "correct", conversation_id: id, point_id, text })).body;
  assertEquals(await refused("v1p2", "Bel me op 06 12 34 56 78."), { ok: false, code: "contact_details" });
  assertEquals(await refused("v1p2", "  "), { ok: false, code: "invalid_request" });
  assertEquals(await refused("v9p9", "Anders."), { ok: false, code: "not_found" });
  assertEquals(await refused("v1p2", "x".repeat(501)), { ok: false, code: "too_long" });
  assertEquals(w.store.analyses.length, 1);
});

Deno.test("confirming without corrections needs no answer from Claude", async () => {
  const { w, id } = await presented();
  const answer = await w.send({ action: "confirm", conversation_id: id });
  assertEquals(answer.done!.text, null);
  assertEquals((answer.done!.conversation as { step: number }).step, 5);
  assert((answer.done!.analysis as { confirmed_at: string | null }).confirmed_at !== null);
  assertEquals(w.requests.length, 3);
  assertStringIncludes(w.store.messages.at(-1)!.text!, "without changing anything");

  // Confirming twice changes nothing.
  const again = await w.send({ action: "confirm", conversation_id: id });
  assertEquals((again.done!.conversation as { step: number }).step, 5);
  assertEquals(w.store.messages.filter((row) => row.role === "note").length, 2);
});

Deno.test("after corrections the guide reacts briefly, and can no longer change the points", async () => {
  const { w, id } = await presented([
    {
      tool: {
        add_points: [{ category: "doubt", text: "Je twijfelt over je tijd.", quote: "8 uur per week", field: null }],
        practical: { hours_per_week: 12, period: null, languages: [], locations: [], paid: null, study_level: null },
      },
    },
    { text: "Dank je, dat is helder." },
  ]);
  await w.send({ action: "correct", conversation_id: id, point_id: "v1p2", text: "Eerder 12 uur." });
  const answer = await w.send({ action: "confirm", conversation_id: id });
  assertEquals(answer.text, "Dank je, dat is helder.");
  assertEquals((answer.done!.conversation as { step: number }).step, 5);
  assertStringIncludes(notesIn(w.requests[3]).at(-1)!, "after correcting 1 of the 2 points");

  const latest = w.store.analyses.at(-1)!;
  assertEquals(latest.points.map((point) => point.id), ["v1p1", "v1p2"]); // the new point was refused
  assertEquals(latest.practical_constraints, { hours_per_week: 12 });
  assert(latest.confirmed_at !== null); // still confirmed
  assertEquals(latest.points[1].corrected_text, "Eerder 12 uur.");
});

Deno.test("the choice needs a confirmed analysis and leads to the cards or to a person", async () => {
  const { w, id } = await presented();
  const early = await w.send({ action: "choose", conversation_id: id, choice: "recommendations" });
  assertEquals([early.status, early.body], [409, { ok: false, code: "not_confirmed" }]);

  await w.send({ action: "confirm", conversation_id: id });
  assertEquals((await w.send({ action: "choose", conversation_id: id, choice: "maybe" })).status, 400);
  const cards = await w.send({ action: "choose", conversation_id: id, choice: "recommendations" });
  assertEquals((cards.body!.conversation as { step: number }).step, 6);
  const person = await w.send({ action: "choose", conversation_id: id, choice: "unsure" });
  assertEquals((person.body!.conversation as { step: number }).step, 9);
  assertStringIncludes(w.store.messages.at(-1)!.text!, "I still don't know where I stand");
});

Deno.test("when the guide changes the analysis after the confirmation, it has to be confirmed again", async () => {
  const { w, id } = await presented([
    { tool: { add_points: [{ category: "avoid", text: "Je wilt geen kantoorbaan.", quote: "geen kantoorbaan", field: null }], present: true } },
    { text: "Ik heb het aangevuld." },
  ]);
  await w.send({ action: "confirm", conversation_id: id });
  const answer = await w.send({ action: "message", conversation_id: id, text: "O ja: ik wil echt geen kantoorbaan." });
  assertEquals((answer.done!.conversation as { step: number }).step, 3);
  assertEquals((answer.done!.analysis as { confirmed_at: string | null }).confirmed_at, null);
  assertEquals((await w.send({ action: "choose", conversation_id: id, choice: "recommendations" })).body, { ok: false, code: "not_confirmed" });
});
