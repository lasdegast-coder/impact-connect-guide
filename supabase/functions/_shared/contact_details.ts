// What counts as contact details, in one place. The sync uses it so that alumni phone numbers
// and email addresses never arrive. The chat uses it so that no analysis point holds any, and
// to clean a CV before Claude reads it. The website uses the same file for the same cleaning. public.has_contact_details() in the database applies
// the same two patterns as a second check.

const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_PATTERN = /(\+|00)?[0-9]([\s().-]*[0-9]){8,}/;

// True when a text contains something that looks like an email address or a phone number
// (at least 9 digits, optionally separated by spaces, dots, dashes or brackets).
export function hasContactDetails(text: string): boolean {
  return EMAIL_PATTERN.test(text) || PHONE_PATTERN.test(text);
}

// What stands where something was taken out. The website shows the student the same cleaning with
// a word in their own language ("[weggehaald]").
export const REMOVED = "[removed]";

// The same patterns, plus the other personal details a CV usually carries. Each one is replaced
// everywhere it occurs. The phone pattern here stays on one line, so that two year ranges under
// each other ("2019 - 2021" and "2021 - 2023") are not mistaken for one long number.
const PERSONAL_DETAILS: RegExp[] = [
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, // email addresses
  /\b(https?:\/\/|www\.)\S+/gi, // web addresses
  /\b[a-z0-9-]+\.(com|nl|org|net|io|eu|be|de)\/\S*/gi, // linkedin.com/in/..., github.com/...
  /\b[0-3]?[0-9][-/.][01]?[0-9][-/.](19|20)[0-9]{2}\b/g, // full dates, such as a date of birth
  /(\+|00)?[0-9]([ \t().-]*[0-9]){8,}/g, // phone numbers
  /\b[1-9][0-9]{3} ?[A-Z]{2}\b/g, // Dutch postcodes
];

// Cleans a CV before anything else looks at it: in the student's browser, so they see what is
// read, and again in the chat function. This is a first filter, not a guarantee: Claude is also
// told to leave personal details out, and every line it notes is checked again.
export function removePersonalDetails(text: string, marker: string = REMOVED): string {
  return PERSONAL_DETAILS.reduce((cleaned, pattern) => cleaned.replace(pattern, marker), text);
}
