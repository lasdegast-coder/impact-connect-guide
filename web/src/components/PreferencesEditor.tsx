import { type FormEvent, useId, useState } from "react";
import {
  type GuideResult,
  MAX_SHORT_TEXT_LENGTH,
  type Practical,
  PREFERENCE_LANGUAGES,
  PREFERENCE_LOCATIONS,
  type Preferences,
  preferencesOf,
  readHours,
  readShortText,
  STUDY_STAGES,
  type StudyStage,
} from "../guide";
import { type Language, t, type TextKey } from "../i18n";
import { ErrorNotice } from "./Notice";

const LANGUAGE_TEXTS: Record<string, TextKey> = { Dutch: "valueDutch", English: "valueEnglish" };
const LOCATION_TEXTS: Record<string, TextKey> = {
  Utrecht: "preferencesPlaceUtrecht",
  Netherlands: "valueNetherlands",
  Online: "valueOnline",
  International: "valueInternational",
};
const STAGE_TEXTS: Record<StudyStage, TextKey> = {
  bachelor: "preferencesStageBachelor",
  master: "preferencesStageMaster",
  not_a_student: "preferencesStageNone",
};

// The student sets by hand what the programme search filters on (hours a week, language, place,
// paid or not, and whether they study) and when and what they study. Closed it is one button.
// Open it is a small form.
export function PreferencesEditor({
  language,
  practical,
  onSave,
}: {
  language: Language;
  practical: Practical;
  onSave: (preferences: Preferences) => Promise<GuideResult>;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  if (open) {
    return (
      <PreferencesForm
        language={language}
        start={preferencesOf(practical)}
        onSave={onSave}
        onDone={(didSave) => {
          setSaved(didSave);
          setOpen(false);
        }}
      />
    );
  }
  return (
    <div className="preferences-closed">
      <button
        type="button"
        className="secondary"
        onClick={() => {
          setSaved(false);
          setOpen(true);
        }}
      >
        {t(language, "preferencesEdit")}
      </button>
      <p className="muted small" role="status">
        {saved ? t(language, "preferencesSaved") : ""}
      </p>
    </div>
  );
}

function PreferencesForm({
  language,
  start,
  onSave,
  onDone,
}: {
  language: Language;
  start: Preferences;
  onSave: (preferences: Preferences) => Promise<GuideResult>;
  onDone: (saved: boolean) => void;
}) {
  const [hours, setHours] = useState(start.hours_per_week === null ? "" : String(start.hours_per_week));
  const [languages, setLanguages] = useState(start.languages);
  const [locations, setLocations] = useState(start.locations);
  const [paidOnly, setPaidOnly] = useState(start.paid === "paid_only");
  const [period, setPeriod] = useState(start.period ?? "");
  const [study, setStudy] = useState(start.study_level ?? "");
  const [stage, setStage] = useState<StudyStage | null>(start.study_stage);
  const [badHours, setBadHours] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hoursId = useId();
  const hoursHelpId = useId();
  const periodId = useId();
  const studyId = useId();
  const stageName = useId();

  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  // Utrecht is in the Netherlands, so with the whole country ticked the Utrecht box is ticked too.
  const wholeCountry = locations.includes("Netherlands");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const hoursValue = readHours(hours);
    setBadHours(hoursValue === undefined);
    if (hoursValue === undefined) return;
    setBusy(true);
    setError(null);
    const result = await onSave({
      hours_per_week: hoursValue,
      languages: PREFERENCE_LANGUAGES.filter((value) => languages.includes(value)),
      locations: PREFERENCE_LOCATIONS.filter((value) => locations.includes(value) && !(value === "Utrecht" && wholeCountry)),
      // Only "paid only" is a filter. What the guide wrote down about unpaid work stays.
      paid: paidOnly ? "paid_only" : start.paid === "unpaid_ok" ? "unpaid_ok" : null,
      period: readShortText(period),
      study_level: readShortText(study),
      study_stage: stage,
    });
    setBusy(false);
    if (result.ok) onDone(true);
    else setError(result.code);
  }

  return (
    <form className="preferences-form" onSubmit={submit} noValidate>
      <p className="muted small">{t(language, "preferencesIntro")}</p>

      <label htmlFor={hoursId}>{t(language, "preferencesHours")}</label>
      <input
        id={hoursId}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={hours}
        aria-describedby={hoursHelpId}
        aria-invalid={badHours}
        onChange={(event) => setHours(event.target.value)}
      />
      <p id={hoursHelpId} className={badHours ? "error" : "muted small"} role={badHours ? "alert" : undefined}>
        {t(language, badHours ? "preferencesHoursBad" : "preferencesHoursHelp")}
      </p>

      <label htmlFor={periodId}>{t(language, "preferencesPeriod")}</label>
      <input
        id={periodId}
        type="text"
        autoComplete="off"
        maxLength={MAX_SHORT_TEXT_LENGTH}
        placeholder={t(language, "preferencesPeriodExample")}
        value={period}
        onChange={(event) => setPeriod(event.target.value)}
      />

      <fieldset>
        <legend>{t(language, "filterLanguages")}</legend>
        {PREFERENCE_LANGUAGES.map((value) => (
          <label key={value} className="check">
            <input type="checkbox" checked={languages.includes(value)} onChange={() => setLanguages(toggle(languages, value))} />
            <span>{t(language, LANGUAGE_TEXTS[value])}</span>
          </label>
        ))}
        <p className="muted small">{t(language, "preferencesLanguagesHelp")}</p>
      </fieldset>

      <fieldset>
        <legend>{t(language, "filterLocations")}</legend>
        {PREFERENCE_LOCATIONS.map((value) => {
          const included = value === "Utrecht" && wholeCountry;
          return (
            <label key={value} className="check">
              <input
                type="checkbox"
                checked={locations.includes(value) || included}
                disabled={included}
                onChange={() => setLocations(toggle(locations, value))}
              />
              <span>{t(language, LOCATION_TEXTS[value])}</span>
            </label>
          );
        })}
        <p className="muted small">{t(language, "preferencesPlacesHelp")}</p>
      </fieldset>

      <fieldset>
        <legend>{t(language, "filterPaid")}</legend>
        <label className="check">
          <input type="checkbox" checked={paidOnly} onChange={() => setPaidOnly(!paidOnly)} />
          <span>{t(language, "preferencesPaidOnly")}</span>
        </label>
      </fieldset>

      <fieldset>
        <legend>{t(language, "preferencesStage")}</legend>
        {STUDY_STAGES.map((value) => (
          <label key={value} className="check">
            <input type="radio" name={stageName} checked={stage === value} onChange={() => setStage(value)} />
            <span>{t(language, STAGE_TEXTS[value])}</span>
          </label>
        ))}
        <label className="check">
          <input type="radio" name={stageName} checked={stage === null} onChange={() => setStage(null)} />
          <span>{t(language, "preferencesStageUnsaid")}</span>
        </label>
        <p className="muted small">{t(language, "preferencesStageHelp")}</p>
      </fieldset>

      <label htmlFor={studyId}>{t(language, "preferencesStudy")}</label>
      <input
        id={studyId}
        type="text"
        autoComplete="off"
        maxLength={MAX_SHORT_TEXT_LENGTH}
        placeholder={t(language, "preferencesStudyExample")}
        value={study}
        onChange={(event) => setStudy(event.target.value)}
      />

      <ErrorNotice language={language} code={error} />
      <div className="actions">
        <button type="submit" className="primary" disabled={busy}>
          {busy ? t(language, "checkSaving") : t(language, "checkSave")}
        </button>
        <button type="button" className="link" disabled={busy} onClick={() => onDone(false)}>
          {t(language, "cancel")}
        </button>
      </div>
    </form>
  );
}
