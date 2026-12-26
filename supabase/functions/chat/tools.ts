// The one tool the guide has: update_analysis. Claude proposes changes to the analysis. The
// rules in _shared/analysis.ts decide what is actually saved.

import {
  CATEGORIES,
  PAID_OPTIONS,
  PRACTICAL_LANGUAGES,
  PRACTICAL_LOCATIONS,
  STUDY_STAGES,
} from "../_shared/analysis.ts";
import type { ModelTool } from "../_shared/claude.ts";
import { FIELDS } from "../sync/vocabulary.ts";

const text = (description: string) => ({ type: "string", description });
const textOrNull = (description: string) => ({ anyOf: [{ type: "string" }, { type: "null" }], description });

const pointProperties = {
  category: { type: "string", enum: [...CATEGORIES], description: "What kind of point this is." },
  text: text(
    "One sentence about the student, addressed to them, in the language they write in. Never stronger than the " +
      "quote: keep their maybe, I think, a bit and okay, and add no reason, feeling or habit they didn't name.",
  ),
  quote: text(
    "One continuous fragment copied exactly from one of the student's own chat messages. " +
      "No translation, no tidying, no joined fragments.",
  ),
  field: {
    anyOf: [{ type: "string", enum: [...FIELDS] }, { type: "null" }],
    description: "For the category sectors: which of the 13 fields. Otherwise null.",
  },
};

export const UPDATE_ANALYSIS_TOOL: ModelTool = {
  name: "update_analysis",
  description:
    "Saves what you learned about the student in their analysis and, with present set to true, shows the " +
    "analysis to the student. Call it before you write your message, whenever the student's last answer told " +
    "you something new. Every field is required: send an empty list or null where you have nothing. Points " +
    "whose quote is not word for word in one of the student's own chat messages are dropped, and so are points " +
    "with contact details. The result tells you which points were saved and under which id, what was dropped " +
    "and why, what the analysis still lacks, how many answers the student has given, and whether it is " +
    "still too early to offer the analysis.",
  strict: true,
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: [
      "add_points",
      "replace_points",
      "remove_point_ids",
      "practical",
      "open_questions",
      "present",
      "student_wants_it_now",
    ],
    properties: {
      add_points: {
        type: "array",
        description: "New points.",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["category", "text", "quote", "field"],
          properties: pointProperties,
        },
      },
      replace_points: {
        type: "array",
        description:
          "Points to rewrite, by id, for example when the student sharpened something. A point the student " +
          "corrected themselves can't be replaced.",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "category", "text", "quote", "field"],
          properties: { id: text("The id of the point to replace."), ...pointProperties },
        },
      },
      remove_point_ids: {
        type: "array",
        description: "Ids of points to remove, for example an earlier sector after the student confirmed a switch.",
        items: { type: "string" },
      },
      practical: {
        description:
          "The values the programme search will filter on, only as far as the student said them. A value " +
          "replaces the earlier one. Null or an empty list leaves it as it was. Use null for the whole object " +
          "when nothing changed. A value is only saved when a quoted point backs it: category time for " +
          "hours_per_week and period, category practical for the others.",
        anyOf: [
          { type: "null" },
          {
            type: "object",
            additionalProperties: false,
            required: ["hours_per_week", "period", "languages", "locations", "paid", "study_level", "study_stage"],
            properties: {
              hours_per_week: {
                anyOf: [{ type: "integer" }, { type: "null" }],
                description: "How many hours a week the student has at most.",
              },
              period: textOrNull('When, in a few words: "during the academic year", "summer 2027".'),
              languages: {
                type: "array",
                items: { type: "string", enum: [...PRACTICAL_LANGUAGES] },
                description: "The languages the student can take part in.",
              },
              locations: {
                type: "array",
                items: { type: "string", enum: [...PRACTICAL_LOCATIONS] },
                description:
                  "Where a programme may take place for this student. The search drops everything outside these places, so record only limits the student stated. Netherlands: anywhere in the country, also for a student who lives in Utrecht or would rather stay close to home. Utrecht without Netherlands: only when the student says it has to be in or near Utrecht. Online: online is fine, and on its own it means online only. International: abroad is possible.",
              },
              paid: {
                anyOf: [{ type: "string", enum: [...PAID_OPTIONS] }, { type: "null" }],
                description: "paid_only when it has to be paid, unpaid_ok when unpaid is fine.",
              },
              study_level: textOrNull('The student\'s study and year in a few words: "third-year bachelor Earth Sciences".'),
              study_stage: {
                anyOf: [{ type: "string", enum: [...STUDY_STAGES] }, { type: "null" }],
                description:
                  "bachelor or master when the student is enrolled in one, not_a_student when they finished their studies or don't study. Minors and exchanges need a place at a university, so for not_a_student the search drops them. Null when you don't know.",
              },
            },
          },
        ],
      },
      open_questions: {
        description:
          "What is still unclear, as short questions shown to the student. The list replaces the earlier one. " +
          "Null leaves it as it was.",
        anyOf: [{ type: "array", items: { type: "string" } }, { type: "null" }],
      },
      present: {
        type: "boolean",
        description:
          "True when the question round is over and the student should now see the analysis. While the tool " +
          "result says too_early_to_offer, the analysis is only shown when student_wants_it_now is true as well.",
      },
      student_wants_it_now: {
        type: "boolean",
        description:
          "True only when the student asked for the analysis on their own initiative and still wants it after " +
          "you said what is missing, or when the student is in a hurry or wants to stop. A yes to your own " +
          "offer is not a request. False in every other call.",
      },
    },
  },
};
