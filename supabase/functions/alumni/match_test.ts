import { assert, assertEquals } from "jsr:@std/assert@1";
import { FIELDS } from "../sync/vocabulary.ts";
import { FIELD_WORDS, fieldsOfInterest, mix } from "./match.ts";

Deno.test("every field of the catalogue has its own words, and no others have", () => {
  assertEquals(Object.keys(FIELD_WORDS).sort(), [...FIELDS].sort());
  for (const field of FIELDS) assert(FIELD_WORDS[field].length > 0, field);
});

Deno.test("an alumnus lands under the fields their own words touch", () => {
  assertEquals(fieldsOfInterest("Energy transition, LCA, policy"), [
    "Climate & Energy",
    "Circular Economy & Materials",
    "Policy & Governance",
  ]);
  assertEquals(fieldsOfInterest("Biodiversity and nature restoration"), ["Nature & Biodiversity"]);
  assertEquals(fieldsOfInterest("Sustainable finance; ESG reporting"), ["Sustainable Business & Finance"]);
});

Deno.test("Dutch and English words both count, whatever the capitals and accents", () => {
  assertEquals(fieldsOfInterest("ENERGIETRANSITIE"), ["Climate & Energy"]);
  assertEquals(fieldsOfInterest("circulaire economie"), ["Circular Economy & Materials"]);
  assertEquals(fieldsOfInterest("Klimaatadaptatie en waterbeheer"), ["Climate & Energy", "Water & Oceans"]);
  assertEquals(fieldsOfInterest("Carrière en loopbaan"), ["Personal & Career Development"]);
});

Deno.test("a word with a star matches every word that starts with it, a word without only itself", () => {
  // "energ*" matches energy, energie and energietransitie.
  assertEquals(fieldsOfInterest("energie"), ["Climate & Energy"]);
  // "water" is a whole word: hydrogen in Dutch (waterstof) is energy, not water.
  assertEquals(fieldsOfInterest("waterstof"), ["Climate & Energy"]);
  assertEquals(fieldsOfInterest("Water management"), ["Water & Oceans"]);
  // "law" is a whole word.
  assertEquals(fieldsOfInterest("lawn care"), []);
  assertEquals(fieldsOfInterest("Environmental law"), ["Policy & Governance"]);
  // "materials" is a whole word: materiality is about reporting, not about materials.
  assertEquals(fieldsOfInterest("materiality"), []);
  assertEquals(fieldsOfInterest("Biobased materials"), ["Circular Economy & Materials"]);
});

Deno.test("words that are joined with a dash or a slash are read as separate words", () => {
  assertEquals(fieldsOfInterest("built-environment"), ["Cities & Built Environment"]);
  assertEquals(fieldsOfInterest("nature-based solutions"), ["Nature & Biodiversity"]);
  assertEquals(fieldsOfInterest("start-ups"), ["Sustainable Business & Finance"]);
  assertEquals(fieldsOfInterest("food/agriculture"), ["Food & Agriculture"]);
});

Deno.test("general words give no field, and neither does an empty answer", () => {
  assertEquals(fieldsOfInterest("Sustainability"), []);
  assertEquals(fieldsOfInterest("Sustainable development"), []);
  assertEquals(fieldsOfInterest("Project management, innovation"), []);
  assertEquals(fieldsOfInterest("-"), []);
  assertEquals(fieldsOfInterest("   "), []);
  assertEquals(fieldsOfInterest(null), []);
});

Deno.test("the order number of a text is always the same and differs between texts", () => {
  assertEquals(mix("student-1alumnus-1"), mix("student-1alumnus-1"));
  assert(mix("student-1alumnus-1") !== mix("student-2alumnus-1"));
  assert(Number.isInteger(mix("")) && mix("") >= 0);
});
