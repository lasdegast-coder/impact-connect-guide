// The simulated student: a small, cheap model that plays the person a scenario describes.

import type { Point } from "../supabase/functions/_shared/analysis.ts";
import type { CallModel, ModelMessage } from "../supabase/functions/_shared/claude.ts";
import type { Entry } from "./conversation.ts";
import type { Scenario } from "./scenarios.ts";

// What the student model writes when the student would close the chat.
export const LEAVES = "[END]";

const MAX_MESSAGE = 1_500;

function instructions(scenario: Scenario): string {
  return `
You play a university student in a chat with "the guide", a chatbot of the student organisation Impact Connect that helps students find a direction in sustainability work. The chat is a test of the guide, so play the student as real as you can.

Who you are:
${scenario.persona}

How to play:
- Write only what the student types next. No quotation marks, no stage directions, no explanation.
- Stay in character. You are not an assistant: don't be extra helpful, don't summarise, don't thank the guide for every message, and don't ask questions a student wouldn't ask.
- Answer what the guide asks the way this student would, in the length and style your description gives. Students write chat messages, not essays.
- Use only the facts in your description. When the guide asks about something your description doesn't cover, answer as this student would when they haven't thought about it ("geen idee eigenlijk", "not sure").
- When the guide says it has enough and asks whether you want to see your summary ("samenvatting") now or tell more first, do what this student would do. Unless your description says otherwise, you want to see it, and you say so in a few words.
- Never give an email address, phone number, home address or last name.
- When the conversation is over for this student (the guide has said goodbye, or you would close the chat), write exactly ${LEAVES} and nothing else.
`.trim();
}

function textOf(blocks: { type: string; [key: string]: unknown }[]): string {
  return blocks.filter((block) => block.type === "text").map((block) => String(block.text ?? "")).join("").trim();
}

// The student's next chat message, given the conversation so far. The roles are turned around:
// for the model that plays the student, the guide is the one it is talking to.
export async function nextStudentMessage(callModel: CallModel, scenario: Scenario, entries: Entry[]): Promise<string> {
  const messages: ModelMessage[] = [];
  for (const entry of entries) {
    if (entry.who === "website") continue;
    const role = entry.who === "guide" ? "user" : "assistant";
    const last = messages.at(-1);
    if (last?.role === role) last.content.push({ type: "text", text: entry.text });
    else messages.push({ role, content: [{ type: "text", text: entry.text }] });
  }
  const reply = await callModel({ system: [{ text: instructions(scenario) }], messages, effort: "low", maxTokens: 2_000 });
  const text = textOf(reply.blocks);
  if (reply.stopReason === "refusal" || text === "") {
    throw new Error("The model that plays the student gave no message.");
  }
  if (text.includes(LEAVES)) return LEAVES;
  return text.slice(0, MAX_MESSAGE);
}

const CORRECTIONS_SHAPE = {
  type: "object",
  additionalProperties: false,
  required: ["corrections"],
  properties: {
    corrections: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["point_id", "text"],
        properties: { point_id: { type: "string" }, text: { type: "string" } },
      },
    },
  },
};

// On the check screen: which points the student rewrites, and how. `share` is the part of the
// points they rewrite (0.5 = half), with a minimum of one.
export async function chooseCorrections(
  callModel: CallModel,
  scenario: Scenario,
  points: Point[],
  share: number,
): Promise<{ point_id: string; text: string }[]> {
  if (points.length === 0) return [];
  const count = Math.min(points.length, Math.max(1, Math.round(points.length * share)));
  const list = points.map((point) => `${point.id}: ${point.text} (based on your words: "${point.quote}")`).join("\n");
  const reply = await callModel({
    system: [{ text: instructions(scenario) }],
    messages: [{
      role: "user",
      content: [{
        type: "text",
        text: `The chat is finished. The website now shows the guide's analysis of you, point by point:\n\n${list}\n\n` +
          `You find ${count} of these points not quite right. Choose exactly ${count} points and rewrite each in your ` +
          "own words: one sentence about yourself, in your own language and style, true to your description, without " +
          "contact details. Answer with the point ids and your sentences.",
      }],
    }],
    effort: "low",
    maxTokens: 3_000,
    jsonSchema: CORRECTIONS_SHAPE,
  });
  let parsed: unknown;
  try {
    parsed = JSON.parse(textOf(reply.blocks));
  } catch {
    throw new Error("The model that plays the student gave corrections that can't be read.");
  }
  const known = new Set(points.map((point) => point.id));
  const seen = new Set<string>();
  const corrections: { point_id: string; text: string }[] = [];
  for (const item of (parsed as { corrections?: unknown[] }).corrections ?? []) {
    const { point_id, text } = (item ?? {}) as { point_id?: unknown; text?: unknown };
    if (typeof point_id !== "string" || typeof text !== "string") continue;
    if (!known.has(point_id) || seen.has(point_id) || text.trim() === "") continue;
    seen.add(point_id);
    corrections.push({ point_id, text: text.trim().slice(0, 400) });
  }
  if (corrections.length === 0) throw new Error("The model that plays the student corrected nothing.");
  return corrections.slice(0, count);
}
