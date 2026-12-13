import { assert, assertStringIncludes } from "jsr:@std/assert@1";
import { COSTS, FIELDS, TYPES, WAYS_OF_CONTRIBUTING } from "../sync/vocabulary.ts";
import { CHOOSE_RULES, EXCLUSION_RULES } from "./instructions.ts";

Deno.test("the instructions for the cards use no semicolon and no middle dot, so the why-lines don't pick them up", () => {
  for (const rules of [CHOOSE_RULES, EXCLUSION_RULES]) {
    assert(!rules.includes(";"), "a semicolon in the instructions");
    assert(!rules.includes("·"), "a middle dot in the instructions");
    assert(!rules.includes("—"), "a long dash in the instructions");
  }
  assertStringIncludes(CHOOSE_RULES, "Never use a semicolon or a middle dot");
});

Deno.test("Claude is told every tag it may leave out, straight from the sheet's fixed lists", () => {
  for (const tag of [...TYPES, ...FIELDS, ...WAYS_OF_CONTRIBUTING, ...COSTS]) assertStringIncludes(EXCLUSION_RULES, tag);
});

Deno.test("the rules that keep the why-lines honest are in the instructions", () => {
  assertStringIncludes(CHOOSE_RULES, "The analysis holds only what the student said.");
  assertStringIncludes(CHOOSE_RULES, "Don't add traits, wishes or experience that are not in the analysis.");
  assertStringIncludes(CHOOSE_RULES, "Use only programmes from the list, by their id.");
  assertStringIncludes(CHOOSE_RULES, "No promises that they will get in");
  assertStringIncludes(CHOOSE_RULES, "Never choose a programme that goes against something the student doesn't want.");
  assertStringIncludes(EXCLUSION_RULES, "When in doubt, give nothing.");
});

Deno.test("likes and dislikes steer the choice, and never show up in a why-line", () => {
  assertStringIncludes(CHOOSE_RULES, "They are not on the list, and you never choose them again.");
  assertStringIncludes(CHOOSE_RULES, "One dislike doesn't rule out a whole type or field. The analysis still weighs most.");
  assertStringIncludes(CHOOSE_RULES, "Never mention the earlier programmes, the likes or the dislikes in a why-line.");
});
