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
//   "budget"  the money for the AI is used up
//   "offline" the connection drops halfway

import { type Alumnus, programmeFields, withRequest } from "../alumni";
import type { Backend } from "../backend";
import { allCards, type Batch, type Card, type CardProgramme, type CardsResult, withReaction, withReason } from "../cards";
import type { Analysis, ChatMessage, Conversation, GuideResult, Point, Practical, Preferences, Progress, Route, Student } from "../guide";
import type { Language } from "../i18n";
import { type EarlierRow, moveTo, readEarlier, readTracked, takeOff, type Tracked } from "../tracker";

const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const now = () => new Date().toISOString();

const SCRIPT: Record<Language, { welcome: string; second: string; offer: string; more: string; present: string; thanks: string; again: string; cv: string }> = {
  nl: {
    welcome:
      "Welkom op de demopagina. Ik ben een nepversie met een paar vaste zinnen: ik lees niet echt wat je typt. Zo kun je de schermen bekijken zonder dat het iets kost. De echte AI van Impact Connect vraagt veel langer door, tot er een goed beeld van je is.\n\nWelk moment in je studie of bijbaan gaf je het laatst energie?",
    second:
      "Dat is een duidelijk beeld: je noemt het zelf al concreet.\n\nNog een paar praktische dingen, kort:\n- Hoeveel uur per week heb je naast je studie, en wanneer (tijdens het jaar, in de zomer, na je studie)?\n- Moet het betaald zijn, of is onbetaald ook goed?\n- In welke taal kun je werken: Nederlands, Engels of allebei?\n- Is overal in Nederland goed, of zit je vast aan één plek? En is het buitenland een optie?",
    present:
      "Dit is de samenvatting van de demo: alleen wat je in je eerste antwoorden typte. Het echte gesprek bouwt een veel voller beeld op. Je vertelde over een moment dat je energie gaf, en je gaf aan hoeveel tijd je hebt. Een keuze voor een sector heb ik niet opgeschreven. Dat zou verder gaan dan wat je nu weet.\n\nHieronder staan de punten, elk naast jouw eigen woorden. Op het volgende scherm kun je alles aanpassen.",
    offer: "In deze demo stop ik hier al. In het echte gesprek gaat het nu pas de diepte in, en komt de samenvatting pas als er een goed beeld van je is.\n\nWil je de samenvatting van de demo nu zien, of wil je eerst nog iets vertellen?",
    more: "Dat heb ik erbij gezet. Vertel gerust verder, of zeg het als je de samenvatting wilt zien.",
    thanks: "Dank je, dat is helder. Ik heb het aangepast zoals jij het zegt.",
    again: "Goed dat je het aanvult. Ik heb het erbij gezet.",
    cv: "Dank je voor je cv. In de demo lees ik het niet echt, dus hierboven staan voorbeelden. De echte AI haalt er een paar dingen uit en vraagt daar meteen naar.\n\nWat vond je het leukst aan je stage?",
  },
  en: {
    welcome:
      "Welcome to the demo page. I'm a pretend version with a few fixed lines: I don't really read what you type. This way you can look at the screens without it costing anything. The real AI of Impact Connect keeps asking much longer, until it has a good picture of you.\n\nWhich moment in your studies or side job last gave you energy?",
    second:
      "That's a clear picture: you already put it concretely yourself.\n\nA few quick practical things:\n- How many hours a week do you have next to your studies, and when (during the year, in summer, after graduating)?\n- Does it have to be paid, or is unpaid fine?\n- Which languages can you work in: Dutch, English or both?\n- Is anywhere in the Netherlands fine, or are you tied to one place? And is abroad an option?",
    present:
      "This is the demo's summary: only what you typed in your first answers. The real conversation builds a much fuller picture. You told me about a moment that gave you energy, and how much time you have. I haven't written down a choice of sector. That would go further than what you know now.\n\nThe points are below, each next to your own words. On the next screen you can change anything.",
    offer: "In this demo I stop here already. The real conversation only now starts to go deeper, and the summary comes once there is a good picture of you.\n\nDo you want to see the demo's summary now, or would you like to tell more first?",
    more: "I've added that. Feel free to go on, or tell me when you want to see the summary.",
    thanks: "Thank you, that's clear. I've changed it to the way you put it.",
    again: "Good that you add that. I've put it in.",
    cv: "Thank you for your CV. In the demo I don't really read it, so the list above holds examples. The real AI notes a few things from it and asks about them straight away.\n\nWhat did you enjoy most about your internship?",
  },
};

// What the pretend guide "noted" from a CV. The demo never reads the CV it is given.
const PRETEND_CV_TOPICS: Record<Language, string[]> = {
  nl: ["Voorbeeld: stage bij een waterschap, grondwaterstanden gemeten", "Voorbeeld: penningmeester van de studievereniging", "Voorbeeld: bijbaan in een café"],
  en: ["Example: internship at a water board, measured groundwater levels", "Example: treasurer of the study association", "Example: side job in a café"],
};

// Ten pretend programmes for the cards: five for the first cards and five for "show more". They
// are made up: none of them is in the programmes database. `why` holds one reason per language
// for the first two points of the analysis.
const PRETEND_PROGRAMMES: { programme: CardProgramme; why: Record<Language, string[]> }[] = [
  {
    programme: {
      id: "DEMO-01", name: "Bermen en bijen", type: "Volunteering", host: "Voorbeeld Stichting",
      one_liner: "Elke week met een vaste groep bermen in en om de stad beheren, zodat er meer bloemen en insecten komen.",
      description: null, url: "https://example.org", main_field: "Nature & Biodiversity", location: "Utrecht",
      location_details: "Verschillende plekken in de stad", hours_per_week: "2-4", duration: null, costs: "Free",
      costs_details: null, languages: ["Dutch"], deadline_status: "Rolling", next_deadline: null,
      topics: ["bermbeheer", "bijen", "biodiversiteit in de stad"], ways_of_contributing: ["Hands-on & Fieldwork"],
      skills: ["samenwerken", "kennis van planten"], experience_level: 1,
      good_fit_for: "Studenten die graag buiten met hun handen bezig zijn, samen met een vaste groep.",
      deadline_details: "Je kunt altijd instromen. Stuur een bericht via de website.",
      // A made-up count. A real card only shows one from five students on.
      saved_by: 12,
      // What the sync would make of it: the free text in English, for a student who reads English.
      translation: {
        language: "en",
        texts: {
          one_liner: "Every week, look after verges in and around the city with a regular group, so more flowers and insects come back.",
          location_details: "Several places in the city",
          good_fit_for: "Students who like working outside with their hands, together with a regular group.",
          deadline_details: "You can join at any time. Send a message through the website.",
          topics: ["verge management", "bees", "urban biodiversity"],
          skills: ["working together", "knowledge of plants"],
        },
      },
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
      url: "https://example.org", main_field: "Climate & Energy", other_fields: ["Policy & Governance", "Education, Activism & Engagement"],
      location: "Online", location_details: "Slotdag in Utrecht",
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
      // Written in English, like most of the sheet, with the translation the sync would make.
      one_liner: "Two weeks of fieldwork and lectures on how a landscape copes with droughts and wet winters.",
      description: null, url: "https://example.org", main_field: "Water & Oceans", location: "Netherlands", location_details: "Wageningen",
      hours_per_week: "full-time (2 weeks)", duration: "2 weeks in July", costs: "Costs money", costs_details: "€ 350",
      languages: ["English"], deadline_status: "Closed", next_deadline: null, who_can_join: "Master students only",
      translation: {
        language: "nl",
        texts: {
          one_liner: "Twee weken veldwerk en colleges over hoe een landschap met droogte en natte winters omgaat.",
          duration: "2 weken in juli",
        },
      },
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
  {
    programme: {
      id: "DEMO-06", name: "Voedselbos in de wijk", type: "Volunteering", host: "Voorbeeld Buurtcollectief",
      one_liner: "Om de week op zaterdag werk je met buurtbewoners in een jong voedselbos: planten, snoeien en oogsten.",
      description: null, url: "https://example.org", main_field: "Food & Agriculture", location: "Utrecht",
      location_details: "Aan de rand van de stad", hours_per_week: "4", duration: null, costs: "Free",
      costs_details: null, languages: ["Dutch"], deadline_status: "Rolling", next_deadline: null,
    },
    why: {
      nl: ["Je bent hier buiten en met anderen aan het werk. Dat past bij het moment dat je beschreef.", "Vier uur om de week blijft binnen de tijd die je noemde."],
      en: ["Here you work outside and with others. That fits the moment you described.", "Four hours every other week stays within the time you named."],
    },
  },
  {
    programme: {
      id: "DEMO-07", name: "Cursus circulair ontwerpen", type: "Course / training", host: "Voorbeeld Academie",
      one_liner: "In zes weken leer je hoe je een product zo ontwerpt dat het gerepareerd en hergebruikt kan worden.",
      description: null, url: "https://example.org", main_field: "Circular Economy & Materials", location: "Online",
      location_details: null, hours_per_week: "3", duration: "6 weken", costs: "Costs money", costs_details: "€ 45",
      languages: ["English"], deadline_status: "Open", next_deadline: "2027-01-15",
    },
    why: {
      nl: ["Je maakt hier zelf iets, en dat sluit aan bij wat je vertelde."],
      en: ["You make something yourself here, and that connects to what you told."],
    },
  },
  {
    programme: {
      id: "DEMO-08", name: "Studentenadviesbureau Groen", type: "Student consultancy", host: "Voorbeeld Studentenstichting",
      one_liner: null,
      description:
        "Met een team van vier studenten werk je een semester lang aan een vraag van een klein bedrijf dat duurzamer wil werken. Je doet onderzoek, praat met de mensen in het bedrijf en levert aan het eind een advies op dat ze echt kunnen uitvoeren. Een oud-student begeleidt je team.",
      url: "https://example.org", main_field: "Sustainable Business & Finance", location: "Utrecht", location_details: null,
      hours_per_week: "6-8", duration: "1 semester", costs: "Free", costs_details: null,
      languages: ["Dutch", "English"], deadline_status: "Open", next_deadline: "2027-02-12", who_can_join: "Students only",
      saved_by: 7,
    },
    why: {
      nl: ["Je werkt in een klein team aan een echte vraag. Dat past bij wat je vertelde.", "Zes tot acht uur per week is wat je zei dat je hebt."],
      en: ["You work in a small team on a real question. That fits what you told.", "Six to eight hours a week is what you said you have."],
    },
  },
  {
    programme: {
      id: "DEMO-09", name: "Fellowship jonge klimaatmakers", type: "Fellowship / programme", host: "Voorbeeld Fonds",
      one_liner: "Vijf maanden lang werk je aan een eigen klimaatproject, met trainingen en een mentor uit de praktijk.",
      description: null, url: "https://example.org", main_field: "Climate & Energy", location: "Netherlands and online",
      location_details: "Trainingsdagen in Utrecht en Zwolle", hours_per_week: "4-6", duration: "5 maanden", costs: "Free",
      costs_details: null, languages: ["Dutch", "English"], deadline_status: "Not announced", next_deadline: null,
    },
    why: {
      nl: ["Je bouwt hier aan iets van jezelf, met mensen om je heen die meedenken."],
      en: ["Here you build something of your own, with people around you who think along."],
    },
  },
  {
    programme: {
      id: "DEMO-10", name: "Eetclub zonder afval", type: "Network / community", host: null,
      one_liner: "Elke maand kook je met andere studenten van eten dat over is, en praat je over wat er beter kan.",
      description: null, url: null, main_field: "Food & Agriculture", location: "Utrecht", location_details: "Wisselende keukens in de stad",
      hours_per_week: "2", duration: null, costs: "Free", costs_details: null,
      languages: ["Dutch", "English"], deadline_status: "Rolling", next_deadline: null,
    },
    why: {
      nl: ["Je doet hier iets samen met anderen. Dat kwam terug in wat je vertelde.", "Een avond per maand past ruim binnen de tijd die je noemde."],
      en: ["You do something together with others here. That came back in what you told.", "One evening a month fits well within the time you named."],
    },
  },
];

// Pretend alumni for the demo page. They are invented: none of them is a real person, and the
// LinkedIn links lead nowhere.
const pretendAlumnus = (number: number, name: string, work: string, study: string, interests: string, fields: string[]): Alumnus => ({
  id: `demo-alumnus-${number}`,
  name,
  current_occupation: work,
  previous_occupation: number % 2 ? "Trainee bij een voorbeeldgemeente" : null,
  bachelor: "BSc Global Sustainability Science",
  master: study,
  interests,
  linkedin_url: "https://www.linkedin.com/in/voorbeeld",
  fields,
  requested: null,
});

const PRETEND_ALUMNI: Alumnus[] = [
  pretendAlumnus(1, "Noor Voorbeeld", "Ecoloog bij een voorbeeldbureau", "MSc Sustainable Development", "Biodiversity, nature restoration", ["Nature & Biodiversity"]),
  pretendAlumnus(2, "Daan Proef", "Adviseur energietransitie bij een voorbeeldgemeente", "MSc Energy Science", "Energy transition, grid congestion, policy", ["Climate & Energy", "Policy & Governance"]),
  pretendAlumnus(3, "Iris Test", "Projectleider circulair bouwen", "MSc Innovation Sciences", "Circular economy, LCA, urban planning", ["Circular Economy & Materials", "Cities & Built Environment"]),
  pretendAlumnus(4, "Sam Verzonnen", "Onderzoeker waterbeheer", "MSc Water Science and Management", "Water management, climate adaptation", ["Water & Oceans", "Climate & Energy"]),
  pretendAlumnus(5, "Lotte Bedacht", "Beleidsmedewerker voedsel bij een voorbeeldprovincie", "MSc Sustainable Development", "Agriculture, sustainable food environments", ["Food & Agriculture"]),
  pretendAlumnus(6, "Milan Nep", "Consultant duurzame financiering", "MSc Sustainable Business and Innovation", "Sustainable finance, ESG", ["Sustainable Business & Finance"]),
  pretendAlumnus(7, "Yara Fictief", "Programmamaker klimaat bij een voorbeeldstichting", "MSc Sustainable Development", "Climate change, climate communication", ["Climate & Energy", "Education, Activism & Engagement"]),
  pretendAlumnus(8, "Jesse Voorbeeld", "Analist energiemarkten", "MSc Energy Science", "Energy markets, renewables", ["Climate & Energy"]),
  pretendAlumnus(9, "Fenna Proef", "Adviseur klimaatadaptatie", "MSc Water Science and Management", "Klimaatadaptatie, energietransitie", ["Climate & Energy"]),
  pretendAlumnus(10, "Ruben Test", "Ontwikkelaar windparken", "MSc Energy Science", "Offshore wind, energy systems", ["Climate & Energy"]),
  pretendAlumnus(11, "Sara Verzonnen", "Beleidsadviseur warmtetransitie", "MSc Sustainable Development", "Energy transition, public sector", ["Climate & Energy", "Policy & Governance"]),
];

export function fakeBackend(): Backend {
  const student: Student = { id: "demo-student", email: "demo@example.org", language: "nl", consent_given_at: null, team_may_read: false, study_end_year: null };
  let conversation: Conversation | null = null;
  let messages: ChatMessage[] = [];
  let analysis: Analysis | null = null;
  let batch: Batch | null = null;
  // The cards of conversations that were closed with "Start over", the newest first.
  let earlier: EarlierRow[] = [];
  // The pretend tracker. It starts empty, like a real student's, and follows the likes.
  let tracked: Tracked[] = [];
  let alumni = PRETEND_ALUMNI;
  let count = 0;
  const id = (kind: string) => `demo-${kind}-${++count}`;
  const lines = () => SCRIPT[conversation?.language ?? "nl"];
  const said = () => messages.filter((message) => message.role === "student");

  function putOnTracker(programme: NonNullable<EarlierRow["programme"]>) {
    if (tracked.some((item) => item.programmeId === programme.id)) return;
    const item = readTracked({ id: `demo-tracked-${programme.id}`, stage: "saved", programme }, now().slice(0, 10));
    if (item) tracked = [...tracked, item];
  }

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
      points,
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
      if (batch && conversation) {
        const closed = conversation.id;
        const cards = allCards(batch).map(({ id, reaction, programme }) => ({ id, conversation_id: closed, reaction, programme }));
        earlier = [...cards, ...earlier];
      }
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
      if (text.toLowerCase() === "budget") return { ok: false, code: "out_of_budget", conversation };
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

    if (body.action === "cv") {
      if (conversation.step !== 2) return { ok: false, code: "not_in_question_round", conversation };
      if (messages.some((message) => message.role === "cv")) return { ok: false, code: "cv_already_shared", conversation };
      const topics = PRETEND_CV_TOPICS[conversation.language];
      messages.push({ id: id("cv"), role: "cv", text: topics.join("\n") });
      onProgress?.({ type: "cv", topics });
      await write(lines().cv, onProgress, true);
      return { ok: true, text: lines().cv, conversation, analysis };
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

    // The search preferences set by hand: the same points, other filters, and the step stays.
    if (body.action === "preferences" && analysis) {
      const given = body.preferences as Preferences;
      const practical: Practical = { ...analysis.practical_constraints };
      if (given.hours_per_week === null) delete practical.hours_per_week;
      else practical.hours_per_week = given.hours_per_week;
      if (given.languages.length === 0) delete practical.languages;
      else practical.languages = given.languages;
      if (given.locations.length === 0) delete practical.locations;
      else practical.locations = given.locations;
      if (given.paid === null) delete practical.paid;
      else practical.paid = given.paid;
      for (const key of ["period", "study_level", "study_stage"] as const) {
        const value = given[key];
        if (value === undefined) continue;
        if (value === null) delete practical[key];
        else (practical as Record<string, unknown>)[key] = value;
      }
      analysis = { ...analysis, id: id("analysis"), version: analysis.version + 1, practical_constraints: practical };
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
    saveConsent: async (_userId, language, choices) => {
      student.consent_given_at = now();
      student.language = language;
      Object.assign(student, choices);
      return student.consent_given_at;
    },
    savePrivacy: async (_userId, changes) => {
      Object.assign(student, changes);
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
    more,
    // A like or dislike is kept in memory, so the cards come back with the answers on them.
    // Like the real database, a like puts the programme on the tracker, and taking the like back
    // takes it off while it is still in "saved".
    react: async (_conversationId, cardId, reaction) => {
      await pause(150);
      const card = batch ? allCards(batch).find((one) => one.id === cardId) : undefined;
      if (!batch || !card) return { ok: false, code: "not_found" };
      batch = withReaction(batch, cardId, reaction);
      if (reaction === "like") putOnTracker(card.programme);
      else if (card.reaction === "like") {
        tracked = tracked.filter((item) => item.programmeId !== card.programme.id || item.stage !== "saved");
      }
      return { ok: true };
    },
    // A reason with a dislike is kept in memory too. The pretend guide doesn't use it.
    reason: async (_conversationId, cardId, reason) => {
      await pause(150);
      const card = batch ? allCards(batch).find((one) => one.id === cardId) : undefined;
      if (!batch || !card || card.reaction !== "dislike") return { ok: false, code: "not_found" };
      batch = withReason(batch, cardId, reason);
      return { ok: true };
    },
    // The pretend alumni of the fields on the cards. A request is "saved, not sent", like on
    // the test version: nothing goes anywhere from the demo page.
    alumni: async () => {
      await pause(300);
      const shown = new Set((batch ? allCards(batch) : []).flatMap((card) => programmeFields(card.programme)));
      return {
        ok: true,
        alumni: alumni
          .map((alumnus) => ({ ...alumnus, fields: alumnus.fields.filter((field) => shown.has(field)) }))
          .filter((alumnus) => alumnus.fields.length > 0),
      };
    },
    requestAlumnus: async (_conversationId, request) => {
      await pause(600);
      if (!alumni.some((alumnus) => alumnus.id === request.alumnusId)) return { ok: false, code: "alumnus_not_found" };
      alumni = withRequest(alumni, request.alumnusId, "not_sent");
      return { ok: true, delivered: false };
    },
    loadTracker: async () => {
      await pause(200);
      return tracked.map((item) => ({ ...item }));
    },
    moveTracked: async (rowId, stage) => {
      tracked = moveTo(tracked, rowId, stage);
    },
    removeTracked: async (rowId) => {
      tracked = takeOff(tracked, rowId);
    },
    loadEarlier: async () => readEarlier(earlier, now().slice(0, 10)),
    keepEarlier: async (item) => {
      await pause(400);
      const row = earlier.find((one) => one.id === item.cardId);
      if (!row?.programme) throw new Error("not_found");
      earlier = earlier.map((one) => (one.id === item.cardId ? { ...one, reaction: "like" } : one));
      putOnTracker(row.programme);
    },
    discardEarlier: async () => {
      await pause(200);
      earlier = [];
    },
  };

  // Pretend cards. Like the real ones they rest on the analysis: every reason points at a point,
  // and shows the words the visitor typed. The numbers are made up, and the pretend database is
  // small on purpose: after "show more" once, everything that fits has been shown, so the honest
  // "that was all of them" can be seen here too.
  async function recommend(): Promise<CardsResult> {
    if (!conversation || !analysis || analysis.points.length === 0) return { ok: false, code: "not_presented" };
    if (analysis.confirmed_at === null) return { ok: false, code: "not_confirmed" };
    if (batch) return { ok: true, batch };
    // About as long as the real search, which took 25 to 35 seconds on the test project on
    // 12 December 2026. So the waiting screen with the bridge can be judged here.
    await pause(31_000);
    batch = nextBatch(1, []);
    return { ok: true, batch };
  }

  // Pretend "show more". Like the real one it wants a like or a dislike on every card first,
  // never shows a programme twice, and says so when nothing is left.
  async function more(): Promise<CardsResult> {
    if (!batch) return recommend();
    const shown = allCards(batch);
    if (shown.some((card) => card.reaction === null)) return { ok: false, code: "not_answered" };
    if (shown.length >= PRETEND_PROGRAMMES.length) return { ok: false, code: "nothing_left" };
    await pause(31_000);
    batch = nextBatch(batch.batch_number + 1, shown);
    return { ok: true, batch };
  }

  // The next five pretend programmes, after the ones in `earlier`.
  function nextBatch(number: number, earlier: Card[]): Batch {
    const practical = analysis?.practical_constraints ?? {};
    const filtered = Object.keys(practical).length > 0;
    const points = analysis?.points ?? [];
    const language = conversation?.language ?? "nl";
    const candidates = PRETEND_PROGRAMMES.length;
    const chosen = PRETEND_PROGRAMMES.slice(earlier.length, earlier.length + 5);
    return {
      id: id("batch"),
      batch_number: number,
      created_at: now(),
      filters: {
        languages: practical.languages ?? [],
        locations: practical.locations ?? [],
        hours_per_week: practical.hours_per_week ?? null,
        paid_only: practical.paid === "paid_only",
        study_stage: null,
        exclusions: [],
        removed: { language: 0, location: filtered ? 3 : 0, hours: filtered ? 1 : 0, paid: 0, study: 0, avoid: 0 },
        ...(earlier.length > 0 ? { seen: earlier.length } : {}),
      },
      total: candidates + (filtered ? 4 : 0),
      candidates,
      cards: chosen.map(({ programme, why }, index) => ({
        id: id("card"),
        position: index + 1,
        reaction: null,
        closed: programme.deadline_status === "Closed",
        programme,
        why: why[language].slice(0, points.length).map((text, at) => ({ text, point_id: points[at].id, quote: points[at].quote })),
      })),
      earlier,
      left: candidates - earlier.length - chosen.length,
      analysis_changed: false,
    };
  }
}
