// The practical questions (time, pay, language, place, study) come up in every conversation. The
// guide asks them in one message, as a short list. Under that message the student can click the
// answers instead of typing them (components/PracticalCard.tsx).
//
// What is clicked becomes an ordinary message of the student, in plain sentences, and it stands in
// the conversation like any other answer. So the rule stays as it is: the summary only rests on
// what the student sent.

import { type Language, t, type TextKey } from "./i18n";

export const PRACTICAL_SUBJECTS = ["hours", "period", "paid", "languages", "place", "study"] as const;
export type PracticalSubject = (typeof PRACTICAL_SUBJECTS)[number];

const ASKED: Record<PracticalSubject, RegExp> = {
  hours: /\b(uur|uren|hours?)\b/i,
  // Not "when did this start to matter to you?", which asks for a story.
  period: /\b(vanaf|periode|period)\b|\b(wanneer|when)\b(?! (began|begon|begonnen|did|was|were|werd)\b)/i,
  paid: /\b(betaald|onbetaald|paid|unpaid)\b/i,
  languages: /\b(taal|talen|languages?)\b|\bNederlands\b.*\bEngels\b|\bDutch\b.*\bEnglish\b/i,
  place: /\b(buitenland|abroad)\b|\bvast\b.*\bplek\b|\bplek\b.*\bvast\b|\b(in|heel) Nederland\b|\bone place\b|\bin the Netherlands\b/i,
  study: /\b(wat|welke studie)\b.*\b(studeer|studie)\b|\bwelk (studie)?jaar\b|\bwhat\b.*\bstudy(ing)?\b|\b(which|what) year\b|\b(welke|which) (master|bachelor)\b|\bstudeer je (nu|nog)\b|\bare you (still |currently )?(studying|enrolled)\b/i,
};

// The practical subjects the guide asks about in this message, in a fixed order. Only its
// questions count: the lines of a list, and the sentences that end with a question mark. A message
// that repeats what the student said ("eight hours a week, paid") asks nothing. Fewer than two
// subjects gives an empty list: one question is answered faster by typing.
export function practicalSubjects(message: string): PracticalSubject[] {
  const asked = message.split("\n").flatMap((line) =>
    /^\s*([-•*]|\d+[.)])\s/.test(line) ? [line] : line.match(/[^.!?]*\?/g) ?? [],
  );
  const found = PRACTICAL_SUBJECTS.filter((subject) => asked.some((question) => ASKED[subject].test(question)));
  // "How many hours, and when?" is one question about time.
  const questions = new Set(found.map((subject) => (subject === "period" ? "hours" : subject)));
  return questions.size >= 2 ? found : [];
}

// What can be clicked now: the practical questions the guide asked since the student's last answer.
// Usually that is its last message. After a shared CV it can be the one before it.
export function openPracticalSubjects(messages: { role: string; text: string }[]): PracticalSubject[] {
  if (messages.at(-1)?.role !== "guide") return [];
  for (const message of [...messages].reverse()) {
    if (message.role === "student") return [];
    if (message.role !== "guide") continue;
    const found = practicalSubjects(message.text);
    if (found.length > 0) return found;
  }
  return [];
}

export const HOURS = ["4", "8", "12", "16", "24", "32", "40"] as const;
export const PERIODS = ["year", "summer", "after"] as const;
export const LANGUAGES = ["both", "dutch", "english"] as const;
export const PLACES = ["netherlands", "utrecht", "online", "abroad"] as const;
export const STAGES = ["bachelor", "master", "none"] as const;

export type PracticalChoice = {
  hours: "" | (typeof HOURS)[number] | "unknown";
  periods: (typeof PERIODS)[number][];
  paid: "" | "yes" | "no";
  languages: "" | (typeof LANGUAGES)[number];
  places: (typeof PLACES)[number][];
  stage: "" | (typeof STAGES)[number];
  study: string;
};

export const NO_CHOICE: PracticalChoice = { hours: "", periods: [], paid: "", languages: "", places: [], stage: "", study: "" };

// Puts one place on or off the list. "Anywhere in the Netherlands" and "only in or near Utrecht"
// can't both be true, so the one takes the other away.
export function togglePlace(places: PracticalChoice["places"], place: PracticalChoice["places"][number]): PracticalChoice["places"] {
  if (places.includes(place)) return places.filter((item) => item !== place);
  const other = place === "netherlands" ? "utrecht" : place === "utrecht" ? "netherlands" : null;
  return PLACES.filter((item) => item === place || (places.includes(item) && item !== other));
}

const PERIOD_WORDS: Record<(typeof PERIODS)[number], TextKey> = { year: "practicalSayYear", summer: "practicalSaySummer", after: "practicalSayAfter" };
const LANGUAGE_WORDS: Record<(typeof LANGUAGES)[number], TextKey> = { both: "practicalSayBoth", dutch: "practicalSayDutch", english: "practicalSayEnglish" };
const STAGE_WORDS: Record<(typeof STAGES)[number], TextKey> = { bachelor: "practicalSayBachelor", master: "practicalSayMaster", none: "practicalSayNoStudent" };

// The answer in the student's own voice, one short sentence for each thing they chose. Empty when
// nothing was chosen.
export function practicalAnswer(language: Language, choice: PracticalChoice): string {
  const sentences: string[] = [];
  const say = (key: TextKey, values: Record<string, string> = {}) => sentences.push(t(language, key, values));
  if (choice.hours === "unknown") say("practicalSayHoursUnknown");
  else if (choice.hours === "40") say("practicalSayFullTime");
  else if (choice.hours !== "") say("practicalSayHours", { hours: choice.hours });
  if (choice.periods.length > 0) {
    const words = PERIODS.filter((period) => choice.periods.includes(period)).map((period) => t(language, PERIOD_WORDS[period]));
    say("practicalSayPeriod", { period: joined(words, t(language, "practicalAnd")) });
  }
  if (choice.paid !== "") say(choice.paid === "yes" ? "practicalSayPaid" : "practicalSayUnpaid");
  if (choice.languages !== "") say(LANGUAGE_WORDS[choice.languages]);
  const land = choice.places.includes("netherlands") || choice.places.includes("utrecht");
  if (choice.places.includes("netherlands")) say("practicalSayNetherlands");
  if (choice.places.includes("utrecht")) say("practicalSayUtrecht");
  if (choice.places.includes("online")) say(land ? "practicalSayOnlineToo" : "practicalSayOnline");
  if (choice.places.includes("abroad")) say(land || choice.places.includes("online") ? "practicalSayAbroadToo" : "practicalSayAbroad");
  if (choice.stage !== "") say(STAGE_WORDS[choice.stage]);
  const study = choice.study.replace(/\s+/g, " ").trim();
  if (study !== "" && choice.stage !== "none") say("practicalSayStudy", { study: study.replace(/[.!?]+$/, "") });
  return sentences.join("\n");
}

function joined(words: string[], and: string): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} ${and} ${words[words.length - 1]}`;
}
