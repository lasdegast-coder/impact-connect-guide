// One turn of the guide: send the conversation to Claude, carry out its tool calls, save
// everything, and pass the text on to the browser while it is being written.
//
// The conversation is replayed to Claude exactly as it was saved, in the order it was written,
// and nothing that was sent before is ever changed or removed. Rows are only added.

import {
  type Analysis,
  applyUpdate,
  emptyDraft,
  answersNeeded,
  missingElements,
  readUpdateInput,
  tooEarlyForAnalysis,
  untouchedSubjects,
} from "../_shared/analysis.ts";
import {
  type CallModel,
  type ModelBlock,
  ModelError,
  type ModelMessage,
  type ModelUsage,
} from "../_shared/claude.ts";
import type { Send } from "../_shared/sse.ts";
import type { Conversation, Language, Message, Store } from "../_shared/store.ts";
import { systemPrompt } from "./instructions.ts";
import { UPDATE_ANALYSIS_TOOL } from "./tools.ts";

// Claude may answer, call the tool, and answer again. This stops a turn that keeps calling tools.
const MAX_MODEL_CALLS_PER_TURN = 4;
// Room for Claude's reasoning plus a reply. A reply itself is a few hundred tokens.
const MAX_TOKENS = 16_000;

// Shown when Claude declines to answer. It names help, because we can't know why it declined.
const DECLINED_TEXT: Record<Language, string> = {
  nl: "Daar kan ik niet op reageren. Wil je verder met je richting, stuur me dan gerust een nieuw bericht. " +
    "Met de knop 'Plan adviesgesprek' bovenaan vraag je een gesprek aan met een adviseur van Impact Connect. En gaat het niet " +
    "goed met je: je huisarts, de studentenpsycholoog en 113 Zelfmoordpreventie (bel 113 of 0800-0113, of chat " +
    "via 113.nl) zijn er voor je.",
  en: "I can't respond to that. If you'd like to continue with your direction, just send me a new message. " +
    "With the 'Book an adviser' button at the top you can ask for a conversation with an adviser from Impact Connect. And if " +
    "you're not doing well: your GP, the student psychologist and 113 Zelfmoordpreventie (call 113 or " +
    "0800-0113, or chat at 113.nl) are there for you.",
};

// Shown in the rare case that Claude saved the analysis but wrote no message.
const NO_TEXT: Record<Language, string> = {
  nl: "Ik heb het genoteerd. Wil je er nog iets aan toevoegen?",
  en: "I've noted that. Is there anything you'd like to add?",
};

// Something the website tells the guide. It travels in the conversation like a message, wrapped
// in a tag the instructions explain. A note is never typed by the student, so it is never quoted.
export function websiteNote(text: string): ModelBlock[] {
  return [{ type: "text", text: `<website_note>\n${text}\n</website_note>` }];
}

export function toModelMessages(rows: Message[]): ModelMessage[] {
  return rows.map((row) => ({ role: row.role === "guide" ? "assistant" : "user", content: row.blocks }));
}

function textOf(blocks: ModelBlock[]): string {
  return blocks.filter((block) => block.type === "text").map((block) => String(block.text ?? "")).join("").trim();
}

// Reads the conversation so far. If an earlier turn broke off between a tool call and its
// answer, the missing answer is added first. Claude refuses a conversation with an open tool call.
export async function loadHistory(store: Store, conversation: Conversation): Promise<Message[]> {
  const rows = await store.listMessages(conversation.id);
  const last = rows.at(-1);
  if (!last || last.role !== "guide") return rows;
  const openCalls = last.blocks.filter((block) => block.type === "tool_use");
  if (openCalls.length === 0) return rows;
  const answer = await store.addMessage({
    conversation_id: conversation.id,
    role: "tool_result",
    text: null,
    step: conversation.step,
    blocks: openCalls.map((call) => ({
      type: "tool_result",
      tool_use_id: call.id,
      is_error: true,
      content: "The connection broke off before this was handled. Call the tool again if it is still needed.",
    })),
  });
  return [...rows, answer];
}

export type Turn = {
  store: Store;
  callModel: CallModel;
  now: () => Date;
  send: Send;
  conversation: Conversation;
  // True for the short reaction right after the student confirmed: the points stay as they are.
  pointsLocked?: boolean;
};

export type TurnOutcome = { text: string; conversation: Conversation; analysis: Analysis | null };

export async function runGuideTurn(turn: Turn): Promise<TurnOutcome> {
  const { store, callModel, send } = turn;
  let conversation = turn.conversation;
  const language = conversation.language;
  const rows = await loadHistory(store, conversation);
  let analysis = await store.latestAnalysis(conversation.id);
  let presented = false;
  let textBeforeTool = "";
  let finalText = "";

  const saveGuideMessage = (text: string | null, blocks: ModelBlock[], model?: string, usage?: ModelUsage) =>
    store.addMessage({ conversation_id: conversation.id, role: "guide", text, blocks, step: conversation.step, model, usage });

  for (let call = 1; call <= MAX_MODEL_CALLS_PER_TURN && finalText === ""; call++) {
    let streamed = false;
    const clearScreen = () => {
      if (streamed) send({ type: "reset" });
      streamed = false;
    };
    const reply = await callModel({
      system: systemPrompt(conversation.route),
      messages: toModelMessages(rows),
      tools: [UPDATE_ANALYSIS_TOOL],
      effort: "medium",
      maxTokens: MAX_TOKENS,
      onText: (delta) => {
        streamed = true;
        send({ type: "text", delta });
      },
      onRestart: clearScreen,
    });
    const text = textOf(reply.blocks);
    const toolCalls = reply.blocks.filter((block) => block.type === "tool_use");

    if (reply.stopReason === "refusal") {
      // Claude declined. What it wrote so far is not kept. The student gets a fixed, kind message.
      clearScreen();
      finalText = DECLINED_TEXT[language];
      console.warn("chat: Claude declined to answer");
      rows.push(await saveGuideMessage(finalText, [{ type: "text", text: finalText }], reply.model, reply.usage));
      break;
    }

    if (toolCalls.length === 0) {
      finalText = text || textBeforeTool || NO_TEXT[language];
      // A saved guide message always ends in text, also when Claude wrote none.
      const blocks = text ? reply.blocks : [...reply.blocks, { type: "text", text: finalText }];
      rows.push(await saveGuideMessage(finalText, blocks, reply.model, reply.usage));
      break;
    }

    // A tool call that was cut off can look complete while half of it is missing. Don't run it.
    if (reply.stopReason === "max_tokens") {
      console.error("chat: a tool call was cut off at the token limit");
      throw new ModelError("failed", "A tool call was cut off.");
    }

    // The message for the student comes after the tool result. Text before it is not shown.
    clearScreen();
    if (text) textBeforeTool = text;
    const answers: ModelBlock[] = [];
    const answersGiven = rows.filter((row) => row.role === "student").length;
    // How much the student wrote in all answers together. Long answers lower the floor.
    const answersLength = rows.filter((row) => row.role === "student").reduce((sum, row) => sum + (row.text ?? "").length, 0);
    for (const toolCall of toolCalls) {
      if (toolCall.name !== UPDATE_ANALYSIS_TOOL.name) {
        answers.push({ type: "tool_result", tool_use_id: toolCall.id, is_error: true, content: "This tool does not exist." });
        continue;
      }
      const outcome = await updateAnalysis(toolCall.input, {
        store,
        conversation,
        analysis,
        rows,
        answersGiven,
        answersLength,
        pointsLocked: turn.pointsLocked === true,
      });
      analysis = outcome.analysis;
      presented = presented || outcome.presented;
      answers.push({ type: "tool_result", tool_use_id: toolCall.id, is_error: outcome.isError, content: outcome.content });
    }
    rows.push(await saveGuideMessage(null, reply.blocks, reply.model, reply.usage));
    rows.push(
      await store.addMessage({
        conversation_id: conversation.id,
        role: "tool_result",
        text: null,
        blocks: answers,
        step: conversation.step,
      }),
    );
  }

  if (finalText === "") {
    // Claude used all its calls on the tool. Close the turn with a short fixed message.
    finalText = textBeforeTool || NO_TEXT[language];
    rows.push(await saveGuideMessage(finalText, [{ type: "text", text: finalText }]));
  }

  const changes: Parameters<Store["updateConversation"]>[1] = {
    guide_turns: rows.filter((row) => row.role === "student").length,
  };
  if (presented) {
    changes.step = 3;
    if (conversation.presented_at === null) changes.presented_at = turn.now().toISOString();
  }
  conversation = await store.updateConversation(conversation.id, changes);
  return { text: finalText, conversation, analysis };
}

type UpdateContext = {
  store: Store;
  conversation: Conversation;
  analysis: Analysis | null;
  rows: Message[];
  answersGiven: number;
  answersLength: number;
  pointsLocked: boolean;
};

type UpdateOutcome = { content: string; isError: boolean; analysis: Analysis | null; presented: boolean };

// Carries out one update_analysis call and writes the answer Claude gets back.
async function updateAnalysis(rawInput: unknown, context: UpdateContext): Promise<UpdateOutcome> {
  const { store, conversation } = context;
  let analysis = context.analysis;
  const failed = (content: string): UpdateOutcome => ({ content, isError: true, analysis, presented: false });

  const input = readUpdateInput(rawInput);
  if (typeof input === "string") {
    return failed(JSON.stringify({ INVALID_JSON: JSON.stringify(rawInput ?? null), problem: input }));
  }

  // Only what the student typed in the chat can be quoted: not notes, not the guide's own words.
  const studentMessages = context.rows
    .filter((row) => row.role === "student")
    .map((row) => ({ id: row.id, text: row.text ?? "" }));
  const nextVersion = (analysis?.version ?? 0) + 1;
  const { draft, report } = applyUpdate(analysis ?? emptyDraft(), input, studentMessages, {
    nextVersion,
    pointsLocked: context.pointsLocked,
  });

  if (report.changed) {
    try {
      analysis = await store.addAnalysis({
        ...draft,
        conversation_id: conversation.id,
        version: nextVersion,
        route: conversation.route,
        written_by: "guide",
        // After the confirmation only the filter values can still change. The confirmation stays.
        confirmed_at: context.pointsLocked ? analysis?.confirmed_at ?? null : null,
      });
    } catch (error) {
      // The database checks the rules a second time. If it refuses, nothing is saved.
      console.error(`chat: the analysis was refused: ${error instanceof Error ? error.message : String(error)}`);
      return failed("The analysis could not be saved. Continue the conversation and try again later.");
    }
  }

  let presented = false;
  let remark: string | undefined;
  // The guide can't show the analysis on its own after only a few answers. Checked here, in code.
  const tooEarly = tooEarlyForAnalysis(
    conversation.route,
    context.answersGiven,
    conversation.presented_at !== null,
    context.answersLength,
  );
  if (input.present) {
    if (context.pointsLocked) remark = "The student already confirmed the analysis. It is not shown again now.";
    else if ((analysis?.points.length ?? 0) === 0) remark = "Not shown: the analysis has no points yet.";
    else if (tooEarly && !input.student_wants_it_now) {
      remark = `Not shown: the student has given ${context.answersGiven} answers, and you can show the analysis on ` +
        `your own initiative from ${answersNeeded(context.answersLength)} answers on. Go on with the conversation, and ` +
        "don't tell the student that the analysis is coming. Only when the student asked for it themself or " +
        "wants to stop: call update_analysis again with present and student_wants_it_now both set to true.";
    } else presented = true;
  }

  return {
    isError: false,
    analysis,
    presented,
    content: JSON.stringify({
      saved: report.changed,
      added: report.added,
      replaced: report.replaced,
      removed: report.removed,
      dropped: report.dropped.map((item) => ({ what: item.what, why: item.explanation })),
      points_in_analysis: analysis?.points.length ?? 0,
      still_missing: missingElements(analysis ?? emptyDraft()),
      not_yet_talked_about: untouchedSubjects(analysis ?? emptyDraft(), conversation.route),
      answers_given: context.answersGiven,
      too_early_to_offer: tooEarly,
      presented,
      ...(remark ? { remark } : {}),
    }),
  };
}
