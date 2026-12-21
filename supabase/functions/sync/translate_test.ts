import { assert, assertEquals, assertNotEquals, assertStringIncludes } from "jsr:@std/assert@1";
import type { ModelReply, ModelRequest } from "../_shared/claude.ts";
import { checkTranslation, sourceHash, type Texts, textsOf, translateTexts } from "./translate.ts";

const ORIGINAL: Texts = textsOf({
  description: "An online externship with a big GIS project.",
  one_liner: null,
  good_fit_for: "Students who want remote project experience.",
  duration: "6 to 12 weeks",
  location_details: "",
  costs_details: "Not paid",
  deadline_details: null,
  topics: ["conservation", "gis"],
  skills: ["project work"],
});

const DUTCH = {
  description: "Een online externship met een groot GIS-project.",
  good_fit_for: "Studenten die op afstand projectervaring willen opdoen.",
  duration: "6 tot 12 weken",
  costs_details: "Onbetaald",
  topics: ["natuurbehoud", "gis"],
  skills: ["projectwerk"],
};

function reply(answer: unknown, stopReason = "end_turn"): ModelReply {
  return {
    model: "claude-opus-5-5",
    blocks: [{ type: "text", text: JSON.stringify(answer) }],
    stopReason,
    usage: { input_tokens: 300, output_tokens: 200, cache_read_tokens: 0, cache_write_tokens: 0, cost_usd: 0.0052 },
  };
}

Deno.test("only the parts that hold something are sent, and a good translation comes back whole", async () => {
  const requests: ModelRequest[] = [];
  const translation = await translateTexts((request) => {
    requests.push(request);
    return Promise.resolve(reply({ language: "nl", texts: DUTCH }));
  }, ORIGINAL);

  assertEquals(requests.length, 1);
  const sent = requests[0].messages[0].content[0].text as string;
  assertStringIncludes(sent, "An online externship");
  assert(!sent.includes("one_liner") && !sent.includes("location_details"), "empty parts are not sent");
  const schema = requests[0].jsonSchema as { properties: { texts: { required: string[] } } };
  assertEquals(schema.properties.texts.required, ["description", "good_fit_for", "duration", "costs_details", "topics", "skills"]);

  assertEquals(translation?.language, "nl");
  assertEquals(translation?.texts, { ...textsOf({}), ...DUTCH });
  assertEquals(translation?.usage.cost_usd, 0.0052);
});

Deno.test("a translation with missing or extra parts is not used", () => {
  const missing = { ...DUTCH } as Record<string, unknown>;
  delete missing.duration;
  assertEquals(checkTranslation(ORIGINAL, { language: "nl", texts: missing }), null);
  assertEquals(checkTranslation(ORIGINAL, { language: "nl", texts: { ...DUTCH, topics: ["natuurbehoud"] } }), null, "a tag went missing");
  assertEquals(checkTranslation(ORIGINAL, { language: "nl", texts: { ...DUTCH, skills: ["project, werk"] } }), null, "a tag with a comma");
  assertEquals(checkTranslation(ORIGINAL, { language: "de", texts: DUTCH }), null, "only Dutch or English");
  assertEquals(checkTranslation(ORIGINAL, { language: "nl", texts: { ...DUTCH, duration: " " } }), null, "an empty text");
  assertEquals(
    checkTranslation(ORIGINAL, { language: "nl", texts: { ...DUTCH, description: "x".repeat(500) } }),
    null,
    "far longer than the original",
  );
  assertEquals(
    checkTranslation(ORIGINAL, { language: "nl", texts: { ...DUTCH, costs_details: "Mail info@example.org" } }),
    null,
    "contact details the original didn't have",
  );
  // A part the original doesn't have is ignored, never saved.
  const extra = checkTranslation(ORIGINAL, { language: "nl", texts: { ...DUTCH, one_liner: "Iets nieuws" } });
  assertEquals(extra?.texts.one_liner, null);
});

Deno.test("an answer that broke off or isn't JSON gives no translation", async () => {
  assertEquals(await translateTexts(() => Promise.resolve(reply({ language: "nl", texts: DUTCH }, "max_tokens")), ORIGINAL), null);
  const broken: ModelReply = { ...reply({}), blocks: [{ type: "text", text: "{ not json" }] };
  assertEquals(await translateTexts(() => Promise.resolve(broken), ORIGINAL), null);
  // Nothing to translate: Claude is not asked.
  assertEquals(await translateTexts(() => Promise.reject(new Error("not called")), textsOf({})), null);
});

Deno.test("the fingerprint changes when a text changes, and not when nothing changed", async () => {
  const same = await sourceHash(textsOf({ ...ORIGINAL }));
  assertEquals(await sourceHash(ORIGINAL), same);
  assertNotEquals(await sourceHash({ ...ORIGINAL, duration: "6 to 13 weeks" }), same);
  assertNotEquals(await sourceHash({ ...ORIGINAL, topics: ["gis", "conservation"] }), same);
  assertEquals((await sourceHash(ORIGINAL)).length, 64);
});
