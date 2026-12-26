// The two things Claude does for the cards: translating what the student doesn't want into tags
// to leave out, and choosing among the programmes that passed the hard filters. Both answers come
// back as plain data. The rules that decide what is kept are in _shared/recommendations.ts.

import type { Analysis } from "../_shared/analysis.ts";
import { type CallModel, ModelError, type ModelReply, type ModelUsage } from "../_shared/claude.ts";
import { EXCLUSION_KINDS, EXCLUSION_VALUES, type Programme } from "../_shared/recommendations.ts";
import type { Language } from "../_shared/store.ts";
import { CHOOSE_RULES, EXCLUSION_RULES, languageName } from "./instructions.ts";

export type ModelAnswer = { answer: unknown; model: string; usage: ModelUsage };

const EXCLUSION_SHAPE = {
  type: "object",
  additionalProperties: false,
  required: ["exclusions"],
  properties: {
    exclusions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["avoid", "kind", "value"],
        properties: {
          avoid: { type: "integer", description: "The number of the student's sentence this rests on." },
          kind: { type: "string", enum: [...EXCLUSION_KINDS] },
          value: { type: "string", enum: [...new Set(Object.values(EXCLUSION_VALUES).flat())] },
        },
      },
    },
  },
};

const CARDS_SHAPE = {
  type: "object",
  additionalProperties: false,
  required: ["cards"],
  properties: {
    cards: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["programme_id", "why"],
        properties: {
          programme_id: { type: "string" },
          why: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["text", "point_id"],
              properties: { text: { type: "string" }, point_id: { type: "string" } },
            },
          },
        },
      },
    },
  },
};

// Claude's answer as data. An answer that was cut off or isn't valid JSON counts as a failure:
// the student can ask again.
function read(reply: ModelReply): ModelAnswer {
  if (reply.stopReason !== "end_turn") throw new ModelError("failed", "Claude's answer was cut off.");
  const text = reply.blocks.filter((block) => block.type === "text").map((block) => String(block.text)).join("");
  try {
    return { answer: JSON.parse(text), model: reply.model, usage: reply.usage };
  } catch {
    throw new ModelError("failed", "Claude's answer could not be read.");
  }
}

export async function readExclusions(callModel: CallModel, avoid: string[]): Promise<ModelAnswer> {
  const sentences = avoid.map((sentence, index) => `${index + 1}. ${sentence}`).join("\n");
  return read(
    await callModel({
      system: [{ text: EXCLUSION_RULES, cache: true }],
      messages: [{ role: "user", content: [{ type: "text", text: `<does_not_want>\n${sentences}\n</does_not_want>` }] }],
      effort: "low",
      maxTokens: 4_000,
      jsonSchema: EXCLUSION_SHAPE,
    }),
  );
}

// The analysis as Claude gets it: the student's own correction instead of the guide's sentence
// where there is one.
function analysisForModel(analysis: Analysis) {
  return {
    route: analysis.route,
    points: analysis.points.map((point) => ({
      id: point.id,
      kind: point.category,
      sentence: point.corrected_text ?? point.text,
      students_words: point.quote,
      ...(point.field ? { field: point.field } : {}),
    })),
    practical: analysis.practical_constraints,
    does_not_want: analysis.avoid,
    still_open: analysis.open_questions,
  };
}

// A programme as Claude gets it: what it needs to judge the fit, and nothing it could repeat as
// a promise (no deadline, no price, no contact details).
function programmeForModel(programme: Programme) {
  return {
    id: programme.id,
    name: programme.name,
    type: programme.type,
    field: programme.main_field,
    other_fields: programme.other_fields,
    topics: programme.topics,
    ways_of_contributing: programme.ways_of_contributing,
    skills: programme.skills,
    level: programme.experience_level,
    hours: programme.hours_per_week ?? "not given",
    costs: programme.costs,
    place: programme.location,
    ...(programme.location_details ? { where: programme.location_details } : {}),
    deadline: programme.deadline_status,
    good_fit_for: programme.good_fit_for,
    about: (programme.one_liner ?? programme.description ?? "").slice(0, 300),
  };
}

// A programme the student saw before, as Claude gets it: what kind of thing it was, and nothing
// it could be named by. No id, no name and no description, so a why-line can't point at it.
function seenForModel(programme: Programme) {
  return {
    type: programme.type,
    field: programme.main_field,
    other_fields: programme.other_fields,
    topics: programme.topics,
    ways_of_contributing: programme.ways_of_contributing,
    skills: programme.skills,
    hours: programme.hours_per_week ?? "not given",
    costs: programme.costs,
    place: programme.location,
  };
}

// `liked` and `disliked` are the programmes of earlier batches the student answered. They are
// never among the candidates: the handler takes out everything that was shown before.
export async function chooseCards(
  callModel: CallModel,
  input: {
    analysis: Analysis;
    candidates: Programme[];
    size: number;
    language: Language;
    liked?: Programme[];
    disliked?: Programme[];
    reasons?: Map<string, string>; // the student's own reason for a dislike, by programme id
  },
): Promise<ModelAnswer> {
  const liked = input.liked ?? [];
  const disliked = input.disliked ?? [];
  const reasons = input.reasons ?? new Map<string, string>();
  const withReason = (programme: Programme) => {
    const reason = reasons.get(programme.id);
    return reason ? { ...seenForModel(programme), student_reason: reason } : seenForModel(programme);
  };
  const text = [
    `Choose ${input.size} ${input.size === 1 ? "programme" : "programmes"}. Write the why-lines in ${languageName(input.language)}.`,
    `<analysis>\n${JSON.stringify(analysisForModel(input.analysis), null, 1)}\n</analysis>`,
    ...(liked.length + disliked.length > 0
      ? [`<seen_before>\n${JSON.stringify({ liked: liked.map(seenForModel), disliked: disliked.map(withReason) })}\n</seen_before>`]
      : []),
    `<programmes>\n${input.candidates.map((programme) => JSON.stringify(programmeForModel(programme))).join("\n")}\n</programmes>`,
  ].join("\n\n");
  return read(
    await callModel({
      system: [{ text: CHOOSE_RULES, cache: true }],
      messages: [{ role: "user", content: [{ type: "text", text }] }],
      effort: "medium",
      // Room for Claude's reasoning over a long list. Only what is used is paid for.
      maxTokens: 16_000,
      jsonSchema: CARDS_SHAPE,
    }),
  );
}
