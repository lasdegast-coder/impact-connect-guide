// The one place that talks to Claude. Everything else in the server functions calls `CallModel`,
// so the model, the prices and the request settings can be changed here without touching the
// conversation logic, and tests can put a scripted model in its place.
//
// The API key lives in Supabase (Edge Functions → Secrets → ANTHROPIC_API_KEY), never in this
// repository.

import Anthropic from "npm:@anthropic-ai/sdk@1.18.0";

export const GUIDE_MODEL = "claude-opus-5-5";
// A small, cheap model. Only the conversation test set uses it, to play the student.
export const SMALL_MODEL = "claude-haiku-5-5";

// Dollars per million tokens. Change these together with the models.
const PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  [GUIDE_MODEL]: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  // The reuse prices of the small model are an estimate (the usual ratio to its input price).
  // Its share of the cost is a few cents per run of the test set.
  [SMALL_MODEL]: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

// A piece of a message as Claude sends and receives it (text, a tool call, a tool answer, or
// Claude's hidden reasoning). Guide messages are saved and sent back exactly as they arrived.
export type ModelBlock = { type: string; [key: string]: unknown };
export type ModelMessage = { role: "user" | "assistant"; content: ModelBlock[] };

export type ModelTool = {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
  strict: true;
  eager_input_streaming: true;
};

export type ModelRequest = {
  // The instructions. A part marked `cache` is the same for every conversation, so Claude can
  // reuse it at a tenth of the price.
  system: { text: string; cache?: boolean }[];
  messages: ModelMessage[];
  tools?: ModelTool[];
  effort: "low" | "medium" | "high";
  maxTokens: number;
  // When given, the answer is JSON in exactly this shape (used to read a CV).
  jsonSchema?: Record<string, unknown>;
  onText?: (delta: string) => void; // called with each piece of text as it is written
  onRestart?: () => void; // called when the answer starts over after a broken connection
};

export type ModelUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  cost_usd: number;
};

export type ModelReply = {
  model: string;
  blocks: ModelBlock[];
  stopReason: string | null;
  usage: ModelUsage;
};

export type CallModel = (request: ModelRequest) => Promise<ModelReply>;

// busy: Claude is overloaded or we hit a rate limit. Trying again in a moment helps.
// out_of_budget: the money for Claude is used up, because the monthly spending limit in the
// Anthropic account is reached or the credit is gone. Nothing works until someone raises the
// limit or tops up, so trying again won't help.
// failed: something is wrong on our side (a bad request, a wrong key). Trying again won't help.
// not_configured: ANTHROPIC_API_KEY is missing in Supabase.
export class ModelError extends Error {
  constructor(readonly code: "busy" | "out_of_budget" | "failed" | "not_configured", message: string) {
    super(message);
    this.name = "ModelError";
  }
}

export function costInUsd(usage: Omit<ModelUsage, "cost_usd">, model: string = GUIDE_MODEL): number {
  const prices = PRICES[model] ?? PRICES[GUIDE_MODEL];
  const dollars = (usage.input_tokens * prices.input +
    usage.output_tokens * prices.output +
    usage.cache_read_tokens * prices.cacheRead +
    usage.cache_write_tokens * prices.cacheWrite) / 1_000_000;
  return Math.round(dollars * 1_000_000) / 1_000_000;
}

const MAX_RESTARTS = 2;

export function claudeCaller(apiKey: string | undefined): CallModel {
  if (!apiKey) {
    return () => Promise.reject(new ModelError("not_configured", "ANTHROPIC_API_KEY is missing in Supabase."));
  }
  return callerFor(new Anthropic({ apiKey, timeout: 120_000 }), GUIDE_MODEL);
}

// For the conversation test set, which runs on the maintainer's own computer and not in Supabase.
// It uses the sign-in of that computer (`ant auth login`), or ANTHROPIC_API_KEY if that is set in
// the terminal. `model` is the guide's model, or the small one that plays the student.
export function localClaudeCaller(model: string): CallModel {
  return callerFor(new Anthropic({ timeout: 120_000 }), model);
}

function callerFor(client: Anthropic, model: string): CallModel {
  return async (request) => {
    for (let restarts = 0;; restarts++) {
      const stream = client.beta.messages.stream({
        model,
        max_tokens: request.maxTokens,
        // Claude's hidden reasoning from earlier turns is sent back with the conversation. If a
        // piece of it no longer matches (for example after the instructions changed), Claude
        // leaves that piece out instead of refusing the whole request.
        betas: ["thinking-binding-controls-2026-08-01"],
        thinking: { type: "adaptive", block_binding: { prefix_mismatch_behavior: "drop_block" } },
        output_config: {
          effort: request.effort,
          ...(request.jsonSchema ? { format: { type: "json_schema" as const, schema: request.jsonSchema } } : {}),
        },
        // Reuse everything Claude has already read in this conversation.
        cache_control: { type: "ephemeral" },
        system: request.system.map((part) => ({
          type: "text" as const,
          text: part.text,
          ...(part.cache ? { cache_control: { type: "ephemeral" as const } } : {}),
        })),
        messages: request.messages as unknown as Anthropic.Beta.BetaMessageParam[],
        ...(request.tools ? { tools: request.tools as unknown as Anthropic.Beta.BetaToolUnion[] } : {}),
      });
      if (request.onText) stream.on("text", request.onText);

      let message: Anthropic.Beta.BetaMessage;
      try {
        message = await stream.finalMessage();
      } catch (error) {
        if (error instanceof Anthropic.CredentialsError) {
          throw new ModelError("not_configured", "No sign-in or API key for Claude was found.");
        }
        if (error instanceof Anthropic.APIError) throw asModelError(error);
        // Not an answer from the API: the connection dropped, or a tool call arrived as text that
        // can't be read. Ask again, a limited number of times.
        if (restarts >= MAX_RESTARTS) {
          console.error("claude: gave up after a broken answer");
          throw new ModelError("busy", "The answer from Claude kept breaking off.");
        }
        request.onRestart?.();
        continue;
      }

      const dropped = message.input_transformations ?? [];
      if (dropped.length > 0) {
        // Only the kind of change goes to the log, never the conversation.
        console.warn(`claude: left out earlier reasoning: ${dropped.map((item) => item.reason).join(", ")}`);
      }
      const counts = {
        input_tokens: message.usage.input_tokens,
        output_tokens: message.usage.output_tokens,
        cache_read_tokens: message.usage.cache_read_input_tokens ?? 0,
        cache_write_tokens: message.usage.cache_creation_input_tokens ?? 0,
      };
      return {
        model: message.model,
        blocks: message.content as unknown as ModelBlock[],
        stopReason: message.stop_reason,
        usage: { ...counts, cost_usd: costInUsd(counts, model) },
      };
    }
  };
}

// The codes Anthropic gives when the money is used up. A spending limit comes back as a rate
// limit (429), so it has to be recognised before the rate limits that pass by themselves.
const BUDGET_CODES = new Set([
  "enforced_spend_limit_reached",
  "contract_spend_limit_reached",
  "linked_organization_spend_limit_reached",
  "linked_organization_billing_unavailable",
]);

// The spending limit the team set in the Anthropic console (SETUP.md) has come back without a
// code, as a bad request whose description speaks of usage limits. Only for that case the
// description is read: Anthropic says its wording can change, so the codes above come first.
const BUDGET_WORDS = /\b(usage|spend|spending) limits?\b|credit balance/i;

function isOutOfBudget(error: InstanceType<typeof Anthropic.APIError>): boolean {
  if (error.type === "billing_error" || error.status === 402) return true;
  if (error.errorCode !== null && BUDGET_CODES.has(error.errorCode)) return true;
  return (error.status === 400 || error.status === 403) && BUDGET_WORDS.test(String(error.message));
}

export function asModelError(error: InstanceType<typeof Anthropic.APIError>): ModelError {
  const status = error.status;
  // The log gets the status and Claude's description of the problem, which holds no student text.
  console.error(`claude: request failed (${status ?? "no connection"}): ${String(error.message).slice(0, 300)}`);
  if (isOutOfBudget(error)) {
    console.error("claude: the money for Claude is used up. Raise the spending limit or top up in the Anthropic console.");
    return new ModelError("out_of_budget", "The spending limit or the credit for Claude is used up.");
  }
  if (error instanceof Anthropic.RateLimitError || status === undefined || status >= 500) {
    return new ModelError("busy", "Claude is busy.");
  }
  return new ModelError("failed", "Claude refused the request.");
}
