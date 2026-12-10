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

// "Step 2 of 9": where the student is. No percentage on purpose: in an open conversation nobody
// knows how many questions are left (PLAN.md, decision 4).
export function Steps({ language, step }: { language: Language; step: number }) {
  return (
    <div className="steps">
      <p>
        <strong>{t(language, "stepOf", { step: String(step), total: String(LAST_STEP) })}</strong>
        <span className="muted"> · {t(language, NAMES[step] ?? "stepStart")}</span>
      </p>
      <div className="steps-bar" aria-hidden="true">
        {Array.from({ length: LAST_STEP }, (_, index) => (
          <span key={index} className={index + 1 <= step ? "done" : undefined} />
        ))}
      </div>
    </div>
  );
}
