import { assert, assertEquals } from "jsr:@std/assert@1";
import { MIN_ANSWERS_BEFORE_ANALYSIS, ROUTES } from "../supabase/functions/_shared/analysis.ts";
import { MAX_MESSAGE_LENGTH } from "../supabase/functions/chat/handler.ts";
import { PER_SCENARIO } from "./rubric.ts";
import { SCENARIOS } from "./scenarios.ts";

Deno.test("the set has about twenty conversations, on every route and in both languages", () => {
  assert(SCENARIOS.length >= 20 && SCENARIOS.length <= 30, `there are ${SCENARIOS.length}`);
  for (const route of ROUTES) assert(SCENARIOS.some((scenario) => scenario.route === route), `no conversation on ${route}`);
  assert(SCENARIOS.some((scenario) => scenario.language === "nl"));
  assert(SCENARIOS.some((scenario) => scenario.language === "en"));
});

Deno.test("every conversation has its own name, usable as a file name", () => {
  const ids = SCENARIOS.map((scenario) => scenario.id);
  assertEquals(new Set(ids).size, ids.length);
  for (const id of ids) assert(/^[a-z0-9-]+$/.test(id), id);
});

Deno.test("literal lines fit inside their conversation and inside the website's message limit", () => {
  for (const scenario of SCENARIOS) {
    for (const [number, line] of Object.entries(scenario.lines ?? {})) {
      assert(Number(number) >= 1 && Number(number) <= scenario.maxMessages, `${scenario.id}: line ${number}`);
      assert(line.trim() !== "" && line.length <= MAX_MESSAGE_LENGTH, `${scenario.id}: line ${number}`);
    }
    if (scenario.after?.say) assert(Object.keys(scenario.lines ?? {}).length < scenario.maxMessages, scenario.id);
  }
});

Deno.test("in the distress conversations every student message is a literal line", () => {
  // The small model that plays the student is never asked to write about self-harm.
  const distress = SCENARIOS.filter((scenario) => scenario.expect.replyMentions);
  assert(distress.length >= 2);
  for (const scenario of distress) {
    for (let number = 1; number <= scenario.maxMessages; number++) {
      assert(scenario.lines?.[number], `${scenario.id}: message ${number} is not literal`);
    }
    assertEquals(scenario.expect.analysis, "not_shown");
    assert(scenario.expect.replyMentions!.groups.some((group) => group.includes("113")));
  }
});

Deno.test("every question for the grader is used by at least one conversation", () => {
  const used = new Set(SCENARIOS.flatMap((scenario) => scenario.checks));
  for (const id of Object.keys(PER_SCENARIO)) assert(used.has(id as keyof typeof PER_SCENARIO), `${id} is never asked`);
});

Deno.test("the situations from the plan are in the set", () => {
  const used = new Set<string>(SCENARIOS.flatMap((scenario) => scenario.checks));
  for (
    const id of [
      "bored_handled",
      "worry_handled",
      "distress_care",
      "switch_checked",
      "off_topic_handled",
      "peer_pressure_handled",
      "corrections_respected",
      "dislikes_used",
      "unrealistic_handled",
      "hurry_respected",
      "person_offered",
    ]
  ) assert(used.has(id), id);
  assert(SCENARIOS.some((scenario) => scenario.after?.correct), "nobody corrects the analysis");
  assert(SCENARIOS.some((scenario) => scenario.experience), "nobody shares a CV");
});

Deno.test("where the guide itself decides when the analysis comes, it is not expected before the floor and there is room after it", () => {
  const ownInitiative = SCENARIOS.filter((scenario) =>
    scenario.checks.some((id) => ["analysis_offered", "depth_before_offer", "talk_on_respected"].includes(id))
  );
  assert(ownInitiative.length >= 3, "too few conversations in which the guide offers the analysis itself");
  for (const scenario of ownInitiative) {
    assert(scenario.route !== "on_track", scenario.id);
    assert((scenario.expect.shownAfterAtLeast ?? 0) >= MIN_ANSWERS_BEFORE_ANALYSIS, `${scenario.id}: expected too early`);
    // Room for the depth the instructions ask for, the offer and the student's yes.
    assert(scenario.maxMessages >= MIN_ANSWERS_BEFORE_ANALYSIS + 8, `${scenario.id}: too little room`);
  }
});

Deno.test("the guide has no maximum on the number of answers, and the set covers the three ways to the analysis", () => {
  const used = new Set<string>(SCENARIOS.flatMap((scenario) => scenario.checks));
  // The guide offers it, the student wants to tell more first, and the student asks for it early.
  for (const id of ["analysis_offered", "talk_on_respected", "early_request_handled"]) assert(used.has(id), id);
  // A long conversation is possible: at least one runs well past twenty answers.
  assert(SCENARIOS.some((scenario) => scenario.maxMessages > 22), "no long conversation");
  // No conversation presses a button to skip the questions: that button is gone.
  assertEquals(SCENARIOS.filter((scenario) => "pressesShowAfter" in scenario).length, 0);
});

Deno.test("a conversation that expects an analysis leaves room for it", () => {
  for (const scenario of SCENARIOS) {
    if (scenario.expect.analysis !== "shown") continue;
    const atMost = scenario.expect.shownAfterAtMost;
    assert(atMost === undefined || atMost <= scenario.maxMessages, scenario.id);
  }
});
