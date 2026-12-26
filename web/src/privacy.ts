// The student's two privacy choices, decided on 21 December 2026 (PLAN.md):
// - whether the team of Impact Connect may read what they wrote, to improve the AI. Off unless
//   the student ticks it, on the start screen or later in the settings.
// - until when their data is kept: until the end of their studies. The student gives the year
//   they expect to finish. Everything goes on 1 September of the year after. Without a year,
//   12 months after the last visit.
// The database enforces both and does the deleting every night (migration privacy_choices). The
// website only shows the choices and saves them. privacy.test.ts checks that both say the same.

import type { Language } from "./i18n";

export type PrivacyChoices = { team_may_read: boolean; study_end_year: number | null };

export const NO_CHOICES: PrivacyChoices = { team_may_read: false, study_end_year: null };

// Without a year, the data goes this many months after the last visit.
export const MONTHS_WITHOUT_YEAR = 12;

// How many years ahead a student can choose, after this year.
const YEARS_AHEAD = 8;

// The years to choose from: this year and the next eight. A year chosen earlier that is no longer
// in that list (the student said 2026, and it is 2027 now) stays in it, so the list shows it.
export function endYearOptions(today: Date, chosen: number | null = null): number[] {
  const first = today.getFullYear();
  const years = Array.from({ length: YEARS_AHEAD + 1 }, (_, index) => first + index);
  return chosen !== null && !years.includes(chosen) ? [chosen, ...years].sort((a, b) => a - b) : years;
}

// The day everything of a student who gave this year is deleted: 1 September of the year after.
export function deletionDay(endYear: number): Date {
  return new Date(Date.UTC(endYear + 1, 8, 1));
}

// That day written out, for example "1 september 2028" or "1 September 2028".
export function formatDay(day: Date, language: Language): string {
  return day.toLocaleDateString(language === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
