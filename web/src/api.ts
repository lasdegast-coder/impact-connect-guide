// Calls to the server functions (chat and talk-request). The student's login token goes along,
// so the function knows who is asking. No secret keys here: only the public project URL and the
// publishable key.

import { type GuideResult, type Progress, readGuideResponse } from "./guide";
import { getConfig, getSupabase } from "./supabase";

async function callFunction(name: "chat" | "talk-request", body: Record<string, unknown>): Promise<Response> {
  const config = getConfig();
  const { data } = await getSupabase().auth.getSession();
  return fetch(`${config.supabaseUrl}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": config.supabasePublishableKey,
      "Authorization": `Bearer ${data.session?.access_token ?? ""}`,
    },
    body: JSON.stringify(body),
  });
}

// Asks the chat function for something (see supabase/functions/chat/handler.ts for the actions).
// `onProgress` gets the guide's message piece by piece while it is written.
export async function askGuide(
  body: Record<string, unknown>,
  onProgress?: (progress: Progress) => void,
): Promise<GuideResult> {
  try {
    return await readGuideResponse(await callFunction("chat", body), onProgress);
  } catch {
    return { ok: false, code: "connection" };
  }
}

export type TalkResult =
  | { ok: true; delivered: boolean } // delivered is false on the test version, where nothing is sent yet
  | { ok: false; code: string };

export type TalkRequest = { conversationId: string | null; shareAnalysis: boolean; message: string };

// "I want a conversation with a person". Sent only when the student clicks the button.
export async function sendTalkRequest(request: TalkRequest): Promise<TalkResult> {
  try {
    const response = await callFunction("talk-request", {
      ...(request.conversationId ? { conversation_id: request.conversationId } : {}),
      share_analysis: request.shareAnalysis,
      ...(request.message.trim() ? { message: request.message.trim() } : {}),
    });
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (body?.ok === true) return { ok: true, delivered: body.delivered === true };
    return { ok: false, code: typeof body?.code === "string" ? body.code : "failed" };
  } catch {
    return { ok: false, code: "connection" };
  }
}
