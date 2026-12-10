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

// The most arches one step can have. On a phone every step is one arch. The wider the screen,
// the more arches a step shows (styles.css says when), so the arches stay small.
const ARCHES_PER_STEP = 5;

// Where the student is, drawn as the bridge from the logo: a deck with a row of arches under
// it. The arches of the steps the student has crossed are filled, the arch of the step they
// are on now is yellow. It runs across the screen right under the top bar. The same in words is
// next to the title ("Step 2 of 9"), so screen readers skip this drawing. No percentage on
// purpose: in an open conversation nobody knows how many questions are left (PLAN.md,
// decision 4).
export function StepBridge({ step }: { step: number }) {
  return (
    <div className="step-bridge" aria-hidden="true">
      {Array.from({ length: LAST_STEP }, (_, index) => (
        <span key={index} className={index + 1 < step ? "step done" : index + 1 === step ? "step current" : "step"}>
          {Array.from({ length: ARCHES_PER_STEP }, (_, arch) => (
            <span key={arch} className="arch" />
          ))}
        </span>
      ))}
    </div>
  );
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

// "Step 2 of 9", next to the title.
export function stepCount(language: Language, step: number): string {
  return t(language, "stepOf", { step: String(step), total: String(LAST_STEP) });
}
