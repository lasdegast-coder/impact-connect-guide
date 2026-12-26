// Reads a CV once, in the question round, so the guide can ask about what the student has done.
//
// The student's own browser read the text out of the file (or the student pasted it), and the student saw that text and could
// take things out. Here it is cleaned of personal details once more, read once by Claude, and
// thrown away: the text is not saved and not logged. What is kept is a short list of things in it
// to ask about, in the student's language. The student sees that list in the conversation.
//
// Every line on the list is checked here, in code: one short line, no contact details, nothing the
// cleaning would take out. Nothing from the CV becomes a point of the analysis: the guide is told
// so, its points need a quote from the student's own messages, and the database refuses a point
// that rests on anything else.

import type { CallModel, ModelUsage } from "../_shared/claude.ts";
import { hasContactDetails, removePersonalDetails } from "../_shared/contact_details.ts";
import type { Language } from "../_shared/store.ts";
import { CV_RULES, languageName } from "./instructions.ts";

export const MAX_CV_LENGTH = 20_000; // letters of text, the website checks the same number
export const MAX_CV_TOPICS = 6;
export const MAX_CV_TOPIC_LENGTH = 140;

const ANSWER_SHAPE = {
  type: "object",
  additionalProperties: false,
  required: ["topics"],
  properties: { topics: { type: "array", items: { type: "string" } } },
};

export type CvRead = { topics: string[]; model: string; usage: ModelUsage };

export async function readCv(callModel: CallModel, cvText: string, language: Language): Promise<CvRead> {
  const cleaned = removePersonalDetails(cvText);
  const reply = await callModel({
    system: [{ text: CV_RULES }],
    messages: [{
      role: "user",
      content: [{ type: "text", text: `Write the list in ${languageName(language)}.\n\n<cv>\n${cleaned}\n</cv>` }],
    }],
    effort: "low",
    maxTokens: 2_000,
    jsonSchema: ANSWER_SHAPE,
  });

  let candidates: unknown = [];
  if (reply.stopReason === "end_turn") {
    const answer = reply.blocks.filter((block) => block.type === "text").map((block) => String(block.text)).join("");
    try {
      candidates = JSON.parse(answer)?.topics ?? [];
    } catch {
      // An answer that isn't valid JSON gives an empty list. The guide then asks in the chat.
    }
  }
  return { topics: checkCvTopics(candidates), model: reply.model, usage: reply.usage };
}

// The lines that may be kept: short single lines without anything personal, each once.
export function checkCvTopics(candidates: unknown): string[] {
  if (!Array.isArray(candidates)) return [];
  const topics: string[] = [];
  for (const candidate of candidates) {
    if (topics.length >= MAX_CV_TOPICS) break;
    if (typeof candidate !== "string") continue;
    const topic = candidate.replace(/\s+/g, " ").trim().replace(/^[-*•]\s*/, "");
    if (topic === "" || topic.length > MAX_CV_TOPIC_LENGTH) continue;
    if (hasContactDetails(topic) || removePersonalDetails(topic) !== topic) continue;
    if (/\[(removed|weggehaald)\]/i.test(topic)) continue;
    if (topics.some((kept) => kept.toLowerCase() === topic.toLowerCase())) continue;
    topics.push(topic);
  }
  return topics;
}

// What the guide is told. It is kept with the list, as the 'cv' message of the conversation.
export function cvNote(topics: string[]): string {
  if (topics.length === 0) {
    return "The student shared their CV, but nothing in it could be noted to ask about. The CV itself is not " +
      "kept. Say so in one sentence, without blaming the file, and go on with the conversation.";
  }
  return [
    "The student shared their CV. It was read once and is not kept: you will not see it. These are the things " +
    "in it to ask about. The student sees this list too. The lines are not the student's words: never quote " +
    "them, and record a point only from what the student tells you about them in the chat.",
    ...topics.map((topic) => `- ${topic}`),
    "Ask about one of them now, as the instructions describe.",
  ].join("\n");
}
