import { type Language, t } from "../i18n";
import { endYearOptions } from "../privacy";

// The year the student expects to finish their studies, or none. Used on the start screen and in
// the settings. The empty choice means "don't know yet, or not studying".
export function StudyEndYear({
  id,
  language,
  value,
  onChange,
  describedBy,
  disabled,
}: {
  id: string;
  language: Language;
  value: number | null;
  onChange: (year: number | null) => void;
  describedBy?: string;
  disabled?: boolean;
}) {
  return (
    <select
      id={id}
      className="year-select"
      value={value === null ? "" : String(value)}
      aria-describedby={describedBy}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
    >
      <option value="">{t(language, "studyEndNone")}</option>
      {endYearOptions(new Date(), value).map((year) => (
        <option key={year} value={year}>
          {year}
        </option>
      ))}
    </select>
  );
}
