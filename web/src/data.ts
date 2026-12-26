// What the website reads straight from the database. The database's own security rules decide
// what comes back: a student only ever gets their own rows. The website writes five things
// here: the consent, the language, the two privacy choices, what the student does on the
// tracker (moving a programme to another stage, taking it off), and throwing away the
// recommendations of earlier conversations. Everything else is written by the server functions.

import type { Analysis, ChatMessage, Conversation, Student } from "./guide";
import type { Language } from "./i18n";
import type { PrivacyChoices } from "./privacy";
import { getSupabase } from "./supabase";
import { type Earlier, type EarlierRow, readEarlier, readTracked, type Stage, type Tracked, type TrackedRow } from "./tracker";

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
  const [student] = await Promise.all([
    supabase.from("students").select("id, email, language, consent_given_at, team_may_read, study_end_year").eq("id", userId).maybeSingle(),
    // The last visit: without a study end year, everything goes 12 months after it. Not
    // important enough to stop the page when it fails.
    supabase.rpc("note_visit").then(() => undefined),
  ]);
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
    // Only what was said: the student's messages and the guide's, and the list noted from a CV
    // the student shared. Rows without text are the guide's bookkeeping.
    supabase.from("messages").select("id, role, text").eq("conversation_id", id).in("role", ["student", "guide", "cv"]).not("text", "is", null).order("seq"),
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

// Records that the student agreed on the start screen, their two privacy choices, and in which
// language they use the site.
export async function saveConsent(userId: string, language: Language, choices: PrivacyChoices): Promise<string> {
  const at = new Date().toISOString();
  const { error } = await getSupabase()
    .from("students")
    .update({ consent_given_at: at, language, team_may_read: choices.team_may_read, study_end_year: choices.study_end_year })
    .eq("id", userId);
  if (error) throw error;
  return at;
}

// A changed privacy choice, from the settings.
export async function savePrivacy(userId: string, changes: Partial<PrivacyChoices>): Promise<void> {
  const { error } = await getSupabase().from("students").update(changes).eq("id", userId);
  if (error) throw error;
}

// Remembers the language with the student, so the team writes back in the right one. Not
// important enough to bother the student when it fails.
export async function saveLanguage(userId: string, language: Language): Promise<void> {
  await getSupabase().from("students").update({ language }).eq("id", userId);
}

// What the tracker page shows of a programme.
const PROGRAMME = "programme:programmes(id, name, host, type, url, deadline_status, next_deadline, logo:programme_logos(path))";

// The programmes on the student's tracker, in the order they were saved. A like on a
// recommendation card puts a programme there: the database does that itself.
export async function loadTracker(userId: string): Promise<Tracked[]> {
  const { data, error } = await getSupabase()
    .from("shortlist")
    .select(`id, stage, ${PROGRAMME}`)
    // Staff may read every tracker. On this screen everyone sees only their own.
    .eq("student_id", userId)
    .order("added_at")
    .order("id");
  if (error) throw error;
  const today = new Date().toISOString().slice(0, 10);
  return ((data ?? []) as unknown as TrackedRow[]).flatMap((row) => readTracked(row, today) ?? []);
}

// Puts a programme of the student's own tracker in another stage.
export async function moveTracked(id: string, stage: Stage): Promise<void> {
  const { data, error } = await getSupabase().from("shortlist").update({ stage }).eq("id", id).select("id");
  if (error) throw error;
  // Nothing changed: the programme is no longer on the tracker.
  if (!data || data.length === 0) throw new Error("The programme is not on the tracker.");
}

// Takes a programme off the student's own tracker. The like on its card stays as it is.
export async function removeTracked(id: string): Promise<void> {
  const { error } = await getSupabase().from("shortlist").delete().eq("id", id);
  if (error) throw error;
}

// The programmes on the cards of the student's earlier conversations: the ones that were closed
// with "Start over". The newest come first.
export async function loadEarlier(userId: string): Promise<Earlier[]> {
  const { data, error } = await getSupabase()
    .from("recommendations")
    .select(`id, conversation_id, reaction, ${PROGRAMME}, conversations!inner(ended_at)`)
    .eq("student_id", userId)
    .not("conversations.ended_at", "is", null)
    .order("created_at", { ascending: false })
    .order("position");
  if (error) throw error;
  const today = new Date().toISOString().slice(0, 10);
  return readEarlier((data ?? []) as unknown as EarlierRow[], today);
}

// Throws the cards of the student's earlier conversations away, for good. The tracker and the
// open conversation stay as they are: the database lets nothing else go
// (supabase/migrations/20261226160706_throw_away_earlier_recommendations.sql).
export async function discardEarlier(userId: string): Promise<void> {
  const supabase = getSupabase();
  const closed = await supabase.from("conversations").select("id").eq("student_id", userId).not("ended_at", "is", null);
  if (closed.error) throw closed.error;
  const ids = (closed.data as { id: string }[]).map((conversation) => conversation.id);
  const { error } = await supabase.from("recommendations").delete().eq("student_id", userId).in("conversation_id", ids);
  if (error) throw error;
}
