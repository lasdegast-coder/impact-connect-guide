// What the website reads straight from the database. The database's own security rules decide
// what comes back: a student only ever gets their own rows. The website writes two things here,
// the consent and the language. Everything else is written by the server functions.

import type { Analysis, ChatMessage, Conversation, Student } from "./guide";
import type { Language } from "./i18n";
import { getSupabase } from "./supabase";

export type Loaded = {
  student: Student | null;
  conversation: Conversation | null;
  messages: ChatMessage[];
  analysis: Analysis | null;
};

const CONVERSATION_COLUMNS = "id, route, language, step, presented_at, created_at, ended_at";

// The student, their open conversation (the latest one that wasn't closed), and its messages
// and analysis. This is what lets a student come back later and continue.
export async function loadEverything(userId: string): Promise<Loaded> {
  const supabase = getSupabase();
  const student = await supabase.from("students").select("id, email, language, consent_given_at").eq("id", userId).maybeSingle();
  if (student.error) throw student.error;

  const conversation = await supabase
    .from("conversations")
    .select(CONVERSATION_COLUMNS)
    .eq("student_id", userId)
    .is("ended_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (conversation.error) throw conversation.error;
  if (!conversation.data) return { student: student.data as Student | null, conversation: null, messages: [], analysis: null };

  const id = (conversation.data as Conversation).id;
  const [messages, analysis] = await Promise.all([
    // Only what was said: the student's messages and the guide's. Rows without text are the
    // guide's bookkeeping.
    supabase.from("messages").select("id, role, text").eq("conversation_id", id).in("role", ["student", "guide"]).not("text", "is", null).order("seq"),
    supabase.from("analyses").select("*").eq("conversation_id", id).order("version", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (messages.error) throw messages.error;
  if (analysis.error) throw analysis.error;
  return {
    student: student.data as Student | null,
    conversation: conversation.data as Conversation,
    messages: (messages.data ?? []) as ChatMessage[],
    analysis: analysis.data as Analysis | null,
  };
}

// Records that the student agreed on the start screen, and in which language they use the site.
export async function saveConsent(userId: string, language: Language): Promise<string> {
  const at = new Date().toISOString();
  const { error } = await getSupabase().from("students").update({ consent_given_at: at, language }).eq("id", userId);
  if (error) throw error;
  return at;
}

// Remembers the language with the student, so the team writes back in the right one. Not
// important enough to bother the student when it fails.
export async function saveLanguage(userId: string, language: Language): Promise<void> {
  await getSupabase().from("students").update({ language }).eq("id", userId);
}
