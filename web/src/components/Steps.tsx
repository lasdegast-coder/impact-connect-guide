import { LAST_STEP } from "../guide";
import { type Language, t, type TextKey } from "../i18n";

const NAMES: Record<number, TextKey> = {
  1: "stepStart",
  2: "stepQuestions",
  3: "stepAnalysis",
  4: "stepCheck",
  5: "stepChoice",
  6: "stepRecommendations",
  7: "stepRecommendations",
  8: "stepRecommendations",
  9: "stepTalk",
};

// The name of a step, shown as the title at the top of the screen.
export function stepName(step: number): TextKey {
  return NAMES[step] ?? "stepStart";
}

// The steps by name, each with one or two sentences about what happens in it. Steps 6 to 8
// share one screen for now, so they are one row.
export const STEP_ROWS: { at: number; name: TextKey; help: TextKey }[] = [
  { at: 1, name: "stepStart", help: "stepStartHelp" },
  { at: 2, name: "stepQuestions", help: "stepQuestionsHelp" },
  { at: 3, name: "stepAnalysis", help: "stepAnalysisHelp" },
  { at: 4, name: "stepCheck", help: "stepCheckHelp" },
  { at: 5, name: "stepChoice", help: "stepChoiceHelp" },
  { at: 6, name: "stepRecommendations", help: "stepRecommendationsHelp" },
  { at: 9, name: "stepTalk", help: "stepTalkHelp" },
];

// What happens in a step, for the small "i" next to the title.
export function stepHelp(step: number): TextKey {
  return [...STEP_ROWS].reverse().find((row) => row.at <= step)?.help ?? "stepStartHelp";
}

// "Step 2 of 9", next to the title. This is the one place that shows where the student is.
// No percentage on purpose: in an open conversation nobody knows how many questions are left
// (PLAN.md, decision 4).
export function stepCount(language: Language, step: number): string {
  return t(language, "stepOf", { step: String(step), total: String(LAST_STEP) });
}
