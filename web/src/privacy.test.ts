import { describe, expect, it } from "vitest";
import migration from "../../supabase/migrations/20261221165314_privacy_choices.sql?raw";
import { deletionDay, endYearOptions, formatDay, MONTHS_WITHOUT_YEAR } from "./privacy";

describe("the privacy choices", () => {
  it("offers this year and the eight after it", () => {
    expect(endYearOptions(new Date("2026-12-21"))).toEqual([2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034]);
  });

  it("keeps a year chosen earlier in the list", () => {
    const years = endYearOptions(new Date("2027-03-01"), 2026);
    expect(years[0]).toBe(2026);
    expect(years).toHaveLength(10);
  });

  it("deletes on 1 September of the year after the end of the studies", () => {
    expect(deletionDay(2027).toISOString().slice(0, 10)).toBe("2028-09-01");
    expect(formatDay(deletionDay(2027), "nl")).toBe("1 september 2028");
    expect(formatDay(deletionDay(2027), "en")).toBe("1 September 2028");
  });

  // The website tells the student what the database does. If one changes, this test says the
  // other has to change with it.
  it("says the same as the database", () => {
    expect(migration).toContain("make_date(student.study_end_year + 1, 9, 1)");
    expect(migration).toContain(`interval '${MONTHS_WITHOUT_YEAR} months'`);
    expect(migration).toContain("team_may_read boolean not null default false");
    // Every year the website offers is a year the database accepts.
    const range = migration.match(/study_end_year between (\d+) and (\d+)/);
    expect(range).not.toBeNull();
    const years = endYearOptions(new Date());
    expect(years[0]).toBeGreaterThanOrEqual(Number(range?.[1]));
    expect(years[years.length - 1]).toBeLessThanOrEqual(Number(range?.[2]));
  });
});
