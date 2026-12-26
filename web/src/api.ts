// Calls to the server functions (chat, talk-request, recommend and alumni). The student's login token goes along,
// so the function knows who is asking. No secret keys here: only the public project URL and the
// publishable key.

import { type AlumniRequest, type AlumniRequestResult, type AlumniResult, readAlumniAnswer, readAlumniRequestAnswer } from "./alumni";
import { type CardsResult, type Reaction, type ReactionResult, readCardsAnswer, readReactionAnswer } from "./cards";
import { type GuideResult, type Progress, readGuideResponse } from "./guide";
import { getConfig, getSupabase } from "./supabase";
import type { Earlier } from "./tracker";

async function callFunction(name: "chat" | "talk-request" | "recommend" | "alumni", body: Record<string, unknown>): Promise<Response> {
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

// The recommendation cards of a conversation. The first time this takes a while: the guide
// chooses the programmes then. After that the saved cards come back at once.
export async function askForCards(conversationId: string): Promise<CardsResult> {
  try {
    const response = await callFunction("recommend", { conversation_id: conversationId });
    return readCardsAnswer(await response.json().catch(() => null));
  } catch {
    return { ok: false, code: "connection" };
  }
}

// "Show more": new cards for this conversation, chosen with the likes and dislikes. What was
// shown before does not come back. This takes as long as the first cards.
export async function askForMore(conversationId: string): Promise<CardsResult> {
  try {
    const response = await callFunction("recommend", { action: "more", conversation_id: conversationId });
    return readCardsAnswer(await response.json().catch(() => null));
  } catch {
    return { ok: false, code: "connection" };
  }
}

// A like or dislike on a card, or null to take it back. Sent only when the student chooses.
export async function sendReaction(conversationId: string, cardId: string, reaction: Reaction | null): Promise<ReactionResult> {
  try {
    const response = await callFunction("recommend", { action: "react", conversation_id: conversationId, card_id: cardId, reaction });
    return readReactionAnswer(await response.json().catch(() => null));
  } catch {
    return { ok: false, code: "connection" };
  }
}

// Puts a programme of an earlier conversation on the tracker: its card gets a like, and the
// database does the rest. A card that still had a like, because the student took the programme off
// the tracker, loses that one first. Otherwise nothing would change.
export async function keepEarlier(item: Pick<Earlier, "conversationId" | "cardId" | "reaction">): Promise<void> {
  for (const reaction of item.reaction === "like" ? ([null, "like"] as const) : (["like"] as const)) {
    const result = await sendReaction(item.conversationId, item.cardId, reaction);
    if (!result.ok) throw new Error(`The programme was not saved: ${result.code}`);
  }
}

// Why a disliked card was not for the student, or null to take it away. Sent only when the
// student chooses: skipping sends nothing.
export async function sendReason(conversationId: string, cardId: string, reason: string | null): Promise<ReactionResult> {
  try {
    const response = await callFunction("recommend", { action: "reason", conversation_id: conversationId, card_id: cardId, reason });
    return readReactionAnswer(await response.json().catch(() => null));
  } catch {
    return { ok: false, code: "connection" };
  }
}

// The alumni who work in a field of this conversation's cards. Only alumni who gave permission
// are in the guide, without a phone number or an email address.
export async function askForAlumni(conversationId: string): Promise<AlumniResult> {
  try {
    const response = await callFunction("alumni", { conversation_id: conversationId });
    return readAlumniAnswer(await response.json().catch(() => null));
  } catch {
    return { ok: false, code: "connection" };
  }
}

// Asks Impact Connect for a conversation with an alumnus. Sent only when the student clicks.
export async function sendAlumniRequest(conversationId: string, request: AlumniRequest): Promise<AlumniRequestResult> {
  try {
    const response = await callFunction("alumni", {
      action: "request",
      conversation_id: conversationId,
      card_id: request.cardId,
      alumnus_id: request.alumnusId,
      field: request.field,
      name: request.name.trim(),
      study: request.study.trim(),
      question: request.question.trim(),
    });
    return readAlumniRequestAnswer(await response.json().catch(() => null));
  } catch {
    return { ok: false, code: "connection" };
  }
}
