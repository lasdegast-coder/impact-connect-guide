import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import Anthropic from "npm:@anthropic-ai/sdk@1.18.0";
import { asModelError, claudeCaller, costInUsd, GUIDE_MODEL, ModelError, SMALL_MODEL } from "./claude.ts";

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

// An error as the Anthropic API sends it, built the way the SDK builds it.
function apiError(status: number, type: string, message: string, errorCode?: string) {
  const body = { type: "error", error: { type, message, ...(errorCode ? { details: { error_code: errorCode } } : {}) } };
  return Anthropic.APIError.generate(status, body, message, new Headers()) as InstanceType<typeof Anthropic.APIError>;
}

Deno.test("when the money for Claude is used up, the website hears that and not that it is busy", () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    const code = (error: InstanceType<typeof Anthropic.APIError>) => asModelError(error).code;
    // The monthly limit of the account comes back as a rate limit, with a code that says what it is.
    assertEquals(code(apiError(429, "rate_limit_error", "Monthly usage threshold reached.", "enforced_spend_limit_reached")), "out_of_budget");
    assertEquals(code(apiError(429, "rate_limit_error", "Spend limit reached.", "contract_spend_limit_reached")), "out_of_budget");
    // No credit left.
    assertEquals(code(apiError(400, "billing_error", "Your credit balance is too low.")), "out_of_budget");
    assertEquals(code(apiError(402, "billing_error", "Payment required.")), "out_of_budget");
    // The limit the team set in the console, as it came back without a code.
    assertEquals(code(apiError(400, "invalid_request_error", "You have reached your specified API usage limits.")), "out_of_budget");
    // An ordinary rate limit passes by itself, also when its description happens to say "usage".
    assertEquals(code(apiError(429, "rate_limit_error", "Your usage limits for this minute are reached.")), "busy");
    assertEquals(code(apiError(529, "overloaded_error", "Overloaded.")), "busy");
    assertEquals(code(apiError(400, "invalid_request_error", "messages: field required")), "failed");
  } finally {
    console.error = quiet;
  }
});
