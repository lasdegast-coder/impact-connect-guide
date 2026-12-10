// "Talk to a person" (step 9): the student asks for a conversation with someone from Impact
// Connect. The request goes out only because the student clicked the button, and the analysis
// goes with it only when the student said yes to sharing it.
//
// The delivery to the team's own conversation-request flow is still a stub: see deliver.ts.

import type { FindStudentId } from "../_shared/auth.ts";
import { corsHeaders } from "../_shared/cors.ts";
import type { Store } from "../_shared/store.ts";
import { analysisAsText, type Deliver } from "./deliver.ts";

export type TalkRequestDependencies = {
  environment: string | undefined;
  findStudentId: FindStudentId;
  store: Store;
  deliver: Deliver;
  now?: () => Date;
};

export const DAILY_TALK_REQUEST_LIMIT = 3;
export const MAX_TALK_MESSAGE_LENGTH = 2_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 24 * 60 * 60 * 1000;

export async function handleTalkRequest(request: Request, dependencies: TalkRequestDependencies): Promise<Response> {
  try {
    return await handle(request, dependencies);
  } catch (error) {
    console.error(`talk-request: ${error instanceof Error ? error.message : String(error)}`);
    return refuse(500, "failed");
  }
}

async function handle(request: Request, dependencies: TalkRequestDependencies): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (request.method !== "POST") return refuse(405, "invalid_request");
  const { store, deliver } = dependencies;
  const now = dependencies.now ?? (() => new Date());
  const environment = dependencies.environment ?? "unknown";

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
  const shareAnalysis = body.share_analysis === true;
  if (body.message !== undefined && body.message !== null && typeof body.message !== "string") {
    return refuse(400, "invalid_request");
  }
  // deno-lint-ignore no-control-regex
  const message = (body.message ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (message.length > MAX_TALK_MESSAGE_LENGTH) return refuse(400, "too_long");

  let conversationId: string | null = null;
  let analysis = null;
  if (body.conversation_id !== undefined && body.conversation_id !== null) {
    if (typeof body.conversation_id !== "string" || !UUID.test(body.conversation_id)) {
      return refuse(400, "invalid_request");
    }
    const conversation = await store.getConversation(body.conversation_id);
    if (!conversation || conversation.student_id !== student.id) return refuse(404, "not_found");
    conversationId = conversation.id;
    analysis = await store.latestAnalysis(conversation.id);
  }
  // Sharing needs something to share. The analysis is never sent without the student's yes.
  if (shareAnalysis && (!analysis || analysis.points.length === 0)) return refuse(400, "nothing_to_share");

  const since = new Date(now().getTime() - DAY).toISOString();
  if (await store.countTalkRequestsSince(student.id, since) >= DAILY_TALK_REQUEST_LIMIT) {
    return refuse(429, "daily_limit");
  }

  const saved = await store.addTalkRequest({
    student_id: student.id,
    conversation_id: conversationId,
    analysis_id: shareAnalysis ? analysis!.id : null,
    analysis_shared: shareAnalysis,
    message: message === "" ? null : message,
  });

  let result: Awaited<ReturnType<Deliver>>;
  try {
    result = await deliver({
      environment,
      requested_at: saved.created_at,
      student_email: student.email,
      language: student.language,
      message: saved.message,
      analysis_text: shareAnalysis ? analysisAsText(analysis!) : null,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`talk-request (${environment}): delivery failed: ${reason}`);
    await store.updateTalkRequest(saved.id, { error: reason.slice(0, 500) });
    return refuse(502, "delivery_failed");
  }

  if (result === "not_configured") {
    await store.updateTalkRequest(saved.id, { error: "Not sent: TALK_REQUEST_URL is not set (stub)." });
    // On live a student must never think a request went out when it didn't.
    if (environment === "live") {
      console.error("talk-request (live): TALK_REQUEST_URL is missing, so the request was not sent");
      return refuse(503, "not_configured");
    }
    console.warn(`talk-request (${environment}): saved but not sent, TALK_REQUEST_URL is not set`);
    return Response.json({ ok: true, delivered: false, stub: true }, { headers: corsHeaders });
  }

  await store.updateTalkRequest(saved.id, { delivered_at: now().toISOString() });
  console.log(`talk-request (${environment}): delivered, analysis shared: ${shareAnalysis}`);
  return Response.json({ ok: true, delivered: true }, { headers: corsHeaders });
}

function refuse(status: number, code: string): Response {
  return Response.json({ ok: false, code }, { status, headers: corsHeaders });
}
