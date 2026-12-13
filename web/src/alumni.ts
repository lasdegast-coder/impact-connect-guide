// The alumni of step 8: people who work in the field of a programme, and who gave permission to
// be in the guide. The website gets them from the alumni function
// (supabase/functions/alumni/handler.ts), which also decides who belongs to which field. The
// guide holds no phone number or email address of an alumnus, so none can be shown. A request
// for a conversation goes to Impact Connect, who put the two in touch.

import type { CardProgramme } from "./cards";
import type { TextKey } from "./i18n";

export type Alumnus = {
  id: string;
  name: string;
  current_occupation: string | null;
  previous_occupation: string | null;
  bachelor: string | null;
  master: string | null;
  interests: string | null; // their fields of interest in their own words
  linkedin_url: string | null;
  fields: string[]; // the fields of this conversation's cards they belong to
  // Whether this student asked them for a conversation: sent on to the team, saved but not
  // sent, or not asked.
  requested: "sent" | "not_sent" | null;
};

export type AlumniResult = { ok: true; alumni: Alumnus[] } | { ok: false; code: string };

// What the student fills in to ask an alumnus for a conversation.
export type AlumniRequest = { cardId: string; alumnusId: string; field: string; name: string; study: string; question: string };

export type AlumniRequestResult =
  | { ok: true; delivered: boolean } // delivered is false on the test version, where nothing is sent yet
  | { ok: false; code: string };

// The same limits as the alumni function.
export const MAX_ALUMNI_QUESTION_LENGTH = 1_000;
export const MAX_NAME_LENGTH = 100;
export const MAX_STUDY_LENGTH = 150;

// So many alumni of a field are shown at first. The rest comes with "Show all".
export const FIRST_ALUMNI = 5;

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() !== "" ? value : null);

// Reads the answer of the alumni function. An alumnus without an id, a name or a field is left out.
export function readAlumniAnswer(body: unknown): AlumniResult {
  const answer = (body ?? {}) as { ok?: unknown; code?: unknown; alumni?: unknown };
  if (answer.ok !== true || !Array.isArray(answer.alumni)) {
    return { ok: false, code: typeof answer.code === "string" ? answer.code : "failed" };
  }
  const alumni: Alumnus[] = [];
  for (const row of answer.alumni as Record<string, unknown>[]) {
    if (typeof row !== "object" || row === null) continue;
    const fields = Array.isArray(row.fields) ? row.fields.filter((field): field is string => typeof field === "string") : [];
    const id = text(row.id);
    const name = text(row.name);
    if (!id || !name || fields.length === 0) continue;
    alumni.push({
      id,
      name,
      current_occupation: text(row.current_occupation),
      previous_occupation: text(row.previous_occupation),
      bachelor: text(row.bachelor),
      master: text(row.master),
      interests: text(row.interests),
      linkedin_url: text(row.linkedin_url),
      fields,
      requested: row.requested === "sent" || row.requested === "not_sent" ? row.requested : null,
    });
  }
  return { ok: true, alumni };
}

// Reads the answer of the alumni function after a request for a conversation.
export function readAlumniRequestAnswer(body: unknown): AlumniRequestResult {
  const answer = (body ?? {}) as { ok?: unknown; code?: unknown; delivered?: unknown };
  if (answer.ok === true) return { ok: true, delivered: answer.delivered === true };
  return { ok: false, code: typeof answer.code === "string" ? answer.code : "failed" };
}

// The fields of a programme: the main one first, then the others, each once.
export function programmeFields(programme: Pick<CardProgramme, "main_field" | "other_fields">): string[] {
  return [...new Set([programme.main_field, ...(programme.other_fields ?? [])])];
}

// The alumni of one field, in the order the alumni function gave them.
export function alumniIn(alumni: Alumnus[], field: string): Alumnus[] {
  return alumni.filter((alumnus) => alumnus.fields.includes(field));
}

// The fields of a programme that have alumni, with how many. A field without alumni is left
// out: nothing is offered that can't be given.
export function fieldsWithAlumni(programme: Pick<CardProgramme, "main_field" | "other_fields">, alumni: Alumnus[]): { field: string; count: number }[] {
  return programmeFields(programme)
    .map((field) => ({ field, count: alumniIn(alumni, field).length }))
    .filter((entry) => entry.count > 0);
}

// The same alumni with what happened to the request for one of them.
export function withRequest(alumni: Alumnus[], alumnusId: string, requested: "sent" | "not_sent"): Alumnus[] {
  return alumni.map((alumnus) => (alumnus.id === alumnusId ? { ...alumnus, requested } : alumnus));
}

// What an alumnus studied, the latest study first.
export function studies(alumnus: Pick<Alumnus, "bachelor" | "master">): string | null {
  const both = [alumnus.master, alumnus.bachelor].filter((study): study is string => Boolean(study));
  return both.length > 0 ? both.join(", ") : null;
}

// The fields of the programmes database in the student's language.
export const FIELD_TEXTS: Record<string, TextKey> = {
  "Climate & Energy": "fieldClimate",
  "Nature & Biodiversity": "fieldNature",
  "Water & Oceans": "fieldWater",
  "Food & Agriculture": "fieldFood",
  "Circular Economy & Materials": "fieldCircular",
  "Cities & Built Environment": "fieldCities",
  "Sustainable Business & Finance": "fieldBusiness",
  "Policy & Governance": "fieldPolicy",
  "Social Justice & Inclusion": "fieldJustice",
  "International Development": "fieldDevelopment",
  "Health & Wellbeing": "fieldHealth",
  "Education, Activism & Engagement": "fieldEducation",
  "Personal & Career Development": "fieldCareer",
};

// The friendly text for what can go wrong with a request.
const ERROR_TEXTS: Record<string, TextKey> = {
  not_signed_in: "errorSignedOut",
  connection: "errorConnection",
  too_long: "errorTooLong",
  incomplete: "alumniErrorIncomplete",
  alumnus_not_found: "alumniErrorGone",
  already_requested: "alumniErrorAlready",
  daily_limit: "alumniErrorDailyLimit",
  delivery_failed: "errorDeliveryFailed",
  not_configured: "errorDeliveryFailed",
  not_found: "alumniErrorCardGone",
};

export function alumniErrorKey(code: string): TextKey {
  return ERROR_TEXTS[code] ?? "errorFailed";
}
