// Hands a "talk to a person" request to Impact Connect's existing conversation-request flow.
//
// ---------------------------------------------------------------------------------------------
// STUB: WAITING FOR THE TEAM. The address of the conversation-request form (its Apps Script web
// app) and the names of its fields are not known yet (PLAN.md, section 10, open question 5).
// Until they are:
//   - without the secret TALK_REQUEST_URL nothing is sent. On the test project the request is
//     saved and the website says it was not sent to the team. On the live project the student
//     gets an error instead of a false "sent".
//   - toFormFields() below uses placeholder field names. Replace them with the form's real ones.
// When the details arrive: fill in toFormFields(), update the test in deliver_test.ts, and set
// TALK_REQUEST_URL in Supabase (Edge Functions → Secrets) for test and live.
// ---------------------------------------------------------------------------------------------

import type { Analysis } from "../_shared/analysis.ts";
import type { Language } from "../_shared/store.ts";

export type TalkRequestDelivery = {
  environment: string;
  requested_at: string;
  student_email: string;
  language: Language;
  message: string | null;
  // The analysis as plain text, only when the student ticked "share my analysis".
  analysis_text: string | null;
};

export type Deliver = (request: TalkRequestDelivery) => Promise<"delivered" | "not_configured">;

export function formDelivery(url: string | undefined, fetchFn: typeof fetch = fetch): Deliver {
  return async (request) => {
    if (!url) return "not_configured";
    const response = await fetchFn(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toFormFields(request)),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`The conversation-request form answered with status ${response.status}.`);
    return "delivered";
  };
}

// PLACEHOLDER field names, to be replaced by the names the team's form uses.
export function toFormFields(request: TalkRequestDelivery): Record<string, string> {
  return {
    source: `Impact Connect guide (${request.environment})`,
    requested_at: request.requested_at,
    student_email: request.student_email,
    language: request.language,
    message: request.message ?? "",
    analysis: request.analysis_text ?? "",
  };
}

// The analysis as the team member will read it: every point with the student's own words, and
// the student's correction where there is one.
export function analysisAsText(analysis: Analysis): string {
  const lines = [
    analysis.confirmed_at
      ? `Analysis, confirmed by the student on ${analysis.confirmed_at.slice(0, 10)} (route: ${analysis.route})`
      : `Analysis, not yet confirmed by the student (route: ${analysis.route})`,
    "",
  ];
  for (const point of analysis.points) {
    const sentence = point.corrected_text ?? point.text;
    const correction = point.corrected_text ? ` [corrected by the student, the guide wrote: ${point.text}]` : "";
    lines.push(`- (${point.category}) ${sentence} — the student said: "${point.quote}"${correction}`);
  }
  const practical = Object.entries(analysis.practical_constraints)
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : value}`);
  if (practical.length > 0) lines.push("", `Practical: ${practical.join("; ")}`);
  if (analysis.open_questions.length > 0) {
    lines.push("", "Still open:", ...analysis.open_questions.map((question) => `- ${question}`));
  }
  return lines.join("\n");
}
