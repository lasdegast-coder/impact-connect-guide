import { type FormEvent, type ReactNode, useId, useState } from "react";
import { MAX_SHORT_TEXT_LENGTH } from "../guide";
import { type Language, t, type TextKey } from "../i18n";
import {
  HOURS,
  LANGUAGES,
  NO_CHOICE,
  PERIODS,
  PLACES,
  practicalAnswer,
  type PracticalChoice,
  type PracticalSubject,
  STAGES,
  togglePlace,
} from "../practical";

const PERIOD_TEXTS: Record<(typeof PERIODS)[number], TextKey> = { year: "practicalYear", summer: "practicalSummer", after: "practicalAfter" };
const LANGUAGE_TEXTS: Record<(typeof LANGUAGES)[number], TextKey> = { both: "practicalBoth", dutch: "practicalDutch", english: "practicalEnglish" };
const PLACE_TEXTS: Record<(typeof PLACES)[number], TextKey> = {
  netherlands: "practicalNetherlands",
  utrecht: "practicalUtrecht",
  online: "practicalOnline",
  abroad: "practicalAbroad",
};
const STAGE_TEXTS: Record<(typeof STAGES)[number], TextKey> = { bachelor: "practicalBachelor", master: "practicalMaster", none: "practicalNoStudent" };

// The practical questions as buttons and a drop-down list, under the message in which the guide
// asks them. It only shows what the guide asked. The answer goes out as an ordinary message, which
// the student reads here first. Typing the answer in the message box works just as well.
export function PracticalCard({
  language,
  subjects,
  sends,
  busy,
  onAnswer,
}: {
  language: Language;
  subjects: PracticalSubject[];
  // True: the button sends the answer. False: it goes into the message box, because the guide asked
  // something else in the same message that only the student can answer.
  sends: boolean;
  busy: boolean;
  onAnswer: (text: string) => void;
}) {
  const [choice, setChoice] = useState<PracticalChoice>(NO_CHOICE);
  const hoursId = useId();
  const studyId = useId();
  const asks = (subject: PracticalSubject) => subjects.includes(subject);
  const change = (next: Partial<PracticalChoice>) => setChoice((now) => ({ ...now, ...next }));
  const answer = practicalAnswer(language, choice);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!busy && answer !== "") onAnswer(answer);
  }

  return (
    <form className="practical-card" onSubmit={submit}>
      <h3>{t(language, "practicalTitle")}</h3>
      <p className="muted small">{t(language, "practicalHelp")}</p>

      {(asks("hours") || asks("period")) && (
        <fieldset>
          <legend>{t(language, "practicalTime")}</legend>
          {asks("hours") && (
            <>
              <label htmlFor={hoursId} className="visually-hidden">
                {t(language, "filterHours")}
              </label>
              <select id={hoursId} value={choice.hours} onChange={(event) => change({ hours: event.target.value as PracticalChoice["hours"] })}>
                <option value="">{t(language, "practicalHoursChoose")}</option>
                {HOURS.map((hours) => (
                  <option key={hours} value={hours}>
                    {hours === "40" ? t(language, "practicalFullTime") : t(language, "practicalHours", { hours })}
                  </option>
                ))}
                <option value="unknown">{t(language, "practicalUnknown")}</option>
              </select>
            </>
          )}
          {asks("period") && (
            <Pills>
              {PERIODS.map((period) => (
                <Pill
                  key={period}
                  checked={choice.periods.includes(period)}
                  onChange={() =>
                    change({ periods: choice.periods.includes(period) ? choice.periods.filter((item) => item !== period) : [...choice.periods, period] })
                  }
                >
                  {t(language, PERIOD_TEXTS[period])}
                </Pill>
              ))}
            </Pills>
          )}
        </fieldset>
      )}

      {asks("paid") && (
        <OneOf legend={t(language, "practicalPaid")}>
          {(name) => (
            <>
              <Pill name={name} checked={choice.paid === "yes"} onChange={() => change({ paid: "yes" })}>
                {t(language, "practicalPaidYes")}
              </Pill>
              <Pill name={name} checked={choice.paid === "no"} onChange={() => change({ paid: "no" })}>
                {t(language, "practicalPaidNo")}
              </Pill>
            </>
          )}
        </OneOf>
      )}

      {asks("languages") && (
        <OneOf legend={t(language, "practicalLanguages")}>
          {(name) =>
            LANGUAGES.map((value) => (
              <Pill key={value} name={name} checked={choice.languages === value} onChange={() => change({ languages: value })}>
                {t(language, LANGUAGE_TEXTS[value])}
              </Pill>
            ))}
        </OneOf>
      )}

      {asks("place") && (
        <fieldset>
          <legend>{t(language, "practicalPlace")}</legend>
          <Pills>
            {PLACES.map((place) => (
              <Pill key={place} checked={choice.places.includes(place)} onChange={() => change({ places: togglePlace(choice.places, place) })}>
                {t(language, PLACE_TEXTS[place])}
              </Pill>
            ))}
          </Pills>
        </fieldset>
      )}

      {asks("study") && (
        <OneOf legend={t(language, "practicalStudy")}>
          {(name) => (
            <>
              {STAGES.map((stage) => (
                <Pill key={stage} name={name} checked={choice.stage === stage} onChange={() => change({ stage })}>
                  {t(language, STAGE_TEXTS[stage])}
                </Pill>
              ))}
              {choice.stage !== "none" && (
                <span className="practical-study">
                  <label htmlFor={studyId} className="visually-hidden">
                    {t(language, "preferencesStudy")}
                  </label>
                  <input
                    id={studyId}
                    type="text"
                    autoComplete="off"
                    maxLength={MAX_SHORT_TEXT_LENGTH}
                    placeholder={t(language, "practicalStudyExample")}
                    value={choice.study}
                    onChange={(event) => change({ study: event.target.value })}
                  />
                </span>
              )}
            </>
          )}
        </OneOf>
      )}

      {answer !== "" && (
        <p className="practical-answer">
          <span className="muted small">{t(language, "practicalYourAnswer")}</span>
          {answer.split("\n").join(" ")}
        </p>
      )}
      <button type="submit" className="primary" disabled={busy || answer === ""}>
        {t(language, sends ? "practicalSend" : "practicalToBox")}
      </button>
    </form>
  );
}

function Pills({ children }: { children: ReactNode }) {
  return <div className="pills">{children}</div>;
}

// A question with one answer: the pills are radio buttons with the same name.
function OneOf({ legend, children }: { legend: string; children: (name: string) => ReactNode }) {
  const name = useId();
  return (
    <fieldset>
      <legend>{legend}</legend>
      <Pills>{children(name)}</Pills>
    </fieldset>
  );
}

function Pill({ name, checked, onChange, children }: { name?: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className="pill">
      <input type={name ? "radio" : "checkbox"} name={name} checked={checked} onChange={onChange} />
      <span>{children}</span>
    </label>
  );
}
