// A pretend guide for the demo page (demo.html). It keeps everything in memory and answers with
// a short fixed script, so the screens can be tried without logging in, without the database and
// without paying for Claude. It follows the same rules as the real chat function in broad lines
// (steps, quotes taken from what you typed), but it is not the guide: don't judge the
// conversation by it.
//
// Typing one of these as your message shows how the website handles a problem:
//   "busy"    the guide can't answer right now (try again works)
//   "limit"   the daily limit is reached
//   "offline" the connection drops halfway

import type { Backend } from "../backend";
import type { Analysis, ChatMessage, Conversation, GuideResult, Point, Progress, Route, Student } from "../guide";
import type { Language } from "../i18n";

const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const now = () => new Date().toISOString();

const SCRIPT: Record<Language, { welcome: string; second: string; offer: string; more: string; present: string; thanks: string; again: string }> = {
  nl: {
    welcome:
      "Welkom! Ik stel je een paar vragen en schrijf daarna in jouw woorden op wat ik heb begrepen. Dat kun je controleren en aanpassen.\n\nWelk moment in je studie of bijbaan gaf je het laatst energie?",
    second:
      "Dat is een duidelijk beeld: je noemt het zelf al concreet.\n\nNog even praktisch: hoeveel uur per week heb je naast je studie, en moet het betaald zijn?",
    present:
      "Dit is wat ik van je heb begrepen. Je vertelde over een moment dat je energie gaf, en je gaf aan hoeveel tijd je hebt. Een keuze voor een sector heb ik niet opgeschreven. Dat zou verder gaan dan wat je nu weet.\n\nHieronder staan de punten, elk naast jouw eigen woorden. Op het volgende scherm kun je alles aanpassen.",
    offer: "Ik heb nu genoeg voor een eerste analyse. Wil je die nu zien, of wil je eerst nog iets vertellen?",
    more: "Dat heb ik erbij gezet. Vertel gerust verder. Je analyse bekijk je op elk moment met de knop onder het gesprek.",
    thanks: "Dank je, dat is helder. Ik heb het aangepast zoals jij het zegt.",
    again: "Goed dat je het aanvult. Ik heb het erbij gezet.",
  },
  en: {
    welcome:
      "Welcome! I'll ask you a few questions and then write down, in your words, what I understood. You can check and change that.\n\nWhich moment in your studies or side job last gave you energy?",
    second:
      "That's a clear picture: you already put it concretely yourself.\n\nOne practical thing: how many hours a week do you have next to your studies, and does it have to be paid?",
    present:
      "This is what I understood. You told me about a moment that gave you energy, and how much time you have. I haven't written down a choice of sector. That would go further than what you know now.\n\nThe points are below, each next to your own words. On the next screen you can change anything.",
    offer: "I have enough for a first analysis now. Do you want to see it now, or would you like to tell more first?",
    more: "I've added that. Feel free to go on. You can look at your analysis at any moment with the button under the conversation.",
    thanks: "Thank you, that's clear. I've changed it to the way you put it.",
    again: "Good that you add that. I've put it in.",
  },
};

export function fakeBackend(): Backend {
  const student: Student = { id: "demo-student", email: "demo@example.org", language: "nl", consent_given_at: null };
  let conversation: Conversation | null = null;
  let messages: ChatMessage[] = [];
  let analysis: Analysis | null = null;
  let count = 0;
  const id = (kind: string) => `demo-${kind}-${++count}`;
  const lines = () => SCRIPT[conversation?.language ?? "nl"];
  const said = () => messages.filter((message) => message.role === "student");

  // Writes the guide's message word by word, like the real one.
  async function write(text: string, onProgress?: (progress: Progress) => void, startOver = false): Promise<void> {
    if (startOver) {
      for (const word of ["Even ", "noteren… "]) {
        onProgress?.({ type: "text", delta: word });
        await pause(250);
      }
      onProgress?.({ type: "reset" });
    }
    for (const word of text.split(/(?<= )/)) {
      onProgress?.({ type: "text", delta: word });
      await pause(25);
    }
    messages.push({ id: id("guide"), role: "guide", text });
  }

  // A point that quotes what the student really typed.
  function point(category: Point["category"], text: string, message: ChatMessage, field: string | null = null): Point {
    return {
      id: id("point"),
      category,
      text,
      quote: message.text.length > 120 ? `${message.text.slice(0, 120).trimEnd()}` : message.text,
      source: "message",
      message_id: message.id,
      field,
      corrected_text: null,
      corrected_at: null,
    };
  }

  function buildAnalysis(route: Route, language: Language): Analysis {
    const [first, second, ...rest] = said();
    const dutch = language === "nl";
    const points: Point[] = [];
    if (first) points.push(point("energy", dutch ? "Je krijgt energie van het moment dat je beschreef." : "You get energy from the moment you described.", first));
    if (second) points.push(point("time", dutch ? "Je gaf aan hoeveel tijd je hebt en of het betaald moet zijn." : "You said how much time you have and whether it has to be paid.", second));
    for (const extra of rest) points.push(point("doubt", dutch ? "Je vulde later nog iets aan." : "You added something later.", extra));
    return {
      id: id("analysis"),
      conversation_id: conversation!.id,
      version: (analysis?.version ?? 0) + 1,
      route,
      points: [...(analysis?.points.filter((existing) => existing.source === "cv") ?? []), ...points],
      practical_constraints: second ? { hours_per_week: 8, languages: ["Dutch", "English"], locations: ["Utrecht", "Online"], paid: "unpaid_ok" } : {},
      avoid: [],
      open_questions: [dutch ? "Direct effect zien, of werken aan beleid voor de lange termijn?" : "Seeing a direct effect, or working on long-term policy?"],
      written_by: "guide",
      confirmed_at: null,
      created_at: now(),
    };
  }

  async function ask(body: Record<string, unknown>, onProgress?: (progress: Progress) => void): Promise<GuideResult> {
    await pause(300);
    if (body.action === "start") {
      conversation = {
        id: id("conversation"),
        route: body.route as Route,
        language: body.language as Language,
        step: 2,
        presented_at: null,
        created_at: now(),
        ended_at: null,
      };
      messages = [];
      analysis = null;
      onProgress?.({ type: "conversation", conversation });
      await write(lines().welcome, onProgress);
      return { ok: true, text: lines().welcome, conversation, analysis };
    }

    if (!conversation) return { ok: false, code: "not_found" };

    if (body.action === "message" || body.action === "retry") {
      // Like the real guide, the pretend one follows the language the website is in.
      if ((body.language === "nl" || body.language === "en") && conversation && conversation.language !== body.language) {
        conversation = { ...conversation, language: body.language };
      }
      const text = body.action === "message" ? String(body.text) : "";
      if (text.toLowerCase() === "limit") return { ok: false, code: "daily_limit" };
      if (body.action === "message") messages.push({ id: id("student"), role: "student", text });
      if (text.toLowerCase() === "busy") return { ok: false, code: "busy", conversation };
      if (text.toLowerCase() === "offline") {
        onProgress?.({ type: "text", delta: "Ik " });
        await pause(400);
        return { ok: false, code: "connection" };
      }
      const answers = said().length;
      // Like the real guide, the pretend one writes down what you say from your first answer on,
      // offers the analysis when it has enough, and goes on when you want to tell more.
      const wantsToSee = /\b(ja|yes|laat|show|zien|see|graag|sure|ok|oke|oké)\b/i.test(text);
      if (!conversation.presented_at && (answers <= 2 || !wantsToSee)) {
        analysis = buildAnalysis(conversation.route, conversation.language);
        const reply = answers === 1 ? lines().second : answers === 2 ? lines().offer : lines().more;
        conversation = { ...conversation, step: 2 };
        await write(reply, onProgress, true);
        return { ok: true, text: reply, conversation, analysis };
      }
      analysis = buildAnalysis(conversation.route, conversation.language);
      const reply = conversation.presented_at ? lines().again : lines().present;
      conversation = { ...conversation, step: 3, presented_at: conversation.presented_at ?? now() };
      await write(reply, onProgress, true);
      return { ok: true, text: reply, conversation, analysis };
    }

    // "Show what you have": the analysis as it is now goes on screen.
    if (body.action === "show") {
      if (!analysis || analysis.points.length === 0) return { ok: false, code: "nothing_to_show" };
      const first = conversation.presented_at === null;
      conversation = { ...conversation, step: 3, presented_at: conversation.presented_at ?? now() };
      if (!first) return { ok: true, conversation, analysis };
      await write(lines().present, onProgress);
      return { ok: true, text: lines().present, conversation, analysis };
    }

    if (body.action === "open") {
      conversation = { ...conversation, step: body.screen === "check" ? 4 : 3 };
      return { ok: true, conversation };
    }

    if (body.action === "correct" && analysis) {
      const text = String(body.text);
      if (/@|[0-9]{8,}/.test(text.replace(/\s/g, ""))) return { ok: false, code: "contact_details" };
      analysis = {
        ...analysis,
        id: id("analysis"),
        version: analysis.version + 1,
        written_by: "student",
        confirmed_at: null,
        points: analysis.points.map((existing) => existing.id === body.point_id ? { ...existing, corrected_text: text, corrected_at: now() } : existing),
      };
      conversation = { ...conversation, step: 4 };
      return { ok: true, conversation, analysis };
    }

    if (body.action === "confirm" && analysis) {
      const corrected = analysis.points.some((existing) => existing.corrected_text !== null) && analysis.confirmed_at === null;
      analysis = { ...analysis, confirmed_at: analysis.confirmed_at ?? now() };
      conversation = { ...conversation, step: 5 };
      if (!corrected) return { ok: true, text: null, conversation, analysis };
      await write(lines().thanks);
      return { ok: true, text: lines().thanks, conversation, analysis };
    }

    if (body.action === "choose") {
      conversation = { ...conversation, step: body.choice === "unsure" ? 9 : 6 };
      return { ok: true, conversation };
    }

    return { ok: false, code: "invalid_request" };
  }

  return {
    load: async () => ({ student: { ...student }, conversation, messages: [...messages], analysis }),
    saveConsent: async (_userId, language) => {
      student.consent_given_at = now();
      student.language = language;
      return student.consent_given_at;
    },
    saveLanguage: async (_userId, language) => {
      student.language = language;
    },
    ask,
    sendTalkRequest: async () => {
      await pause(500);
      return { ok: true, delivered: false }; // like the test version: saved, not sent
    },
  };
}
