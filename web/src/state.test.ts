import { describe, expect, it } from "vitest";
import type { Analysis, Conversation, Student } from "./guide";
import { cvShared, type GuideAction, type GuideState, initialState, lastGuideText, reduce, waitsForGuide } from "./state";

const student: Student = {
  id: "s1",
  email: "anna@example.org",
  language: "nl",
  consent_given_at: "2026-12-10T10:00:00Z",
  team_may_read: false,
  study_end_year: null,
};
const conversation: Conversation = { id: "c1", route: "island", language: "nl", step: 2, presented_at: null, created_at: "", ended_at: null };
const analysis = { id: "a1", version: 1, points: [] } as unknown as Analysis;

const walk = (actions: GuideAction[], from: GuideState = initialState) => actions.reduce(reduce, from);
const texts = (state: GuideState) => state.messages.map((message) => `${message.role}: ${message.text}`);

const ready = walk([{ type: "loaded", student, conversation, messages: [{ id: "m1", role: "guide", text: "Welkom!" }], analysis: null, resumed: true }]);

describe("opening the page", () => {
  it("shows what the database holds, and that the student came back", () => {
    expect(ready.status).toBe("ready");
    expect(ready.resumed).toBe(true);
    expect(texts(ready)).toEqual(["guide: Welkom!"]);
  });

  it("can say that the guide can't be reached", () => {
    expect(reduce(initialState, { type: "unavailable" }).status).toBe("unavailable");
  });

  it("records the consent", () => {
    const before = walk([{ type: "loaded", student: { ...student, consent_given_at: null }, conversation: null, messages: [], analysis: null, resumed: false }]);
    const after = reduce(before, { type: "consented", at: "2026-12-10T11:00:00Z", choices: { team_may_read: true, study_end_year: 2028 } });
    expect(after.student).toMatchObject({ consent_given_at: "2026-12-10T11:00:00Z", team_may_read: true, study_end_year: 2028 });
  });

  it("records a privacy choice changed later, and leaves the other one", () => {
    const before = walk([{ type: "loaded", student: { ...student, team_may_read: true, study_end_year: 2028 }, conversation: null, messages: [], analysis: null, resumed: false }]);
    const after = reduce(before, { type: "privacy", changes: { team_may_read: false } });
    expect(after.student).toMatchObject({ team_may_read: false, study_end_year: 2028 });
  });

  it("forgets everything when the student signs out", () => {
    expect(reduce(ready, { type: "signedOut" })).toEqual(initialState);
  });
});

describe("a turn of the conversation", () => {
  it("shows the student's message at once and the guide's answer while it is written", () => {
    let state = reduce(ready, { type: "asking", studentText: "Ik vergat de tijd.", writing: true });
    expect(texts(state)).toEqual(["guide: Welkom!", "student: Ik vergat de tijd."]);
    expect([state.busy, state.writing, state.resumed]).toEqual([true, "", true]);

    state = walk([
      { type: "progress", progress: { type: "text", delta: "Even " } },
      { type: "progress", progress: { type: "text", delta: "noteren." } },
    ], state);
    expect(state.writing).toBe("Even noteren.");

    // The guide used a tool: what it wrote before that is thrown away.
    state = walk([
      { type: "progress", progress: { type: "reset" } },
      { type: "progress", progress: { type: "text", delta: "Veldwerk dus." } },
    ], state);
    expect(state.writing).toBe("Veldwerk dus.");

    state = reduce(state, { type: "answered", result: { ok: true, text: "Veldwerk dus. Wat maakte het goed?", conversation, analysis } });
    expect(texts(state)).toEqual(["guide: Welkom!", "student: Ik vergat de tijd.", "guide: Veldwerk dus. Wat maakte het goed?"]);
    expect([state.busy, state.writing, state.error, state.resumed]).toEqual([false, null, null, false]);
    expect(state.analysis).toBe(analysis);
    expect(state.messages.some((message) => message.pending)).toBe(false);
  });

  it("moves to the step the server says", () => {
    const state = walk([
      { type: "asking", studentText: "Klaar.", writing: true },
      { type: "answered", result: { ok: true, text: "Dit heb ik begrepen.", conversation: { ...conversation, step: 3 }, analysis } },
    ], ready);
    expect(state.conversation?.step).toBe(3);
    expect(lastGuideText(state)).toBe("Dit heb ik begrepen.");
  });

  it("keeps the analysis when an answer doesn't mention it", () => {
    const withAnalysis = { ...ready, analysis };
    const state = walk([
      { type: "asking", writing: false },
      { type: "answered", result: { ok: true, conversation: { ...conversation, step: 4 } } },
    ], withAnalysis);
    expect(state.analysis).toBe(analysis);
    expect(state.conversation?.step).toBe(4);
    expect(texts(state)).toEqual(["guide: Welkom!"]);
  });
});

describe("when something goes wrong", () => {
  it("keeps the student's message after a failure that can be tried again (the server saved it)", () => {
    const state = walk([
      { type: "asking", studentText: "Ik vergat de tijd.", writing: true },
      { type: "progress", progress: { type: "text", delta: "Ik" } },
      { type: "answered", result: { ok: false, code: "busy" } },
    ], ready);
    expect(texts(state)).toEqual(["guide: Welkom!", "student: Ik vergat de tijd."]);
    expect([state.error, state.busy, state.writing, state.draft]).toEqual(["busy", false, null, ""]);
    expect(waitsForGuide(state.messages)).toBe(true);
  });

  it("gives the message back to the message box after a refusal (the server did not save it)", () => {
    const state = walk([
      { type: "asking", studentText: "Nog een vraag.", writing: true },
      { type: "answered", result: { ok: false, code: "daily_limit" } },
    ], ready);
    expect(texts(state)).toEqual(["guide: Welkom!"]);
    expect([state.error, state.draft]).toEqual(["daily_limit", "Nog een vraag."]);
    expect(reduce(state, { type: "draft", text: "" }).draft).toBe("");
  });

  it("keeps the message in the conversation when the budget for the AI is used up (the server saved it)", () => {
    const state = walk([
      { type: "asking", studentText: "Nog een vraag.", writing: true },
      { type: "answered", result: { ok: false, code: "out_of_budget" } },
    ], ready);
    expect(texts(state)).toEqual(["guide: Welkom!", "student: Nog een vraag."]);
    expect([state.error, state.draft]).toEqual(["out_of_budget", ""]);
  });

  it("clears the error when the student tries something else", () => {
    const failed = walk([{ type: "asking", writing: false }, { type: "answered", result: { ok: false, code: "failed" } }], ready);
    expect(reduce(failed, { type: "errorCleared" }).error).toBe(null);
    expect(reduce(failed, { type: "asking", writing: false }).error).toBe(null);
  });
});

describe("starting a conversation", () => {
  it("replaces the earlier conversation as soon as the new one is opened", () => {
    const old = { ...ready, analysis, reaction: "Dank je." };
    const fresh = { ...conversation, id: "c2" };
    let state = walk([{ type: "asking", writing: true }, { type: "progress", progress: { type: "conversation", conversation: fresh } }], old);
    expect([state.conversation?.id, state.messages, state.analysis, state.reaction]).toEqual(["c2", [], null, null]);

    state = reduce(state, { type: "answered", result: { ok: true, text: "Welkom!", conversation: fresh, analysis: null } });
    expect(texts(state)).toEqual(["guide: Welkom!"]);
  });

  it("keeps the earlier conversation when the new one is refused", () => {
    const state = walk([{ type: "asking", writing: true }, { type: "answered", result: { ok: false, code: "daily_limit" } }], ready);
    expect(state.conversation?.id).toBe("c1");
    expect(texts(state)).toEqual(["guide: Welkom!"]);
  });
});

describe("after confirming", () => {
  it("remembers the guide's reaction until the student writes again", () => {
    const state = reduce(ready, { type: "reaction", text: "Dank je, helder." });
    expect(state.reaction).toBe("Dank je, helder.");
    expect(reduce(state, { type: "asking", writing: false }).reaction).toBe("Dank je, helder.");
    expect(reduce(state, { type: "asking", studentText: "Nog iets.", writing: true }).reaction).toBe(null);
  });
});

describe("waitsForGuide", () => {
  it("is true when nothing was said yet, or the student spoke last", () => {
    expect(waitsForGuide([])).toBe(true);
    expect(waitsForGuide([{ id: "1", role: "student", text: "hoi" }])).toBe(true);
    expect(waitsForGuide([{ id: "1", role: "student", text: "hoi" }, { id: "2", role: "guide", text: "Hoi!" }])).toBe(false);
  });
});

describe("sharing a CV", () => {
  it("shows the list noted from the CV as soon as it arrives, before the guide's answer", () => {
    const state = walk([
      { type: "asking", writing: true },
      { type: "progress", progress: { type: "cv", topics: ["Stage bij een waterschap", "Penningmeester"] } },
      { type: "progress", progress: { type: "text", delta: "Wat vond je " } },
      { type: "answered", result: { ok: true, text: "Wat vond je het leukst aan je stage?" } },
    ], ready);
    expect(texts(state)).toEqual(["guide: Welkom!", "cv: Stage bij een waterschap\nPenningmeester", "guide: Wat vond je het leukst aan je stage?"]);
    expect(cvShared(state.messages)).toBe(true);
    expect(cvShared(ready.messages)).toBe(false);
  });

  it("a CV that couldn't be read puts nothing in the conversation and nothing in the message box", () => {
    const state = walk([{ type: "asking", writing: true }, { type: "answered", result: { ok: false, code: "cv_not_read" } }], ready);
    expect(texts(state)).toEqual(["guide: Welkom!"]);
    expect(state.draft).toBe("");
    expect(state.error).toBe("cv_not_read");
  });

  it("when the guide's answer to the CV didn't come, the conversation waits for it", () => {
    expect(waitsForGuide([{ id: "1", role: "guide", text: "Welkom!" }, { id: "2", role: "cv", text: "Stage" }])).toBe(true);
  });
});
