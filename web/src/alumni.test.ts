import { describe, expect, it } from "vitest";
import {
  type Alumnus,
  alumniErrorKey,
  alumniIn,
  FIELD_TEXTS,
  fieldsWithAlumni,
  programmeFields,
  readAlumniAnswer,
  readAlumniRequestAnswer,
  studies,
  withRequest,
} from "./alumni";
import { TEXTS } from "./i18n";

// Invented alumni.
const alumnus = (id: string, fields: string[], changes: Partial<Alumnus> = {}): Alumnus => ({
  id,
  name: `Alumnus ${id}`,
  current_occupation: "Adviseur bij een voorbeeldorganisatie",
  previous_occupation: null,
  bachelor: "BSc Voorbeeld",
  master: null,
  interests: "Energy transition",
  linkedin_url: "https://www.linkedin.com/in/voorbeeld",
  fields,
  requested: null,
  ...changes,
});

describe("reading the alumni function's answer", () => {
  it("gives the alumni as they were sent", () => {
    const sent = [alumnus("a", ["Climate & Energy"]), alumnus("b", ["Water & Oceans"], { requested: "sent" })];
    expect(readAlumniAnswer({ ok: true, alumni: sent })).toEqual({ ok: true, alumni: sent });
  });

  it("leaves out an alumnus without an id, a name or a field, and anything that isn't one", () => {
    const answer = readAlumniAnswer({
      ok: true,
      alumni: [
        alumnus("a", ["Climate & Energy"]),
        { ...alumnus("b", ["Climate & Energy"]), id: "" },
        { ...alumnus("c", ["Climate & Energy"]), name: 12 },
        alumnus("d", []),
        null,
        "someone",
      ],
    });
    expect(answer.ok && answer.alumni.map((one) => one.id)).toEqual(["a"]);
  });

  it("turns an empty text into nothing and an unknown request state into not asked", () => {
    const answer = readAlumniAnswer({
      ok: true,
      alumni: [{ ...alumnus("a", ["Climate & Energy"]), current_occupation: "  ", linkedin_url: 5, requested: "maybe" }],
    });
    expect(answer.ok && [answer.alumni[0].current_occupation, answer.alumni[0].linkedin_url, answer.alumni[0].requested]).toEqual([null, null, null]);
  });

  it("gives the reason when the function refuses, and a failure for anything else", () => {
    expect(readAlumniAnswer({ ok: false, code: "not_signed_in" })).toEqual({ ok: false, code: "not_signed_in" });
    expect(readAlumniAnswer({ ok: true })).toEqual({ ok: false, code: "failed" });
    expect(readAlumniAnswer(null)).toEqual({ ok: false, code: "failed" });
  });
});

describe("reading the answer to a request", () => {
  it("says whether the request was sent on", () => {
    expect(readAlumniRequestAnswer({ ok: true, delivered: true })).toEqual({ ok: true, delivered: true });
    // The test version saves a request without sending it.
    expect(readAlumniRequestAnswer({ ok: true, delivered: false, stub: true })).toEqual({ ok: true, delivered: false });
    expect(readAlumniRequestAnswer({ ok: true })).toEqual({ ok: true, delivered: false });
  });

  it("gives the reason of a refusal", () => {
    expect(readAlumniRequestAnswer({ ok: false, code: "already_requested" })).toEqual({ ok: false, code: "already_requested" });
    expect(readAlumniRequestAnswer(undefined)).toEqual({ ok: false, code: "failed" });
  });
});

describe("the fields of a programme", () => {
  it("are the main field first and then the others, each once", () => {
    expect(programmeFields({ main_field: "Climate & Energy", other_fields: ["Policy & Governance", "Climate & Energy"] })).toEqual([
      "Climate & Energy",
      "Policy & Governance",
    ]);
  });

  it("are just the main field for a card of an older recommend function", () => {
    expect(programmeFields({ main_field: "Water & Oceans" })).toEqual(["Water & Oceans"]);
  });

  it("all have a name in both languages", () => {
    for (const key of Object.values(FIELD_TEXTS)) {
      expect(TEXTS.nl[key], key).toBeTruthy();
      expect(TEXTS.en[key], key).toBeTruthy();
    }
    // The English names are the ones the programmes database uses.
    for (const [field, key] of Object.entries(FIELD_TEXTS)) expect(TEXTS.en[key]).toBe(field);
    expect(Object.keys(FIELD_TEXTS)).toHaveLength(13);
  });
});

describe("alumni per field", () => {
  const alumni = [
    alumnus("a", ["Climate & Energy", "Policy & Governance"]),
    alumnus("b", ["Climate & Energy"]),
    alumnus("c", ["Water & Oceans"]),
  ];

  it("are the alumni who belong to that field, in the order they came", () => {
    expect(alumniIn(alumni, "Climate & Energy").map((one) => one.id)).toEqual(["a", "b"]);
    expect(alumniIn(alumni, "Health & Wellbeing")).toEqual([]);
  });

  it("gives a programme only its fields that have alumni, with how many", () => {
    const programme = { main_field: "Climate & Energy", other_fields: ["Health & Wellbeing", "Policy & Governance"] };
    expect(fieldsWithAlumni(programme, alumni)).toEqual([
      { field: "Climate & Energy", count: 2 },
      { field: "Policy & Governance", count: 1 },
    ]);
  });

  it("offers nothing for a programme without alumni in any field, or before the alumni are read", () => {
    expect(fieldsWithAlumni({ main_field: "Health & Wellbeing", other_fields: [] }, alumni)).toEqual([]);
    expect(fieldsWithAlumni({ main_field: "Climate & Energy" }, [])).toEqual([]);
  });

  it("notes what happened to a request with the alumnus it was for", () => {
    const after = withRequest(alumni, "b", "not_sent");
    expect(after.map((one) => one.requested)).toEqual([null, "not_sent", null]);
    expect(alumni[1].requested).toBeNull();
  });
});

describe("what an alumnus studied", () => {
  it("names the master first, then the bachelor", () => {
    expect(studies({ bachelor: "BSc Voorbeeld", master: "MSc Voorbeeld" })).toBe("MSc Voorbeeld, BSc Voorbeeld");
    expect(studies({ bachelor: "BSc Voorbeeld", master: null })).toBe("BSc Voorbeeld");
    expect(studies({ bachelor: null, master: null })).toBeNull();
  });
});

describe("what can go wrong with a request", () => {
  it("has a text for every way the alumni function can refuse", () => {
    const codes = ["not_signed_in", "not_found", "alumnus_not_found", "incomplete", "too_long", "already_requested", "daily_limit", "delivery_failed", "not_configured", "connection"];
    for (const code of codes) expect(alumniErrorKey(code), code).not.toBe("errorFailed");
  });

  it("falls back to the general text for anything else", () => {
    expect(alumniErrorKey("failed")).toBe("errorFailed");
    expect(alumniErrorKey("something_new")).toBe("errorFailed");
  });
});
