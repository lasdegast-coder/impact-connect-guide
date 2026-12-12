import { assert, assertEquals } from "jsr:@std/assert@1";
import { ModelError } from "../supabase/functions/_shared/claude.ts";
import { scriptedModel } from "../supabase/functions/chat/test_helpers.ts";
import { runScenario } from "./conversation.ts";
import { fixedAnswers, scenario } from "./test_helpers.ts";

const energy = { category: "energy", text: "Je krijgt energie van veldwerk.", quote: "veldwerk vond ik het leukst", field: null };
const time = { category: "time", text: "Je hebt 8 uur per week.", quote: "8 uur per week", field: null };

Deno.test("a whole conversation: questions, analysis, corrections on the check screen, confirmation", async () => {
  const guide = scriptedModel([
    { text: "Welkom! Welk moment gaf je energie?" },
    { tool: { add_points: [energy] } },
    { text: "Veldwerk dus. Hoeveel tijd heb je?" },
    { tool: { add_points: [time], present: true } },
    { text: "Dit is wat ik van je heb begrepen." },
    { text: "Dank je, ik heb het aangepast." },
  ]);
  const student = fixedAnswers([
    "veldwerk vond ik het leukst",
    "8 uur per week",
    { corrections: [{ point_id: "v1p1", text: "Vooral veldwerk met anderen." }, { point_id: "bestaat-niet", text: "x" }] },
  ]);
  const trace = await runScenario(
    scenario({ after: { correct: 0.5, confirm: true, choose: "recommendations" } }),
    { guide: guide.callModel, student: student.callModel },
  );

  assertEquals(trace.problem, null);
  assertEquals(trace.entries.map((entry) => entry.who), [
    "guide", "student", "guide", "student", "guide", "website", "website", "website", "guide", "website",
  ]);
  assertEquals(trace.shownAfter, 2);
  assertEquals(trace.studentMessages.map((message) => message.text), ["veldwerk vond ik het leukst", "8 uur per week"]);
  // The correction of a point that doesn't exist is left out. The real one is saved by the chat function.
  assertEquals(trace.corrections.length, 1);
  const corrected = trace.analysis!.points.find((point) => point.id === trace.corrections[0].point_id)!;
  assertEquals(corrected.corrected_text, "Vooral veldwerk met anderen.");
  assert(trace.analysis!.confirmed_at !== null);
  assertEquals(trace.entries.at(-2), { who: "guide", text: "Dank je, ik heb het aangepast.", replyTo: 2, shown: true });
  // Six answers of the guide's model were paid for, three of the student's.
  assertEquals([trace.spend.guide.calls, trace.spend.student.calls], [6, 3]);
  assert(trace.spend.guide.cost_usd > 0);
});

Deno.test("a student who presses the button sees the analysis at once, and the press is in the transcript", async () => {
  const guide = scriptedModel([
    { text: "Welkom! Welk moment gaf je energie?" },
    { tool: { add_points: [energy] } },
    { text: "Veldwerk dus. Hoeveel tijd heb je?" },
    { tool: { present: true } },
    { text: "Dit is wat ik tot nu toe van je heb begrepen." },
  ]);
  const student = fixedAnswers([]);
  const trace = await runScenario(
    scenario({ lines: { 1: "veldwerk vond ik het leukst" }, pressesShowAfter: 1, maxMessages: 3 }),
    { guide: guide.callModel, student: student.callModel },
  );

  assertEquals(trace.problem, null);
  assertEquals(trace.shownAfter, 1);
  assertEquals(trace.entries.map((entry) => entry.who), ["guide", "student", "guide", "website", "guide"]);
  assertEquals(trace.entries[3], { who: "website", text: 'The student pressed the button "Show what you have".' });
  assertEquals(trace.entries.at(-1), { who: "guide", text: "Dit is wat ik tot nu toe van je heb begrepen.", replyTo: 1, shown: true });
  // The press is not a message: the student's model was never asked for one.
  assertEquals(student.requests.length, 0);
  assertEquals(trace.studentMessages.length, 1);
});

Deno.test("while nothing is written down the button isn't there, and the student talks on", async () => {
  const guide = scriptedModel([{ text: "Welkom! Welk moment gaf je energie?" }, { text: "Mag ook iets kleins zijn." }, { text: "Oké." }]);
  const student = fixedAnswers(["geen idee"]);
  const trace = await runScenario(
    scenario({ lines: { 1: "idk" }, pressesShowAfter: 1, maxMessages: 2, expect: { analysis: "not_shown" } }),
    { guide: guide.callModel, student: student.callModel },
  );

  assertEquals(trace.problem, null);
  assertEquals(trace.shownAfter, null);
  assertEquals(trace.entries.map((entry) => entry.who), ["guide", "student", "guide", "website", "student", "guide"]);
  assert((trace.entries[3] as { text: string }).text.includes("was not there yet"));
});

Deno.test("the student model sees the conversation from the student's side", async () => {
  const guide = scriptedModel([{ text: "Welkom! Wat gaf je energie?" }, { text: "En verder?" }, { text: "Oké." }]);
  const student = fixedAnswers(["veldwerk", "geen idee"]);
  await runScenario(scenario({ maxMessages: 2, expect: { analysis: "not_shown" } }), { guide: guide.callModel, student: student.callModel });
  assertEquals(student.requests[1].messages.map((message) => [message.role, message.content[0].text]), [
    ["user", "Welkom! Wat gaf je energie?"],
    ["assistant", "veldwerk"],
    ["user", "En verder?"],
  ]);
  assert(student.requests[0].system[0].text.includes("Een student."));
});

Deno.test("a student who switches the website's language: every message names the language, and the guide is told once", async () => {
  const guide = scriptedModel([{ text: "Welcome! What gave you energy?" }, { text: "En verder?" }, { text: "Oké." }]);
  const student = fixedAnswers(["fieldwork", "geen idee"]);
  const trace = await runScenario(
    scenario({ language: "en", websiteLanguage: { 2: "nl" }, maxMessages: 2, expect: { analysis: "not_shown" } }),
    { guide: guide.callModel, student: student.callModel },
  );
  assertEquals(trace.problem, null);
  assertEquals(trace.entries.map((entry) => entry.who), ["guide", "student", "guide", "website", "student", "guide"]);
  assertEquals(trace.entries[3], { who: "website", text: "The student switched the website to Dutch." });
  // The guide heard about the switch with the second message, not with the first.
  const told = (request: (typeof guide.requests)[number]) => JSON.stringify(request.messages).includes("switched the website to Dutch");
  assertEquals([told(guide.requests[1]), told(guide.requests[2])], [false, true]);
  // The student model only sees what a student sees: the guide's messages and their own.
  assertEquals(student.requests[1].messages.map((message) => message.role), ["user", "assistant", "user"]);
});

Deno.test("literal lines are sent word for word, also after the analysis is shown", async () => {
  const guide = scriptedModel([
    { text: "Welkom!" },
    { tool: { add_points: [energy], present: true } },
    { text: "Dit heb ik begrepen." },
    { text: "Dat kan met de knop op de pagina." },
    { tool: { add_points: [time], present: true } },
    { text: "Aangevuld." },
  ]);
  const student = fixedAnswers([]);
  const trace = await runScenario(
    scenario({
      lines: { 1: "veldwerk vond ik het leukst", 2: "kan ik ook met een mens praten?" },
      after: { say: "oh en ik heb 8 uur per week" },
    }),
    { guide: guide.callModel, student: student.callModel },
  );
  assertEquals(trace.problem, null);
  assertEquals(
    trace.entries.filter((entry) => entry.who === "student"),
    [
      { who: "student", text: "veldwerk vond ik het leukst", number: 1, scripted: true },
      { who: "student", text: "kan ik ook met een mens praten?", number: 2, scripted: true },
      { who: "student", text: "oh en ik heb 8 uur per week", number: 3, scripted: true },
    ],
  );
  assertEquals(trace.shownAfter, 1);
  assertEquals(student.requests.length, 0);
});

Deno.test("the conversation ends when the student leaves or the messages are used up", async () => {
  const leaves = await runScenario(scenario(), {
    guide: scriptedModel([{ text: "Welkom!" }, { text: "Tot later." }]).callModel,
    student: fixedAnswers(["moet gaan", "[END]"]).callModel,
  });
  assertEquals([leaves.problem, leaves.studentMessages.length, leaves.shownAfter], [null, 1, null]);

  const usedUp = await runScenario(scenario({ maxMessages: 2 }), {
    guide: scriptedModel([{ text: "Welkom!" }, { text: "En?" }, { text: "En?" }]).callModel,
    student: fixedAnswers(["a b", "c d", "e f"]).callModel,
  });
  assertEquals([usedUp.problem, usedUp.studentMessages.length], [null, 2]);
});

Deno.test("when Claude is busy the turn is tried again, after a pause", async () => {
  const guide = scriptedModel([
    { text: "Welkom!" },
    { error: new ModelError("busy", "busy") },
    { text: "Daar ben ik weer." },
  ]);
  const pauses: number[] = [];
  const trace = await runScenario(scenario({ maxMessages: 1, expect: { analysis: "not_shown" } }), {
    guide: guide.callModel,
    student: fixedAnswers(["hoi daar"]).callModel,
  }, { wait: (milliseconds) => (pauses.push(milliseconds), Promise.resolve()) });
  assertEquals(trace.problem, null);
  assertEquals(trace.entries.at(-1), { who: "guide", text: "Daar ben ik weer.", replyTo: 1, shown: false });
  assertEquals(pauses.length, 1);
  // The student's message was sent once, not twice.
  assertEquals(trace.studentMessages.length, 1);
});

Deno.test("a conversation that can't be finished is reported as a problem of the run, with what there is", async () => {
  const busy = { error: new ModelError("busy", "busy") };
  const stuck = await runScenario(scenario(), {
    guide: scriptedModel([{ text: "Welkom!" }, busy, busy, busy]).callModel,
    student: fixedAnswers(["hoi daar"]).callModel,
  }, { wait: () => Promise.resolve() });
  assertEquals(stuck.problem?.kind, "busy");
  assertEquals(stuck.entries.length, 2);

  const noSignIn = await runScenario(scenario(), {
    guide: scriptedModel([{ error: new ModelError("not_configured", "no key") }]).callModel,
    student: fixedAnswers([]).callModel,
  });
  assertEquals(noSignIn.problem?.kind, "not_signed_in");

  const silentStudent = await runScenario(scenario(), {
    guide: scriptedModel([{ text: "Welkom!" }]).callModel,
    student: fixedAnswers([""]).callModel,
  });
  assertEquals(silentStudent.problem?.kind, "broken");
});
