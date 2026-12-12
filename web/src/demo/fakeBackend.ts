// A pretend guide for the demo page (demo.html). It keeps everything in memory and answers with
// a short fixed script, so the screens can be tried without logging in, without the database and
// without paying for Claude. It follows the same rules as the real chat function in broad lines
// (steps, quotes taken from what you typed), but it is not the guide: don't judge the
// conversation by it. It says so itself, in its first message and when it offers the analysis
// after two answers, so nobody takes the short script for the real conversation.
//
// Typing one of these as your message shows how the website handles a problem:
//   "busy"    the guide can't answer right now (try again works)
//   "limit"   the daily limit is reached
//   "offline" the connection drops halfway

import type { Backend } from "../backend";
import { type Batch, type CardProgramme, type CardsResult, withReaction } from "../cards";
import type { Analysis, ChatMessage, Conversation, GuideResult, Point, Progress, Route, Student } from "../guide";
import type { Language } from "../i18n";

const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const now = () => new Date().toISOString();

const SCRIPT: Record<Language, { welcome: string; second: string; offer: string; more: string; present: string; thanks: string; again: string }> = {
  nl: {
    welcome:
      "Welkom op de demopagina. Ik ben een nepgids met een paar vaste zinnen: ik lees niet echt wat je typt. Zo kun je de schermen bekijken zonder dat het iets kost. De echte gids vraagt veel langer door, tot hij een goed beeld van je heeft.\n\nWelk moment in je studie of bijbaan gaf je het laatst energie?",
    second:
      "Dat is een duidelijk beeld: je noemt het zelf al concreet.\n\nNog even praktisch: hoeveel uur per week heb je naast je studie, en moet het betaald zijn?",
    present:
      "Dit is de analyse van de demo: alleen wat je in je eerste antwoorden typte. De echte gids bouwt een veel voller beeld op. Je vertelde over een moment dat je energie gaf, en je gaf aan hoeveel tijd je hebt. Een keuze voor een sector heb ik niet opgeschreven. Dat zou verder gaan dan wat je nu weet.\n\nHieronder staan de punten, elk naast jouw eigen woorden. Op het volgende scherm kun je alles aanpassen.",
    offer: "In deze demo stop ik hier al. De echte gids gaat nu pas de diepte in, en biedt de analyse aan als hij een goed beeld van je heeft.\n\nWil je de analyse van de demo nu zien, of wil je eerst nog iets vertellen?",
    more: "Dat heb ik erbij gezet. Vertel gerust verder, of zeg het als je de analyse wilt zien.",
    thanks: "Dank je, dat is helder. Ik heb het aangepast zoals jij het zegt.",
    again: "Goed dat je het aanvult. Ik heb het erbij gezet.",
  },
  en: {
    welcome:
      "Welcome to the demo page. I'm a pretend guide with a few fixed lines: I don't really read what you type. This way you can look at the screens without it costing anything. The real guide keeps asking much longer, until it has a good picture of you.\n\nWhich moment in your studies or side job last gave you energy?",
    second:
      "That's a clear picture: you already put it concretely yourself.\n\nOne practical thing: how many hours a week do you have next to your studies, and does it have to be paid?",
    present:
      "This is the demo's analysis: only what you typed in your first answers. The real guide builds a much fuller picture. You told me about a moment that gave you energy, and how much time you have. I haven't written down a choice of sector. That would go further than what you know now.\n\nThe points are below, each next to your own words. On the next screen you can change anything.",
    offer: "In this demo I stop here already. The real guide only now starts to go deeper, and offers the analysis once it has a good picture of you.\n\nDo you want to see the demo's analysis now, or would you like to tell more first?",
    more: "I've added that. Feel free to go on, or tell me when you want to see the analysis.",
    thanks: "Thank you, that's clear. I've changed it to the way you put it.",
    again: "Good that you add that. I've put it in.",
  },
};

// Five pretend programmes for the cards. They are made up: none of them is in the programmes
// database. `why` holds one reason per language for the first two points of the analysis.
const PRETEND_PROGRAMMES: { programme: CardProgramme; why: Record<Language, string[]> }[] = [
  {
    programme: {
      id: "DEMO-01", name: "Bermen en bijen", type: "Volunteering", host: "Voorbeeld Stichting",
      one_liner: "Elke week met een vaste groep bermen in en om de stad beheren, zodat er meer bloemen en insecten komen.",
      description: null, url: "https://example.org", main_field: "Nature & Biodiversity", location: "Utrecht",
      location_details: "Verschillende plekken in de stad", hours_per_week: "2-4", duration: null, costs: "Free",
      costs_details: null, languages: ["Dutch"], deadline_status: "Rolling", next_deadline: null,
    },
    why: {
      nl: ["Wat je over dat moment vertelde past bij werk dat je samen en buiten doet.", "Het vraagt een paar uur per week. Dat past bij de tijd die je noemde."],
      en: ["What you told about that moment fits work you do together and outside.", "It asks a few hours a week. That fits the time you named."],
    },
  },
  {
    programme: {
      id: "DEMO-02", name: "Klimaat Challenge 2027", type: "Competition / challenge", host: "Voorbeeld Fonds",
      one_liner: null,
      description:
        "In tien weken werk je met een team van studenten aan een vraag van een gemeente over klimaatadaptatie. Je krijgt begeleiding van mensen uit de praktijk, presenteert je voorstel aan een jury en het beste team voert zijn plan uit met een startbudget. Je leert onderzoeken, samenwerken met een opdrachtgever en je idee helder uitleggen aan mensen die er elke dag mee werken.",
      url: "https://example.org", main_field: "Climate & Energy", location: "Online", location_details: "Slotdag in Utrecht",
      hours_per_week: "8", duration: "10 weken", costs: "Free (prize money)", costs_details: null,
      languages: ["English", "Dutch"], deadline_status: "Open", next_deadline: "2027-02-01",
    },
    why: {
      nl: ["Je werkt aan een echte vraag met een team. Dat sluit aan bij het moment dat je beschreef.", "Acht uur per week is wat je zei dat je hebt."],
      en: ["You work on a real question with a team. That connects to the moment you described.", "Eight hours a week is what you said you have."],
    },
  },
  {
    programme: {
      id: "DEMO-03", name: "Zomerschool landschap en water", type: "Summer school", host: "Voorbeeld Universiteit",
      one_liner: "Twee weken veldwerk en colleges over hoe een landschap met droogte en natte winters omgaat.",
      description: null, url: "https://example.org", main_field: "Water & Oceans", location: "Netherlands", location_details: "Wageningen",
      hours_per_week: "full-time (2 weeks)", duration: "2 weken in juli", costs: "Costs money", costs_details: "€ 350",
      languages: ["English"], deadline_status: "Closed", next_deadline: null,
    },
    why: {
      nl: ["Veel buiten zijn en samen iets uitzoeken past bij wat je vertelde."],
      en: ["Being outside a lot and working something out together fits what you told."],
    },
  },
  {
    programme: {
      id: "DEMO-04", name: "Jongerenraad duurzame stad", type: "Youth organisation", host: null,
      one_liner: "Jongeren die de gemeente gevraagd en ongevraagd adviseren over een duurzame stad.",
      description: null, url: null, main_field: "Cities & Built Environment", location: "Utrecht", location_details: null,
      hours_per_week: "flexible", duration: "1 jaar", costs: "Free", costs_details: null,
      languages: ["Dutch"], deadline_status: "Not announced", next_deadline: null,
    },
    why: {
      nl: ["Je denkt hier mee over je eigen stad, met mensen van je eigen leeftijd."],
      en: ["Here you think along about your own city, with people your own age."],
    },
  },
  {
    programme: {
      id: "DEMO-05", name: "Repair Café op de campus", type: "Network / community", host: "Voorbeeld Studentenvereniging",
      one_liner: "Om de week repareer je met andere studenten kapotte spullen van bezoekers, van fietslampen tot broodroosters.",
      description: null, url: "https://example.org", main_field: "Circular Economy & Materials", location: "Utrecht",
      location_details: "Utrecht Science Park", hours_per_week: "2", duration: null, costs: "Free", costs_details: null,
      languages: ["Dutch", "English"], deadline_status: "Rolling", next_deadline: null,
    },
    why: {
      nl: ["Je bent hier samen met anderen bezig en ziet meteen wat het oplevert.", "Twee uur per week past ruim binnen de tijd die je noemde."],
      en: ["Here you work together with others and see the result straight away.", "Two hours a week fits well within the time you named."],
    },
  },
];

export function fakeBackend(): Backend {
  const student: Student = { id: "demo-student", email: "demo@example.org", language: "nl", consent_given_at: null };
  let conversation: Conversation | null = null;
  let messages: ChatMessage[] = [];
  let analysis: Analysis | null = null;
  let batch: Batch | null = null;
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
      practical_constraints: second ? { hours_per_week: 8, languages: ["Dutch", "English"], locations: ["Netherlands"], paid: "unpaid_ok" } : {},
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
      batch = null;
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
      const wantsToSee = /\b(ja|yes|laat|show|zien|see|sure|ok|oke|oké)\b/i.test(text);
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
    recommend,
    // A like or dislike is kept in memory, so the cards come back with the answers on them.
    react: async (_conversationId, cardId, reaction) => {
      await pause(150);
      if (!batch || !batch.cards.some((card) => card.id === cardId)) return { ok: false, code: "not_found" };
      batch = withReaction(batch, cardId, reaction);
      return { ok: true };
    },
  };

  // Pretend cards. Like the real ones they rest on the analysis: every reason points at a point,
  // and shows the words the visitor typed. The numbers are made up.
  async function recommend(): Promise<CardsResult> {
    if (!conversation || !analysis || analysis.points.length === 0) return { ok: false, code: "not_presented" };
    if (analysis.confirmed_at === null) return { ok: false, code: "not_confirmed" };
    if (batch) return { ok: true, batch };
    // About as long as the real search, which took 25 to 35 seconds on the test project on
    // 12 December 2026. So the waiting screen with the bridge can be judged here.
    await pause(28_000);
    const practical = analysis.practical_constraints;
    const filtered = Object.keys(practical).length > 0;
    const points = analysis.points;
    const language = conversation.language;
    batch = {
      id: id("batch"),
      batch_number: 1,
      created_at: now(),
      filters: {
        languages: practical.languages ?? [],
        locations: practical.locations ?? [],
        hours_per_week: practical.hours_per_week ?? null,
        paid_only: practical.paid === "paid_only",
        exclusions: [],
        removed: { language: 0, location: filtered ? 22 : 0, hours: filtered ? 5 : 0, paid: 0, avoid: 0 },
      },
      total: 154,
      candidates: filtered ? 127 : 154,
      cards: PRETEND_PROGRAMMES.map(({ programme, why }, index) => ({
        id: id("card"),
        position: index + 1,
        reaction: null,
        closed: programme.deadline_status === "Closed",
        programme,
        why: why[language].slice(0, points.length).map((text, number) => ({ text, point_id: points[number].id, quote: points[number].quote })),
      })),
    };
    return { ok: true, batch };
  }
}
