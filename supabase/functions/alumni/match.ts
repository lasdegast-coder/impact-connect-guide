// Which alumni belong to which field of a programme (step 8).
//
// A programme has its fields from a fixed list (the Catalogue sheet, see sync/vocabulary.ts).
// An alumnus wrote their fields of interest in their own words in the alumni form. This file
// connects the two with a list of words per field: an alumnus is shown under a field when one
// of that field's words is in what they wrote. No model is involved, so the same alumnus always
// lands under the same fields, and the list below is the whole rule.
//
// How a word is matched: capitals and accents don't matter. A word ending in * matches every
// word that starts with it ("energ*" matches energy and energie). Without * the whole word has
// to be there ("law" does not match "lawn"). A word may be several words long.
//
// The words were checked on 13 December 2026 against how the alumni in the sheet wrote their
// interests (counted without names): most write a few short English terms, some Dutch. General
// words such as "sustainability", "strategy" or "innovation" are left out on purpose: they say
// nothing about a field. A doubtful match does little harm, because the student sees the
// alumnus's own words next to their name.
//
// When alumni start writing something that should count for a field, add the word here and
// deploy the function.

import { FIELDS } from "../sync/vocabulary.ts";

export type Field = (typeof FIELDS)[number];

export const FIELD_WORDS: Record<Field, string[]> = {
  "Climate & Energy": [
    "climate*", "klimaat*", "energ*", "renewable*", "hernieuwbar*", "solar", "wind", "hydrogen", "waterstof",
    "electric*", "elektric*", "grid", "battery*", "batterij*", "emission*", "emissie*", "carbon*", "co2",
    "net zero", "decarb*", "warmtetransitie", "heat transition",
  ],
  "Nature & Biodiversity": [
    "nature", "natuur*", "biodivers*", "ecolog*", "ecosyste*", "conservation", "rewilding", "wildlife",
    "forest*", "bos", "bossen", "bosbeheer", "restoration", "landscape*", "landschap*", "greening",
  ],
  "Water & Oceans": [
    "water", "waterbeheer", "watermanagement", "waterkwaliteit", "waterveiligheid", "ocean*", "oceaan", "oceanen",
    "marine", "sea", "zee", "coast*", "kust*", "river*", "rivier*", "flood*", "hydrolog*", "delta", "drought",
    "droogte",
  ],
  "Food & Agriculture": [
    "food*", "voedsel*", "agri*", "agro*", "landbouw*", "farm*", "protein*", "eiwit*", "nutrition", "voeding",
    "soil*", "bodem*", "regenerative",
  ],
  "Circular Economy & Materials": [
    "circular*", "circulair*", "waste", "afval*", "materials", "materialen", "materiaal", "material science",
    "raw material*", "grondstof*", "recycl*", "reuse", "hergebruik", "plastic*", "textile*", "textiel",
    "packaging", "verpakking*", "lca", "life cycle", "biobased", "bio-based",
  ],
  "Cities & Built Environment": [
    "city", "cities", "stad", "steden", "stedelijk*", "urban*", "built environment", "gebouwde omgeving", "housing",
    "wonen", "building*", "bouw", "construction*", "architect*", "mobility", "mobiliteit", "transport*", "aviation",
    "infrastructur*", "spatial*", "ruimtelijk*", "gebied*",
  ],
  "Sustainable Business & Finance": [
    "business*", "bedrijfsleven", "financ*", "invest*", "venture capital", "esg", "csr", "csrd", "mvo", "corporate",
    "entrepreneur*", "ondernem*", "startup*", "start-up*", "consult*", "reporting", "supply chain*", "bank*",
    "impact management", "impactmanagement",
  ],
  "Policy & Governance": [
    "policy", "policies", "beleid*", "governance", "bestuur*", "government*", "overheid", "politic*", "politiek*",
    "democra*", "diploma*", "negotiation*", "international relations", "eu", "law", "recht", "legal",
    "regulation*", "regelgeving", "public sector", "publieke sector", "municipal*", "gemeente*", "public affairs",
    "lobby*", "advocacy",
  ],
  "Social Justice & Inclusion": [
    "justice", "rechtvaardig*", "inclusion", "inclusie", "inclusivity", "inclusiviteit", "equality", "gelijkheid", "equity", "diversity", "diversiteit",
    "human rights", "mensenrechten", "gender", "poverty", "armoede", "decoloni*",
  ],
  "International Development": [
    "international development", "development cooperation", "ontwikkelingssamenwerking", "global south",
    "developing countr*", "ontwikkelingsland*", "humanitarian", "global development",
  ],
  "Health & Wellbeing": [
    "health*", "gezondheid*", "wellbeing", "well-being", "welzijn", "mental", "medical", "zorg",
  ],
  "Education, Activism & Engagement": [
    "education*", "onderwijs", "educatie", "teaching", "activis*", "advocacy", "engagement", "participation",
    "participatie", "campaign*", "campagne*", "communication*", "communicatie", "awareness", "bewustwording",
    "behaviour change", "behavior change", "gedragsverandering", "environmental psychology", "milieupsychologie",
    "journalis*", "storytelling",
    "videograph*", "youth", "jongeren",
  ],
  "Personal & Career Development": [
    "career*", "carriere*", "loopbaan*", "personal development", "persoonlijke ontwikkeling", "leadership",
    "leiderschap", "coaching", "mentoring",
  ],
};

// Lowercase, without accents, and with everything that is not a letter or a number as a space.
function plain(text: string): string {
  const letters = text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return ` ${letters.replace(/[^a-z0-9]+/g, " ").trim()} `;
}

function hasWord(text: string, word: string): boolean {
  const start = word.endsWith("*");
  const wanted = plain(start ? word.slice(0, -1) : word);
  // `wanted` starts and ends with a space. For a word with * the space at the end goes, so the
  // word may run on.
  return text.includes(start ? wanted.slice(0, -1) : wanted);
}

// The fields of the fixed list that an alumnus's own words about their interests touch.
export function fieldsOfInterest(text: string | null): Field[] {
  if (!text || text.trim() === "") return [];
  const written = plain(text);
  return FIELDS.filter((field) => FIELD_WORDS[field].some((word) => hasWord(written, word)));
}

// A number that depends on the text and nothing else. Used to give every student their own,
// steady order of alumni, so not every request lands with the same few people.
export function mix(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
