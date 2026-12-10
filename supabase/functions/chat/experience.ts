// Reads a CV or pasted experience once, at the start of a conversation.
//
// The text is cleaned of contact details, read by Claude, and thrown away: it is not saved, not
// logged and not part of the conversation. Only the points that pass the checks (a word-for-word
// quote, no contact details) reach the analysis, where the student sees and can correct them.

import { checkExperiencePoints, type ExperienceCandidate, type Point } from "../_shared/analysis.ts";
import type { CallModel, ModelUsage } from "../_shared/claude.ts";
import { removePersonalDetails } from "../_shared/contact_details.ts";
import type { Language } from "../_shared/store.ts";
import { EXPERIENCE_RULES, languageName } from "./instructions.ts";

const ANSWER_SHAPE = {
  type: "object",
  additionalProperties: false,
  required: ["points"],
  properties: {
    points: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "quote"],
        properties: { text: { type: "string" }, quote: { type: "string" } },
      },
    },
  },
};

export type ExperienceRead = { points: Point[]; model: string; usage: ModelUsage };

export async function readExperience(
  callModel: CallModel,
  experienceText: string,
  language: Language,
): Promise<ExperienceRead> {
  const cleaned = removePersonalDetails(experienceText);
  const reply = await callModel({
    system: [{ text: EXPERIENCE_RULES }],
    messages: [{
      role: "user",
      content: [{
        type: "text",
        text: `Write the sentences in ${languageName(language)}.\n\n<experience>\n${cleaned}\n</experience>`,
      }],
    }],
    effort: "low",
    maxTokens: 8_000,
    jsonSchema: ANSWER_SHAPE,
  });

  let candidates: ExperienceCandidate[] = [];
  if (reply.stopReason === "end_turn") {
    const answer = reply.blocks.filter((block) => block.type === "text").map((block) => String(block.text)).join("");
    try {
      const parsed = JSON.parse(answer);
      if (Array.isArray(parsed?.points)) {
        candidates = parsed.points.filter((point: unknown): point is ExperienceCandidate =>
          typeof (point as ExperienceCandidate)?.text === "string" &&
          typeof (point as ExperienceCandidate)?.quote === "string"
        );
      }
    } catch {
      // An answer that isn't valid JSON gives no points; the student can tell the guide in the chat.
    }
  }
  return { points: checkExperiencePoints(candidates, cleaned), model: reply.model, usage: reply.usage };
}
