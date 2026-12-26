// Hands a request for a conversation with an alumnus to Impact Connect's existing alumni-linking
// flow. The team does the introduction from there: the guide never contacts an alumnus.
//
// ---------------------------------------------------------------------------------------------
// STUB: WAITING FOR THE TEAM. The address of the Apps Script behind the website form and the
// exact names of its fields are not known yet (PLAN.md, section 10, open question 4). Until
// they are:
//   - without the secret ALUMNI_REQUEST_URL nothing is sent. On the test project the request is
//     saved and the website says it was not sent to the team. On the live project the student
//     gets an error instead of a false "sent".
//   - toFormFields() below uses the column names of the alumni-linking tab as far as they are
//     known. What "Voorkeur" holds is not known, so it is left out.
// When the details arrive: fill in toFormFields(), update the test in handler_test.ts, and set
// ALUMNI_REQUEST_URL in Supabase (Edge Functions → Secrets) for test and live.
// ---------------------------------------------------------------------------------------------

import type { Language } from "../_shared/store.ts";

export type AlumniRequestDelivery = {
  environment: string;
  requested_at: string;
  // The student typed their name and study for this request. The guide doesn't keep them.
  student_name: string;
  student_email: string;
  study: string;
  language: Language;
  question: string;
  field: string; // the field of the programme the student found the alumnus under
  alumnus_name: string;
  programme_name: string;
};

export type Deliver = (request: AlumniRequestDelivery) => Promise<"delivered" | "not_configured">;

export function formDelivery(url: string | undefined, fetchFn: typeof fetch = fetch): Deliver {
  return async (request) => {
    if (!url) return "not_configured";
    const response = await fetchFn(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toFormFields(request)),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`The alumni-linking form answered with status ${response.status}.`);
    return "delivered";
  };
}

// The columns of the "Alumni gelinkte personen overzicht" tab, plus where the request came from.
// To be checked against the form's real field names.
export function toFormFields(request: AlumniRequestDelivery): Record<string, string> {
  return {
    "source": `Impact Connect guide (${request.environment})`,
    "requested_at": request.requested_at,
    "Student": request.student_name,
    "E-mail student": request.student_email,
    "Studie": request.study,
    "Vraag": request.question,
    "Thema's": request.field,
    "Kandidaten": request.alumnus_name,
    "programme": request.programme_name,
    "language": request.language,
  };
}
