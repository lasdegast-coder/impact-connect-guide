// Alumni per field (step 8). Two things a signed-in student can ask:
//
// - {"conversation_id"} or {"action": "list", ...}: the alumni whose fields of interest touch a
//   field of a programme on this conversation's cards. Only alumni who gave permission are in
//   the guide, and the guide holds no phone number or email address of them. Which alumnus
//   belongs to which field is decided by the word list in match.ts, not by a model.
// - {"action": "request", ...}: ask for a conversation with one of those alumni. It goes out
//   only because the student clicked the button. Impact Connect's own alumni-linking flow does
//   the introduction, so the student never gets contact details and the guide never writes to
//   an alumnus. The delivery to that flow is still a stub: see deliver.ts.
//
// A request names the card it came from. The alumnus has to belong to a field of that card's
// programme, so a request can only be made for someone the student was really shown.

import type { FindStudentId } from "../_shared/auth.ts";
import { corsHeaders } from "../_shared/cors.ts";
import type { AlumniRequest, Alumnus, Store } from "../_shared/store.ts";
import type { Deliver } from "./deliver.ts";
import { type Field, fieldsOfInterest, mix } from "./match.ts";

export type AlumniDependencies = {
  environment: string | undefined;
  findStudentId: FindStudentId;
  store: Store;
  deliver: Deliver;
  now?: () => Date;
};

export const DAILY_ALUMNI_REQUEST_LIMIT = 3;
export const MAX_ALUMNI_QUESTION_LENGTH = 1_000;
export const MAX_NAME_LENGTH = 100;
export const MAX_STUDY_LENGTH = 150;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 24 * 60 * 60 * 1000;

// An alumnus as the website gets them. The same shape lives in web/src/alumni.ts.
export type AlumnusView = {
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

export async function handleAlumni(request: Request, dependencies: AlumniDependencies): Promise<Response> {
  try {
    return await handle(request, dependencies);
  } catch (error) {
    console.error(`alumni: ${error instanceof Error ? error.message : String(error)}`);
    return refuse(500, "failed");
  }
}

async function handle(request: Request, dependencies: AlumniDependencies): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (request.method !== "POST") return refuse(405, "invalid_request");
  const { store } = dependencies;

  const studentId = await dependencies.findStudentId(request);
  const student = studentId ? await store.getStudent(studentId) : null;
  if (!student) return refuse(401, "not_signed_in");

  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse((await request.text()).slice(0, 20_000));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("not an object");
    body = parsed;
  } catch {
    return refuse(400, "invalid_request");
  }
  if (body.action !== undefined && body.action !== "list" && body.action !== "request") {
    return refuse(400, "invalid_request");
  }
  if (typeof body.conversation_id !== "string" || !UUID.test(body.conversation_id)) return refuse(400, "invalid_request");
  const conversation = await store.getConversation(body.conversation_id);
  if (!conversation || conversation.student_id !== student.id) return refuse(404, "not_found");

  // The programmes on this conversation's cards, and the alumni who belong to their fields.
  const cards = (await store.listBatches(conversation.id)).flatMap((batch) => batch.cards);
  const programmes = await store.listProgrammes([...new Set(cards.map((card) => card.programme_id))]);
  const [alumni, requests] = cards.length === 0
    ? [[], []]
    : await Promise.all([store.listAlumni(), store.listAlumniRequests(student.id)]);

  if (body.action !== "request") {
    const shown = new Set(programmes.flatMap(fieldsOf));
    const view = alumni
      .map((alumnus) => alumnusView(alumnus, fieldsOfInterest(alumnus.fields_of_interest).filter((field) => shown.has(field)), requests))
      .filter((alumnus) => alumnus.fields.length > 0)
      // Every student gets their own steady order, so not every request lands with the same few alumni.
      .sort((one, other) => mix(student.id + one.id) - mix(student.id + other.id) || one.id.localeCompare(other.id));
    return Response.json({ ok: true, alumni: view }, { headers: corsHeaders });
  }

  // A request for a conversation ------------------------------------------------------------------
  const environment = dependencies.environment ?? "unknown";
  const now = dependencies.now ?? (() => new Date());
  if (typeof body.card_id !== "string" || !UUID.test(body.card_id)) return refuse(400, "invalid_request");
  if (typeof body.alumnus_id !== "string" || !UUID.test(body.alumnus_id)) return refuse(400, "invalid_request");
  if (typeof body.field !== "string") return refuse(400, "invalid_request");
  const texts = { name: body.name, study: body.study, question: body.question };
  if (Object.values(texts).some((value) => typeof value !== "string")) return refuse(400, "invalid_request");
  const name = clean(texts.name as string);
  const study = clean(texts.study as string);
  const question = clean(texts.question as string);
  if (name === "" || study === "" || question === "") return refuse(400, "incomplete");
  if (name.length > MAX_NAME_LENGTH || study.length > MAX_STUDY_LENGTH || question.length > MAX_ALUMNI_QUESTION_LENGTH) {
    return refuse(400, "too_long");
  }

  const card = cards.find((candidate) => candidate.id === body.card_id);
  const programme = card ? programmes.find((candidate) => candidate.id === card.programme_id) : undefined;
  if (!card || !programme) return refuse(404, "not_found");
  const alumnus = alumni.find((candidate) => candidate.id === body.alumnus_id);
  // The alumnus left the guide, for example because they took their permission back.
  if (!alumnus) return refuse(404, "alumnus_not_found");
  const field = body.field as Field;
  if (!fieldsOf(programme).includes(field) || !fieldsOfInterest(alumnus.fields_of_interest).includes(field)) {
    return refuse(400, "invalid_request");
  }

  // One request per student and alumnus. A request that was not sent may be tried again.
  const earlier = requests.find((candidate) => candidate.alumnus_id === alumnus.id);
  if (earlier?.delivered_at) return refuse(409, "already_requested");
  let saved: Pick<AlumniRequest, "id" | "created_at">;
  if (earlier) {
    await store.updateAlumniRequest(earlier.id, {
      conversation_id: conversation.id,
      programme_id: programme.id,
      field,
      question,
      error: null,
    });
    saved = earlier;
  } else {
    const since = new Date(now().getTime() - DAY).toISOString();
    if (await store.countAlumniRequestsSince(student.id, since) >= DAILY_ALUMNI_REQUEST_LIMIT) {
      return refuse(429, "daily_limit");
    }
    saved = await store.addAlumniRequest({
      student_id: student.id,
      alumnus_id: alumnus.id,
      conversation_id: conversation.id,
      programme_id: programme.id,
      field,
      question,
    });
  }

  let result: Awaited<ReturnType<Deliver>>;
  try {
    result = await dependencies.deliver({
      environment,
      requested_at: now().toISOString(),
      student_name: name,
      student_email: student.email,
      study,
      language: student.language,
      question,
      field,
      alumnus_name: alumnus.full_name,
      programme_name: programme.name,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`alumni (${environment}): delivery failed: ${reason}`);
    await store.updateAlumniRequest(saved.id, { error: reason.slice(0, 500) });
    return refuse(502, "delivery_failed");
  }

  if (result === "not_configured") {
    await store.updateAlumniRequest(saved.id, { error: "Not sent: ALUMNI_REQUEST_URL is not set (stub)." });
    // On live a student must never think a request went out when it didn't.
    if (environment === "live") {
      console.error("alumni (live): ALUMNI_REQUEST_URL is missing, so the request was not sent");
      return refuse(503, "not_configured");
    }
    console.warn(`alumni (${environment}): request saved but not sent, ALUMNI_REQUEST_URL is not set`);
    return Response.json({ ok: true, delivered: false, stub: true }, { headers: corsHeaders });
  }

  await store.updateAlumniRequest(saved.id, { delivered_at: now().toISOString(), error: null });
  console.log(`alumni (${environment}): request delivered`);
  return Response.json({ ok: true, delivered: true }, { headers: corsHeaders });
}

// The main field of a programme and its other fields.
function fieldsOf(programme: { main_field: string; other_fields: string[] }): string[] {
  return [programme.main_field, ...programme.other_fields];
}

function alumnusView(alumnus: Alumnus, fields: string[], requests: AlumniRequest[]): AlumnusView {
  const request = requests.find((candidate) => candidate.alumnus_id === alumnus.id);
  return {
    id: alumnus.id,
    name: alumnus.full_name,
    current_occupation: alumnus.current_occupation,
    previous_occupation: alumnus.previous_occupation,
    bachelor: alumnus.bachelor,
    master: alumnus.master,
    interests: alumnus.fields_of_interest,
    linkedin_url: alumnus.linkedin_url,
    fields,
    requested: request ? (request.delivered_at ? "sent" : "not_sent") : null,
  };
}

// Without control characters and without spaces at the ends.
function clean(text: string): string {
  // deno-lint-ignore no-control-regex
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
}

function refuse(status: number, code: string): Response {
  return Response.json({ ok: false, code }, { status, headers: corsHeaders });
}
