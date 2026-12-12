import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { claudeCaller, costInUsd, GUIDE_MODEL, ModelError, SMALL_MODEL } from "./claude.ts";

Deno.test("the guide runs on Claude Opus 5.5", () => {
  assertEquals(GUIDE_MODEL, "claude-opus-5-5");
});

Deno.test("cost is counted per kind of token", () => {
  // 1M of each: $4 in, $20 out, $0.20 reused, $5 stored for reuse.
  assertEquals(costInUsd({ input_tokens: 1_000_000, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0 }), 4);
  assertEquals(costInUsd({ input_tokens: 0, output_tokens: 1_000_000, cache_read_tokens: 0, cache_write_tokens: 0 }), 20);
  assertEquals(costInUsd({ input_tokens: 0, output_tokens: 0, cache_read_tokens: 1_000_000, cache_write_tokens: 0 }), 0.2);
  assertEquals(costInUsd({ input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 1_000_000 }), 5);
  // A typical turn: 300 new tokens in, 400 out, 6,000 reused.
  assertEquals(costInUsd({ input_tokens: 300, output_tokens: 400, cache_read_tokens: 6000, cache_write_tokens: 0 }), 0.0104);
});

Deno.test("the small model that plays the student in the test set has its own, much lower prices", () => {
  const usage = { input_tokens: 1_000_000, output_tokens: 1_000_000, cache_read_tokens: 0, cache_write_tokens: 0 };
  assertEquals(costInUsd(usage, SMALL_MODEL), 0.6);
  assertEquals(costInUsd(usage), 24);
});

Deno.test("without an API key the guide says it is not set up, instead of calling Claude", async () => {
  const callModel = claudeCaller(undefined);
  const error = await assertRejects(
    () => callModel({ system: [], messages: [], effort: "medium", maxTokens: 100 }),
    ModelError,
  );
  assertEquals(error.code, "not_configured");
});
