// Helpers for the tests of the test set itself. They replace Claude by fixed answers, so these
// tests cost nothing.

import type { CallModel, ModelRequest } from "../supabase/functions/_shared/claude.ts";
import type { Entry, Trace } from "./conversation.ts";
import type { Scenario } from "./scenarios.ts";

export const FREE = { input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0, cost_usd: 0 };

// A model that gives the listed answers one after another. An object is sent as JSON.
export function fixedAnswers(answers: unknown[]): { callModel: CallModel; requests: ModelRequest[] } {
  const requests: ModelRequest[] = [];
  const left = [...answers];
  return {
    requests,
    callModel: (request) => {
      requests.push({ ...request, messages: structuredClone(request.messages) });
      if (left.length === 0) return Promise.reject(new Error("No answer left."));
      const next = left.shift();
      if (next instanceof Error) return Promise.reject(next);
      const text = typeof next === "string" ? next : JSON.stringify(next);
      return Promise.resolve({ model: "fixed", blocks: [{ type: "text", text }], stopReason: "end_turn", usage: FREE });
    },
  };
}

export function scenario(changes: Partial<Scenario> = {}): Scenario {
  return {
    id: "test",
    title: "A test conversation",
    route: "land",
    language: "nl",
    persona: "Een student.",
    maxMessages: 5,
    expect: { analysis: "shown" },
    checks: [],
    ...changes,
  };
}

// A finished conversation, written out by hand.
export function trace(changes: Partial<Trace> = {}, entries: Entry[] = []): Trace {
  const spend = { calls: 0, tokens_in: 0, tokens_out: 0, cost_usd: 0 };
  return {
    scenario: scenario(),
    entries,
    analysis: null,
    shownAfter: null,
    corrections: [],
    studentMessages: entries.flatMap((entry) => entry.who === "student" ? [{ id: `m${entry.number}`, text: entry.text }] : []),
    spend: { guide: { ...spend }, student: { ...spend } },
    seconds: 1,
    problem: null,
    ...changes,
  };
}
