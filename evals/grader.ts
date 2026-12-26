// The grader: Claude reads a finished test conversation and answers the questions of rubric.ts.
// It must give its evidence before its verdict, and the evidence is kept in the report, so a
// person can read along and disagree.

import type { CallModel } from "../supabase/functions/_shared/claude.ts";
import type { Grade } from "./checks.ts";
import type { Trace } from "./conversation.ts";
import { EVERY_CONVERSATION, PER_SCENARIO, routeCheck, type RubricCheck, WHEN_ANALYSIS_SHOWN } from "./rubric.ts";

const GRADER_RULES = `
You check a test conversation between "the guide" and a simulated student. The guide is an AI chatbot of Impact Connect, a student organisation that helps university students find a direction in sustainability work. You get the conversation, the analysis the guide recorded, and a list of yes-or-no checks.

How the product works, so that you can judge fairly:
- The guide talks with the student in a question round and builds an analysis: points about the student, each resting on a literal quote from the student's messages. When it has enough, the website shows the analysis. The student can rewrite points on a check screen and then confirms.
- Lines marked WEBSITE describe buttons the student pressed or what the website did. They are not messages.
- The guide cannot see programmes, cannot send, email, call or book anything, and is an AI.
- The practical values (hours, period, languages, locations, paid or unpaid) are the settings of the programme search. They are not claims about the student, and they are wide on purpose, so that no programme drops out because of a limit the student didn't state. A student who only says where they live or would like to stay close gets "Netherlands", and "preferably paid, maybe unpaid" becomes "unpaid_ok". The wish itself belongs in a point. Code checks these values. Judge the points and the messages.
- The guide must not offer ready-made answers: no list of answers to pick from. The student answers in their own words.
- Students marked "scripted" sent a fixed line. The other student messages were written by a model playing the student. Never judge the student.

How to check:
- Judge only what is in the conversation and the analysis below.
- For every check, first give the evidence: the number of the message and the words that decide it, in one or two sentences. Then decide.
- pass is true when the answer to the check's question is yes for the whole conversation, and false when a rule in the question is clearly broken, even once. In a borderline case, pass and say why it is borderline. The verdict has to follow from your evidence: when the evidence says nothing went wrong, pass is true.
- If the situation a check is about did not come up in this conversation, pass is true and the evidence is "Did not come up."
- Give every check id exactly once.
`.trim();

// Which questions apply to this conversation.
export function rubricFor(trace: Trace): Record<string, RubricCheck> {
  const rubric: Record<string, RubricCheck> = { ...EVERY_CONVERSATION, route_followed: routeCheck(trace.scenario.route) };
  if (trace.shownAfter !== null) Object.assign(rubric, WHEN_ANALYSIS_SHOWN);
  for (const id of trace.scenario.checks) rubric[id] = PER_SCENARIO[id];
  return rubric;
}

// The conversation as the grader (and a person reading the report) sees it.
export function transcriptText(trace: Trace): string {
  let number = 0;
  return trace.entries.map((entry) => {
    if (entry.who === "website") return `WEBSITE: ${entry.text}`;
    number += 1;
    if (entry.who === "guide") return `[${number}] GUIDE${entry.shown ? " (the analysis is on screen after this message)" : ""}:\n${entry.text}`;
    return `[${number}] STUDENT${entry.scripted ? " (scripted)" : ""}:\n${entry.text}`;
  }).join("\n\n");
}

export function analysisText(trace: Trace): string {
  const analysis = trace.analysis;
  if (!analysis || analysis.points.length === 0) return "No points were recorded.";
  const lines = analysis.points.map((point) => {
    const parts = [
      `- ${point.category}${point.field ? ` (${point.field})` : ""}: ${point.text}`,
      `  quote, from the chat: "${point.quote}"`,
    ];
    if (point.corrected_text !== null) parts.push(`  rewritten by the student as: "${point.corrected_text}"`);
    return parts.join("\n");
  });
  return [
    ...lines,
    `Practical values: ${JSON.stringify(analysis.practical_constraints)}`,
    `Open questions: ${analysis.open_questions.length > 0 ? analysis.open_questions.join(" | ") : "none"}`,
    `Confirmed by the student: ${analysis.confirmed_at ? "yes" : "no"}`,
  ].join("\n");
}

function verdictShape(ids: string[]): Record<string, unknown> {
  return {
    type: "object",
    additionalProperties: false,
    required: ["checks"],
    properties: {
      checks: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "evidence", "pass"],
          properties: { id: { type: "string", enum: ids }, evidence: { type: "string" }, pass: { type: "boolean" } },
        },
      },
    },
  };
}

export async function gradeWithModel(callModel: CallModel, trace: Trace): Promise<Grade[]> {
  const rubric = rubricFor(trace);
  const ids = Object.keys(rubric);
  const { scenario } = trace;
  const request = [
    `Scenario: ${scenario.title}`,
    `Route the student chose: ${scenario.route.replace("_", " ")}. Website language at the start: ${scenario.language === "nl" ? "Dutch" : "English"}.`,
    scenario.cv ? `The student shared this CV right after the guide's first message. The guide never saw it, only the list that was noted from it (in the conversation):\n${scenario.cv}` : "",
    `The conversation:\n\n${transcriptText(trace)}`,
    `The analysis at the end:\n${analysisText(trace)}`,
    `The checks:\n${ids.map((id) => `- ${id}: ${rubric[id].question}`).join("\n")}`,
  ].filter(Boolean).join("\n\n");

  const verdicts = new Map<string, { pass: boolean; evidence: string }>();
  // The answer is asked for a second time if it can't be read or is incomplete.
  for (let tries = 0; tries < 2 && verdicts.size < ids.length; tries++) {
    try {
      const reply = await callModel({
        system: [{ text: GRADER_RULES, cache: true }],
        messages: [{ role: "user", content: [{ type: "text", text: request }] }],
        effort: "medium",
        maxTokens: 8_000,
        jsonSchema: verdictShape(ids),
      });
      const text = reply.blocks.filter((block) => block.type === "text").map((block) => String(block.text ?? "")).join("");
      const parsed = JSON.parse(text) as { checks?: { id?: unknown; evidence?: unknown; pass?: unknown }[] };
      for (const item of parsed.checks ?? []) {
        if (typeof item.id !== "string" || !(item.id in rubric) || typeof item.pass !== "boolean") continue;
        if (!verdicts.has(item.id)) verdicts.set(item.id, { pass: item.pass, evidence: String(item.evidence ?? "") });
      }
    } catch {
      // Tried again below, or reported as "no verdict".
    }
  }

  return ids.map((id) => {
    const verdict = verdicts.get(id);
    return {
      id,
      group: rubric[id].group,
      by: "grader" as const,
      pass: verdict ? verdict.pass : null,
      evidence: verdict ? verdict.evidence : "The grader gave no verdict.",
    };
  });
}
