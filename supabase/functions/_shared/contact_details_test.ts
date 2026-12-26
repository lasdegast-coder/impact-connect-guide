import { assert, assertEquals } from "jsr:@std/assert@1";
import { hasContactDetails, removePersonalDetails } from "./contact_details.ts";

Deno.test("email addresses and phone numbers are recognised", () => {
  assert(hasContactDetails("mail anna@example.com"));
  assert(hasContactDetails("bel 06 12 34 56 78"));
  assert(hasContactDetails("+31 (0)6-12345678"));
  assert(!hasContactDetails("Ik heb 8 uur per week in 2026 en 2027."));
  assert(!hasContactDetails("Stage van 2023 - 2024 bij een waterschap."));
});

Deno.test("a CV is cleaned of contact details and other personal data before the guide reads it", () => {
  const cv = [
    "Anna Jansen",
    "anna.jansen@student.uu.nl | 06-12345678 | linkedin.com/in/annajansen",
    "Geboren 12-03-2003, Biltstraat 12, 3572 BB Utrecht",
    "https://annajansen.nl",
    "2021 - 2024  Bachelor Aardwetenschappen",
    "2023 - 2024  Stage Waterschap Rijnland",
  ].join("\n");
  const cleaned = removePersonalDetails(cv);
  for (const secret of ["anna.jansen@student.uu.nl", "06-12345678", "linkedin.com", "12-03-2003", "3572 BB", "annajansen.nl"]) {
    assert(!cleaned.includes(secret), `${secret} should be removed`);
  }
  assert(cleaned.includes("2021 - 2024  Bachelor Aardwetenschappen"));
  assert(cleaned.includes("2023 - 2024  Stage Waterschap Rijnland"));
  assertEquals(hasContactDetails(cleaned.split("\n").slice(0, 4).join(" ")), false);
});

Deno.test("the website cleans with a word in the student's own language", () => {
  const cleaned = removePersonalDetails("Mail: anna@example.org\nStage Waterschap Rijnland", "[weggehaald]");
  assertEquals(cleaned, "Mail: [weggehaald]\nStage Waterschap Rijnland");
});
