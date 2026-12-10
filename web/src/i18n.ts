// All text the website shows, in Dutch and English. Every key exists in both languages
// (a test checks this). Components call t(language, "key").

export type Language = "nl" | "en";

export const LANGUAGES: Language[] = ["nl", "en"];

const texts = {
  nl: {
    appName: "Impact Connect gids",
    languageSwitch: "English",
    languageSwitchLabel: "Switch to English",
    skipToContent: "Naar de inhoud",

    // Footer
    connectedTo: "Verbonden met de {environment}-omgeving.",
    checkingConnection: "Verbinding controleren…",
    notConnected: "Geen verbinding: {message}",

    // Login
    loginTitle: "Inloggen",
    loginIntro:
      "Je logt in met een link in je e-mail, zonder wachtwoord. Zo kun je later terugkomen en verdergaan waar je was.",
    loginEmailLabel: "Je e-mailadres",
    loginEmailPlaceholder: "naam@student.uu.nl",
    loginSend: "Stuur mij een inloglink",
    loginSending: "Versturen…",
    loginInvalidEmail: "Dat lijkt geen geldig e-mailadres. Controleer het en probeer het opnieuw.",
    loginSent: "We hebben een e-mail gestuurd naar {email}.",
    loginSentHelp:
      "Klik op de link in de e-mail om in te loggen. Lees je je mail op een ander apparaat? Typ dan hier de code uit de e-mail.",
    loginCodeLabel: "Code uit de e-mail",
    loginCodeSubmit: "Inloggen met code",
    loginCodeChecking: "Controleren…",
    loginCodeInvalid: "Die code klopt niet of is verlopen. Vraag een nieuwe link aan.",
    loginResend: "Nieuwe link aanvragen",
    loginOtherEmail: "Ander e-mailadres",
    loginRateLimited: "Je hebt net al een e-mail gekregen. Wacht een minuut en probeer het dan opnieuw.",
    loginFailed: "Inloggen is nu niet mogelijk. Probeer het over een paar minuten opnieuw.",
    loginPrivacy:
      "We gebruiken je e-mailadres alleen om je in te loggen en om je gesprek te bewaren.",

    // Signed in
    signedInAs: "Ingelogd als {email}",
    signOut: "Uitloggen",

    // Everywhere
    loading: "Laden…",
    tryAgain: "Opnieuw proberen",
    cancel: "Annuleren",
    close: "Sluiten",
    talkButton: "Praat met een mens",
    startOver: "Opnieuw beginnen",
    startOverConfirm: "Je begint een nieuw gesprek. Je huidige gesprek en analyse worden afgesloten. Doorgaan?",
    unavailableTitle: "De gids is nu niet bereikbaar",
    unavailableText: "Dat ligt aan ons, niet aan jou. Probeer het over een paar minuten opnieuw.",

    // The step indicator
    stepOf: "Stap {step} van {total}",
    stepStart: "Start",
    stepQuestions: "Vragenronde",
    stepAnalysis: "Analyse",
    stepCheck: "Controle",
    stepChoice: "Keuze",
    stepRecommendations: "Aanbevelingen",
    stepTalk: "Gesprek met een mens",

    // Start: what happens, and consent
    startTitle: "Ontdek welke richting in duurzaamheid bij je past",
    startIntro:
      "De gids stelt je een paar vragen en schrijft daarna in jouw eigen woorden op wat hij van je heeft begrepen. Jij controleert dat. Daarna zie je programma's en alumni die erbij passen.",
    startTime:
      "Het duurt 10 tot 20 minuten, korter als je al weet wat je zoekt. Je kunt altijd stoppen en later verdergaan.",
    startAi: "De gids is een AI, geen mens. Liever een mens spreken? Dat kan altijd met de knop bovenaan.",
    consentTitle: "Voordat je begint",
    consentTransparency:
      "Om deze gids te verbeteren kan het team van Impact Connect gesprekken lezen. Deel niets waarvan je niet wilt dat zij het zien.",
    consentStored: "We bewaren je gesprek en je analyse, zodat je later verder kunt.",
    consentCheckbox: "Ik begrijp dit en ga akkoord.",
    consentContinue: "Verder",
    consentNeeded: "Vink eerst aan dat je akkoord gaat.",

    // Start: the route and optional experience
    routeTitle: "Waar sta je nu?",
    routeIslandName: "Eiland",
    routeIslandText: "Ik weet nog niet wat ik wil; mijn interesses zijn onduidelijk of te breed.",
    routeLandName: "Land",
    routeLandText: "Ik weet ongeveer wat ik wil; laat me zien welke paden er in mijn richting zijn.",
    routeOnTrackName: "Op koers",
    routeOnTrackText: "Ik weet wat ik zoek; breng me naar de programma's.",
    routeNeeded: "Kies eerst waar je nu staat.",
    experienceTitle: "Heb je al ervaring? (optioneel)",
    experienceIntro:
      "Plak hier je ervaring, of kies je cv als pdf. De gids leest de tekst één keer en noteert alleen relevante ervaring in je analyse. Het bestand en de tekst worden niet bewaard, en contactgegevens worden nooit overgenomen.",
    experienceLabel: "Je ervaring",
    experienceSeen: "Dit is precies wat de gids te lezen krijgt. Haal weg wat je niet wilt delen.",
    experiencePdf: "Of kies je cv (pdf)",
    experiencePdfReading: "Pdf lezen…",
    experiencePdfFailed:
      "In deze pdf is geen tekst gevonden. Is het een scan? Plak je ervaring dan als tekst.",
    experiencePdfTooBig: "Dit bestand is te groot (maximaal 5 MB).",
    experienceNotPdf: "Kies een pdf-bestand.",
    experienceTooLong: "Deze tekst is te lang ({count} tekens, maximaal {max}). Kort hem in tot het belangrijkste.",
    startButton: "Start het gesprek",
    startStarting: "Starten…",

    // Chat
    chatTitle: "Gesprek met de gids",
    chatGuide: "Gids",
    chatYou: "Jij",
    chatInputLabel: "Je antwoord",
    chatInputPlaceholder: "Typ je antwoord…",
    chatSend: "Verstuur",
    chatWriting: "De gids schrijft…",
    chatSuggestionsLabel: "Antwoorden die je kunt kiezen",
    chatResumed: "Welkom terug. Je gesprek staat hier nog; ga gewoon verder waar je was.",
    chatExperienceRead:
      "De gids heeft je ervaring gelezen en genoteerd in je analyse. Je ziet straks precies wat, en je kunt het corrigeren.",
    chatExperienceNotRead:
      "Je ervaring kon niet gelezen worden. Het gesprek gaat gewoon door; vertel het de gids in je eigen woorden.",
    chatToAnalysis: "Terug naar mijn analyse",
    chatCharactersLeft: "Nog {count} tekens",
    chatTooLong: "Je bericht is te lang. Kort het in tot {max} tekens.",

    // Analysis
    analysisTitle: "Jouw analyse",
    analysisIntro:
      "Elk punt staat naast de woorden waarop het is gebaseerd: jouw eigen woorden uit het gesprek.",
    analysisYouSaid: "Je zei:",
    analysisFromCv: "Uit je cv of ervaringstekst:",
    analysisCorrected: "Door jou aangepast",
    analysisGuideWrote: "De gids schreef eerst: {text}",
    analysisOpenQuestions: "Open vragen",
    analysisFilters: "Waar de gids op filtert",
    analysisFiltersIntro: "Programma's die hier niet aan voldoen, krijg je niet te zien.",
    analysisEmpty: "Er staat nog niets in je analyse.",
    analysisToCheck: "Controleer mijn analyse",
    analysisBackToChat: "Ik wil nog iets toevoegen",
    filterHours: "Uren per week",
    filterPeriod: "Periode",
    filterLanguages: "Talen",
    filterLocations: "Plaats",
    filterPaid: "Betaald of onbetaald",
    filterStudyLevel: "Studieniveau",
    valueDutch: "Nederlands",
    valueEnglish: "Engels",
    valueUtrecht: "Utrecht",
    valueNetherlands: "Elders in Nederland",
    valueOnline: "Online",
    valueInternational: "Buitenland",
    valuePaidOnly: "Alleen betaald",
    valueUnpaidOk: "Onbetaald is ook goed",
    categoryEnjoy: "Wat je leuk vindt",
    categoryEnergy: "Waar je energie van krijgt",
    categoryStrengths: "Waar je goed in bent",
    categoryExperience: "Ervaring",
    categorySectors: "Sectoren waar je naar neigt (hypotheses)",
    categoryOpportunityType: "Soort kans",
    categoryTime: "Tijd en periode",
    categoryPractical: "Praktisch",
    categoryAvoid: "Wat je niet wilt",
    categoryArchetype: "Jouw manier van werken",
    categoryDoubt: "Twijfels en open keuzes",

    // Check
    checkTitle: "Klopt dit?",
    checkIntro:
      "Lees de punten door. Klopt een punt niet, schrijf het dan in je eigen woorden. Klopt alles, dan hoef je niets aan te klikken: bevestig onderaan de hele analyse.",
    checkDisagree: "Dit heb ik gezegd, maar ik ben het er niet mee eens",
    checkCorrectionLabel: "Hoe zou jij het zeggen?",
    checkCorrectionHelp: "Je oorspronkelijke woorden blijven erbij staan.",
    checkSave: "Opslaan",
    checkSaving: "Opslaan…",
    checkEmpty: "Schrijf eerst hoe jij het zou zeggen.",
    checkConfirm: "Dit klopt: bevestig mijn analyse",
    checkConfirming: "Bevestigen…",
    checkConfirmHelp: "Na je bevestiging gebruikt de gids deze analyse om programma's voor je te zoeken.",
    checkBack: "Terug naar het overzicht",

    // Choice
    choiceTitle: "Je analyse is bevestigd. Wat nu?",
    choiceRecommendations: "Laat mijn aanbevelingen zien",
    choiceUnsure: "Ik weet nog steeds niet waar ik sta",
    choiceReply: "Antwoord de gids",
    choiceViewAnalysis: "Bekijk mijn analyse opnieuw",

    // Recommendations (step 6): not built yet
    recommendationsTitle: "De aanbevelingen komen eraan",
    recommendationsText:
      "Je analyse is bevestigd en bewaard. De stap met programma's en alumni wordt nu gebouwd; in deze testversie stopt het hier. Je kunt wel een gesprek met iemand van Impact Connect aanvragen.",

    // Talk to a person
    talkTitle: "Praat met iemand van Impact Connect",
    talkUnsure:
      "Dat je het nog niet weet, is heel normaal. Een gesprek met iemand die dit werk kent, helpt dan vaak meer dan nog een vragenronde.",
    talkIntro: "Iemand van het team neemt contact met je op via {email}.",
    talkMessageLabel: "Wil je alvast iets kwijt? (optioneel)",
    talkShareLabel: "Deel mijn analyse met deze persoon, zodat het gesprek niet bij nul begint.",
    talkShareHelp: "Zonder vinkje krijgt het team alleen je verzoek en je e-mailadres.",
    talkNothingSent: "Er wordt niets verstuurd totdat je op de knop klikt.",
    talkSend: "Verstuur mijn verzoek",
    talkSending: "Versturen…",
    talkSent: "Je verzoek is verstuurd. Iemand van Impact Connect neemt contact met je op.",
    talkSavedNotSent: "Testversie: je verzoek is opgeslagen, maar nog niet naar het team gestuurd.",

    // When something goes wrong
    errorSignedOut: "Je bent uitgelogd. Log opnieuw in om verder te gaan.",
    errorTooLong: "Dat is te lang. Kort je tekst in en probeer het opnieuw.",
    errorDailyLimit: "Je hebt de limiet voor vandaag bereikt. Alles is bewaard; morgen kun je verder.",
    errorConversationLimit: "Dit gesprek is erg lang geworden. Bekijk je analyse, of begin een nieuw gesprek.",
    errorEnded: "Dit gesprek is afgesloten omdat je een nieuw gesprek bent begonnen. Laad de pagina opnieuw.",
    errorBusy: "De gids heeft het even druk. Je bericht is bewaard; probeer het zo opnieuw.",
    errorConnection: "De verbinding viel weg. Controleer je internet en probeer het opnieuw.",
    errorContactDetails: "Laat e-mailadressen en telefoonnummers weg; die komen nooit in je analyse.",
    errorNothingToShare: "Er is nog geen analyse om te delen. Haal het vinkje weg, of verstuur je verzoek na de analyse.",
    errorDeliveryFailed: "Je verzoek kon niet verstuurd worden. Probeer het later opnieuw.",
    errorFailed:
      "Er ging iets mis aan onze kant. Probeer het opnieuw. Blijft het misgaan? Vraag dan een gesprek met een mens aan.",
  },
  en: {
    appName: "Impact Connect guide",
    languageSwitch: "Nederlands",
    languageSwitchLabel: "Overschakelen naar Nederlands",
    skipToContent: "Skip to content",

    // Footer
    connectedTo: "Connected to the {environment} environment.",
    checkingConnection: "Checking the connection…",
    notConnected: "Not connected: {message}",

    // Login
    loginTitle: "Sign in",
    loginIntro:
      "You sign in with a link in your email, no password needed. That way you can come back later and continue where you were.",
    loginEmailLabel: "Your email address",
    loginEmailPlaceholder: "name@students.uu.nl",
    loginSend: "Send me a sign-in link",
    loginSending: "Sending…",
    loginInvalidEmail: "That doesn't look like a valid email address. Check it and try again.",
    loginSent: "We've sent an email to {email}.",
    loginSentHelp:
      "Click the link in the email to sign in. Reading your mail on another device? Then type the code from the email here.",
    loginCodeLabel: "Code from the email",
    loginCodeSubmit: "Sign in with the code",
    loginCodeChecking: "Checking…",
    loginCodeInvalid: "That code is wrong or has expired. Request a new link.",
    loginResend: "Request a new link",
    loginOtherEmail: "Use another email address",
    loginRateLimited: "You've just received an email. Wait a minute and try again.",
    loginFailed: "Signing in isn't possible right now. Please try again in a few minutes.",
    loginPrivacy: "We use your email address only to sign you in and to keep your conversation.",

    // Signed in
    signedInAs: "Signed in as {email}",
    signOut: "Sign out",

    // Everywhere
    loading: "Loading…",
    tryAgain: "Try again",
    cancel: "Cancel",
    close: "Close",
    talkButton: "Talk to a person",
    startOver: "Start over",
    startOverConfirm: "You're starting a new conversation. Your current conversation and analysis will be closed. Continue?",
    unavailableTitle: "The guide can't be reached right now",
    unavailableText: "That's on us, not on you. Please try again in a few minutes.",

    // The step indicator
    stepOf: "Step {step} of {total}",
    stepStart: "Start",
    stepQuestions: "Question round",
    stepAnalysis: "Analysis",
    stepCheck: "Check",
    stepChoice: "Choice",
    stepRecommendations: "Recommendations",
    stepTalk: "Talk to a person",

    // Start: what happens, and consent
    startTitle: "Find out which direction in sustainability fits you",
    startIntro:
      "The guide asks you a few questions and then writes down, in your own words, what it has understood. You check that. After that you see programmes and alumni that fit.",
    startTime:
      "It takes 10 to 20 minutes, less if you already know what you're looking for. You can stop at any time and continue later.",
    startAi: "The guide is an AI, not a person. Rather talk to a person? You always can, with the button at the top.",
    consentTitle: "Before you start",
    consentTransparency:
      "To improve this guide, the Impact Connect team can read conversations. Don't share anything you wouldn't want them to see.",
    consentStored: "We keep your conversation and your analysis, so you can continue later.",
    consentCheckbox: "I understand this and agree.",
    consentContinue: "Continue",
    consentNeeded: "Tick the box first to agree.",

    // Start: the route and optional experience
    routeTitle: "Where are you now?",
    routeIslandName: "Island",
    routeIslandText: "I don't know what I want yet; my interests are unclear or too broad.",
    routeLandName: "Land",
    routeLandText: "I roughly know what I want; show me which paths exist in my field.",
    routeOnTrackName: "On track",
    routeOnTrackText: "I know what I'm looking for; take me to the programmes.",
    routeNeeded: "First choose where you are now.",
    experienceTitle: "Do you already have experience? (optional)",
    experienceIntro:
      "Paste your experience here, or choose your CV as a PDF. The guide reads the text once and notes only relevant experience in your analysis. The file and the text are not kept, and contact details are never copied.",
    experienceLabel: "Your experience",
    experienceSeen: "This is exactly what the guide will read. Remove anything you don't want to share.",
    experiencePdf: "Or choose your CV (PDF)",
    experiencePdfReading: "Reading the PDF…",
    experiencePdfFailed: "No text was found in this PDF. Is it a scan? Then paste your experience as text.",
    experiencePdfTooBig: "This file is too big (5 MB at most).",
    experienceNotPdf: "Choose a PDF file.",
    experienceTooLong: "This text is too long ({count} characters, {max} at most). Shorten it to what matters most.",
    startButton: "Start the conversation",
    startStarting: "Starting…",

    // Chat
    chatTitle: "Conversation with the guide",
    chatGuide: "Guide",
    chatYou: "You",
    chatInputLabel: "Your answer",
    chatInputPlaceholder: "Type your answer…",
    chatSend: "Send",
    chatWriting: "The guide is writing…",
    chatSuggestionsLabel: "Answers you can choose",
    chatResumed: "Welcome back. Your conversation is still here; just continue where you were.",
    chatExperienceRead:
      "The guide has read your experience and noted it in your analysis. You'll see exactly what later, and you can correct it.",
    chatExperienceNotRead:
      "Your experience couldn't be read. The conversation simply continues; tell the guide in your own words.",
    chatToAnalysis: "Back to my analysis",
    chatCharactersLeft: "{count} characters left",
    chatTooLong: "Your message is too long. Shorten it to {max} characters.",

    // Analysis
    analysisTitle: "Your analysis",
    analysisIntro: "Each point is shown next to the words it rests on: your own words from the conversation.",
    analysisYouSaid: "You said:",
    analysisFromCv: "From your CV or experience text:",
    analysisCorrected: "Corrected by you",
    analysisGuideWrote: "The guide first wrote: {text}",
    analysisOpenQuestions: "Open questions",
    analysisFilters: "What the guide filters on",
    analysisFiltersIntro: "Programmes that don't meet these won't be shown to you.",
    analysisEmpty: "There is nothing in your analysis yet.",
    analysisToCheck: "Check my analysis",
    analysisBackToChat: "I want to add something",
    filterHours: "Hours per week",
    filterPeriod: "Period",
    filterLanguages: "Languages",
    filterLocations: "Place",
    filterPaid: "Paid or unpaid",
    filterStudyLevel: "Study level",
    valueDutch: "Dutch",
    valueEnglish: "English",
    valueUtrecht: "Utrecht",
    valueNetherlands: "Elsewhere in the Netherlands",
    valueOnline: "Online",
    valueInternational: "Abroad",
    valuePaidOnly: "Paid only",
    valueUnpaidOk: "Unpaid is fine too",
    categoryEnjoy: "What you enjoy",
    categoryEnergy: "What gives you energy",
    categoryStrengths: "What you're good at",
    categoryExperience: "Experience",
    categorySectors: "Sectors you lean towards (hypotheses)",
    categoryOpportunityType: "Type of opportunity",
    categoryTime: "Time and period",
    categoryPractical: "Practical",
    categoryAvoid: "What you don't want",
    categoryArchetype: "Your way of working",
    categoryDoubt: "Doubts and open choices",

    // Check
    checkTitle: "Is this right?",
    checkIntro:
      "Read through the points. If one isn't right, rewrite it in your own words. If everything is right you don't need to click anything: confirm the whole analysis at the bottom.",
    checkDisagree: "I said this, but I don't agree",
    checkCorrectionLabel: "How would you put it?",
    checkCorrectionHelp: "Your original words stay next to it.",
    checkSave: "Save",
    checkSaving: "Saving…",
    checkEmpty: "First write how you would put it.",
    checkConfirm: "This is right: confirm my analysis",
    checkConfirming: "Confirming…",
    checkConfirmHelp: "After you confirm, the guide uses this analysis to find programmes for you.",
    checkBack: "Back to the overview",

    // Choice
    choiceTitle: "Your analysis is confirmed. What next?",
    choiceRecommendations: "Show my recommendations",
    choiceUnsure: "I still don't know where I stand",
    choiceReply: "Answer the guide",
    choiceViewAnalysis: "Look at my analysis again",

    // Recommendations (step 6): not built yet
    recommendationsTitle: "The recommendations are on their way",
    recommendationsText:
      "Your analysis is confirmed and saved. The step with programmes and alumni is being built; this test version stops here. You can ask for a conversation with someone from Impact Connect.",

    // Talk to a person
    talkTitle: "Talk to someone from Impact Connect",
    talkUnsure:
      "Not knowing yet is completely normal. A conversation with someone who knows this work often helps more than another round of questions.",
    talkIntro: "Someone from the team will contact you at {email}.",
    talkMessageLabel: "Anything you'd like to say already? (optional)",
    talkShareLabel: "Share my analysis with this person, so the conversation doesn't start from zero.",
    talkShareHelp: "Without the tick, the team only receives your request and your email address.",
    talkNothingSent: "Nothing is sent until you click the button.",
    talkSend: "Send my request",
    talkSending: "Sending…",
    talkSent: "Your request has been sent. Someone from Impact Connect will get in touch.",
    talkSavedNotSent: "Test version: your request is saved, but not yet sent to the team.",

    // When something goes wrong
    errorSignedOut: "You've been signed out. Sign in again to continue.",
    errorTooLong: "That is too long. Shorten your text and try again.",
    errorDailyLimit: "You've reached today's limit. Everything is saved; you can continue tomorrow.",
    errorConversationLimit: "This conversation has become very long. Look at your analysis, or start a new conversation.",
    errorEnded: "This conversation was closed because you started a new one. Reload the page.",
    errorBusy: "The guide is busy right now. Your message is saved; try again in a moment.",
    errorConnection: "The connection dropped. Check your internet and try again.",
    errorContactDetails: "Leave out email addresses and phone numbers; they never go into your analysis.",
    errorNothingToShare: "There is no analysis to share yet. Untick the box, or send your request after the analysis.",
    errorDeliveryFailed: "Your request couldn't be sent. Please try again later.",
    errorFailed:
      "Something went wrong on our side. Try again. If it keeps happening, ask for a conversation with a person.",
  },
} satisfies Record<Language, Record<string, string>>;

export type TextKey = keyof typeof texts.nl;

export const TEXTS: Record<Language, Record<TextKey, string>> = texts;

// Returns the text for a key, with {placeholders} filled in.
export function t(language: Language, key: TextKey, values: Record<string, string> = {}): string {
  const template = texts[language][key];
  return template.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}

// Dutch for browsers set to Dutch, English for everyone else. A saved choice wins.
export function pickLanguage(saved: string | null | undefined, browserLanguages: readonly string[]): Language {
  if (saved === "nl" || saved === "en") return saved;
  const first = browserLanguages[0]?.toLowerCase() ?? "";
  return first.startsWith("nl") ? "nl" : "en";
}
