// All text the website shows, in Dutch and English. Every key exists in both languages
// (a test checks this). Components call t(language, "key").

export type Language = "nl" | "en";

export const LANGUAGES: Language[] = ["nl", "en"];

const texts = {
  nl: {
    appName: "Impact Connect gids",
    appKind: "gids",
    languageSwitch: "English",
    languageSwitchShort: "EN",
    languageSwitchLabel: "Switch to English",
    skipToContent: "Naar de inhoud",
    menuOpen: "Menu openen",
    menuClose: "Menu sluiten",
    settings: "Instellingen",
    settingsLanguage: "Taal",
    settingsHelp: "Hulp",

    // The menu at the side
    navLabel: "Hoofdmenu",
    navGuide: "Gids",
    navProfile: "Profiel",
    stepInfoLabel: "Uitleg over deze stap",
    profileInfoLabel: "Uitleg over je profiel",

    // Settings
    settingsGeneral: "Algemeen",
    settingsGeneralIntro: "De taal en de weergave van de gids.",
    settingsLanguageHelp: "De taal van de website en van de gids.",
    settingsTheme: "Weergave",
    settingsThemeHelp: "Licht, donker, of zoals je apparaat is ingesteld.",
    themeAuto: "Automatisch",
    themeLight: "Licht",
    themeDark: "Donker",
    settingsPrivacy: "Privacy",
    settingsPrivacyIntro: "Wat de gids bewaart en wie het kan zien.",
    privacyStoredTitle: "Je gesprek en je analyse",
    privacyTeamTitle: "Wie kan meelezen",
    privacyCvTitle: "Je cv",
    privacyCvText: "Een cv of ervaringstekst wordt één keer gelezen en niet bewaard. Contactgegevens worden nooit overgenomen.",
    privacySendTitle: "Niets namens jou",
    privacySendText: "De gids verstuurt nooit iets namens jou. Een verzoek gaat pas weg als jij op de knop klikt.",
    settingsAccount: "Account",
    settingsAccountIntro: "Je login en je gesprek.",
    accountEmail: "E-mailadres",
    accountEmailHelp: "Je logt in met een link in je e-mail, zonder wachtwoord.",
    startOverHelp: "Je begint een nieuw gesprek. Je huidige gesprek en analyse worden afgesloten.",
    signOutHelp: "Je logt uit op dit apparaat. Je gesprek blijft bewaard.",

    // How it works
    howItWorks: "Hoe het werkt",
    howTitle: "Hoe de gids werkt",
    howSubtitle: "Van de eerste vraag tot een analyse in jouw eigen woorden.",
    howGuideTitle: "De gids",
    howAiTitle: "Een AI, geen mens",
    howAiText: "De gids is een AI. Hij stelt je een paar vragen over wat je leuk vindt, wat je kunt en wat praktisch voor je werkt.",
    howQuoteTitle: "Alleen wat jij zegt",
    howQuoteText: "In je analyse staat alleen wat jij hebt gezegd. Bij elk punt staan je eigen woorden, letterlijk. Jij controleert alles en past aan wat niet klopt.",
    howStepsTitle: "De stappen",
    stepStartHelp: "Je leest wat er gebeurt, gaat akkoord en kiest waar je nu staat.",
    stepQuestionsHelp: "De gids stelt je een paar vragen. Je antwoordt in je eigen woorden.",
    stepAnalysisHelp: "De gids schrijft op wat hij heeft begrepen. Bij elk punt staan jouw eigen woorden.",
    stepCheckHelp: "Je leest de punten door en past aan wat niet klopt. Daarna bevestig je de analyse.",
    stepChoiceHelp: "Je kiest wat je nu wilt: je aanbevelingen zien, of eerst met een adviseur praten.",
    stepRecommendationsHelp: "Programma's en alumni die bij je analyse passen. Deze stap wordt nu gebouwd.",
    stepTalkHelp: "Een gratis gesprek met een adviseur van Impact Connect. Je kunt dit op elk moment aanvragen.",
    howPersonTitle: "Liever een mens?",
    howPersonText: "Kom je er met de gids niet uit, of heb je extra vragen? Plan dan een gratis gesprek met een adviseur van Impact Connect.",

    // Profile
    profileInfo: "Dit is wat de gids van je weet. Je kunt hier alleen kijken. Aanpassen doe je in de stap Controle.",
    profileTabProfile: "Profiel",
    profileTabCv: "Cv en documenten",
    profileTabPreferences: "Zoekvoorkeuren",
    profileTabMemory: "Geheugen",
    profileRouteNone: "Nog geen startpunt gekozen",
    profileBadgeNone: "Nog geen analyse",
    profileBadgeOpen: "Analyse niet bevestigd",
    profileBadgeConfirmed: "Analyse bevestigd",
    profileSeeAll: "Bekijk alles wat de gids heeft opgeschreven",
    profileAnalysisLater: "Je analyse verschijnt hier zodra de gids hem heeft opgeschreven. Dat is stap 3.",
    profileCvFound: "Dit heeft de gids uit je cv of ervaringstekst opgeschreven.",
    profileCvNothing: "De gids heeft niets uit een cv of ervaringstekst opgeschreven.",
    profileCvLater: "Heb je op het startscherm je cv of ervaring gedeeld? Dan zie je hier wat de gids eruit heeft opgeschreven, zodra je analyse klaar is.",
    profilePreferencesLater: "Je zoekvoorkeuren verschijnen hier zodra de gids je analyse heeft opgeschreven.",
    profileMemoryIntro: "Alles wat de gids over je heeft opgeschreven, elk punt met je eigen woorden.",
    profileChangeHint: "Wil je iets aanpassen? Dat doe je in de stap Controle.",
    profileBack: "Verder met de gids",
    strengthLabel: "Profielsterkte",
    strengthOf: "{count} van {total} onderdelen ingevuld",
    strengthEmpty: "Nog leeg",
    strengthStarted: "Begin gemaakt",
    strengthHalf: "Op weg",
    strengthGood: "Goed",
    strengthComplete: "Compleet",
    strengthNextStart: "Kies waar je nu staat en start het gesprek.",
    strengthNextAnalysis: "Beantwoord de vragen van de gids. Daarna staat je analyse hier.",
    strengthNextPreferences: "De gids weet nog niet hoeveel tijd je hebt of waar je wilt werken. Vertel het in het gesprek.",
    strengthNextConfirm: "Controleer en bevestig je analyse. Dan is je profiel compleet.",
    strengthNextDone: "Je profiel is compleet.",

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
    talkButton: "Plan adviesgesprek",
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
    stepTalk: "Gesprek met een adviseur",

    // Start: what happens, and consent
    startTitle: "Ontdek welke richting in duurzaamheid bij je past",
    startIntro:
      "De gids stelt je een paar vragen en schrijft daarna in jouw eigen woorden op wat hij van je heeft begrepen. Jij controleert dat. Daarna zie je programma's en alumni die erbij passen.",
    startTime:
      "Het duurt 10 tot 20 minuten, korter als je al weet wat je zoekt. Je kunt altijd stoppen en later verdergaan.",
    startAi:
      "De gids is een AI, geen mens. Wil je fysiek een gesprek hebben met een van onze adviseurs, omdat je er met de site niet uitkomt of extra vragen hebt? Dan kun je volledig gratis een gesprek inplannen door op elk moment op de knop bovenin te klikken.",
    consentTitle: "Voordat je begint",
    consentTransparency:
      "Om deze gids te verbeteren kan het team van Impact Connect gesprekken lezen. Deel niets waarvan je niet wilt dat zij het zien.",
    consentStored: "We bewaren je gesprek en je analyse, zodat je later verder kunt.",
    consentCheckbox: "Ik begrijp dit en ga akkoord.",
    consentContinue: "Verder",
    consentNeeded: "Vink eerst aan dat je akkoord gaat.",

    // Start: the route and optional experience
    routeTitle: "Waar sta je nu?",
    routeTitleHint: "Kies wat nu het beste bij je past.",
    routeIslandName: "Verdwaald",
    routeIslandText: "Ik weet nog niet wat ik wil. Mijn interesses zijn onduidelijk of te breed.",
    routeLandName: "Kruispunt",
    routeLandText: "Ik weet ongeveer wat ik wil. Laat me zien welke paden er in mijn richting zijn.",
    routeOnTrackName: "Op koers",
    routeOnTrackText: "Ik weet wat ik zoek. Breng me naar de programma's.",
    // What Impact Connect does for a student who starts there: one short line per starting point.
    routeIslandHelp: "Wij bouwen de brug.",
    routeLandHelp: "Wij wijzen de weg.",
    routeOnTrackHelp: "Wij brengen je er.",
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
    startFromIsland: "Start en vind je weg",
    startFromLand: "Start vanaf het kruispunt",
    startFromOnTrack: "Start op koers",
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
    chatResumed: "Welkom terug. Je gesprek staat hier nog, ga gewoon verder waar je was.",
    chatExperienceRead:
      "De gids heeft je ervaring gelezen en genoteerd in je analyse. Je ziet straks precies wat, en je kunt het corrigeren.",
    chatExperienceNotRead:
      "Je ervaring kon niet gelezen worden. Het gesprek gaat gewoon door. Vertel het de gids in je eigen woorden.",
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
      "Je analyse is bevestigd en bewaard. De stap met programma's en alumni wordt nu gebouwd. In deze testversie stopt het hier. Je kunt wel een gesprek met een adviseur van Impact Connect aanvragen.",

    // Talk to a person
    talkTitle: "Plan een gesprek met een adviseur",
    talkUnsure:
      "Dat je het nog niet weet, is heel normaal. Een gesprek met iemand die dit werk kent, helpt dan vaak meer dan nog een vragenronde.",
    talkIntro: "Een adviseur van Impact Connect neemt contact met je op via {email} om een afspraak te maken. Het gesprek is gratis.",
    talkMessageLabel: "Wil je alvast iets kwijt? (optioneel)",
    talkShareLabel: "Deel mijn analyse met de adviseur, zodat het gesprek niet bij nul begint.",
    talkShareHelp: "Zonder vinkje krijgt het team alleen je verzoek en je e-mailadres.",
    talkNothingSent: "Er wordt niets verstuurd totdat je op de knop klikt.",
    talkSend: "Verstuur mijn verzoek",
    talkSending: "Versturen…",
    talkSent: "Je verzoek is verstuurd. Een adviseur van Impact Connect neemt contact met je op.",
    talkSavedNotSent: "Testversie: je verzoek is opgeslagen, maar nog niet naar het team gestuurd.",

    // When something goes wrong
    errorSignedOut: "Je bent uitgelogd. Log opnieuw in om verder te gaan.",
    errorTooLong: "Dat is te lang. Kort je tekst in en probeer het opnieuw.",
    errorDailyLimit: "Je hebt de limiet voor vandaag bereikt. Alles is bewaard, morgen kun je verder.",
    errorConversationLimit: "Dit gesprek is erg lang geworden. Bekijk je analyse, of begin een nieuw gesprek.",
    errorEnded: "Dit gesprek is afgesloten omdat je een nieuw gesprek bent begonnen. Laad de pagina opnieuw.",
    errorBusy: "De gids heeft het even druk. Je bericht is bewaard. Probeer het zo opnieuw.",
    errorConnection: "De verbinding viel weg. Controleer je internet en probeer het opnieuw.",
    errorContactDetails: "Laat e-mailadressen en telefoonnummers weg. Die komen nooit in je analyse.",
    errorNothingToShare: "Er is nog geen analyse om te delen. Haal het vinkje weg, of verstuur je verzoek na de analyse.",
    errorDeliveryFailed: "Je verzoek kon niet verstuurd worden. Probeer het later opnieuw.",
    errorFailed:
      "Er ging iets mis aan onze kant. Probeer het opnieuw. Blijft het misgaan? Plan dan een gesprek met een adviseur, met de knop bovenaan.",
  },
  en: {
    appName: "Impact Connect guide",
    appKind: "guide",
    languageSwitch: "Nederlands",
    languageSwitchShort: "NL",
    languageSwitchLabel: "Overschakelen naar Nederlands",
    skipToContent: "Skip to content",
    menuOpen: "Open menu",
    menuClose: "Close menu",
    settings: "Settings",
    settingsLanguage: "Language",
    settingsHelp: "Help",

    // The menu at the side
    navLabel: "Main menu",
    navGuide: "Guide",
    navProfile: "Profile",
    stepInfoLabel: "About this step",
    profileInfoLabel: "About your profile",

    // Settings
    settingsGeneral: "General",
    settingsGeneralIntro: "The language and the look of the guide.",
    settingsLanguageHelp: "The language of the website and of the guide.",
    settingsTheme: "Appearance",
    settingsThemeHelp: "Light, dark, or the way your device is set.",
    themeAuto: "Automatic",
    themeLight: "Light",
    themeDark: "Dark",
    settingsPrivacy: "Privacy",
    settingsPrivacyIntro: "What the guide keeps and who can see it.",
    privacyStoredTitle: "Your conversation and your analysis",
    privacyTeamTitle: "Who can read along",
    privacyCvTitle: "Your CV",
    privacyCvText: "A CV or experience text is read once and not kept. Contact details are never copied.",
    privacySendTitle: "Nothing on your behalf",
    privacySendText: "The guide never sends anything on your behalf. A request only goes out when you click the button.",
    settingsAccount: "Account",
    settingsAccountIntro: "Your login and your conversation.",
    accountEmail: "Email address",
    accountEmailHelp: "You sign in with a link in your email, without a password.",
    startOverHelp: "You start a new conversation. Your current conversation and analysis will be closed.",
    signOutHelp: "You sign out on this device. Your conversation is kept.",

    // How it works
    howItWorks: "How it works",
    howTitle: "How the guide works",
    howSubtitle: "From the first question to an analysis in your own words.",
    howGuideTitle: "The guide",
    howAiTitle: "An AI, not a person",
    howAiText: "The guide is an AI. It asks you a few questions about what you enjoy, what you are good at and what works for you in practice.",
    howQuoteTitle: "Only what you say",
    howQuoteText: "Your analysis only contains what you said. Every point shows your own words, literally. You check everything and change what is not right.",
    howStepsTitle: "The steps",
    stepStartHelp: "You read what happens, agree and choose where you are now.",
    stepQuestionsHelp: "The guide asks you a few questions. You answer in your own words.",
    stepAnalysisHelp: "The guide writes down what it understood. Every point shows your own words.",
    stepCheckHelp: "You read the points and change what is not right. Then you confirm the analysis.",
    stepChoiceHelp: "You choose what you want now: see your recommendations, or talk to an adviser first.",
    stepRecommendationsHelp: "Programmes and alumni that fit your analysis. This step is being built now.",
    stepTalkHelp: "A free conversation with an adviser from Impact Connect. You can ask for it at any moment.",
    howPersonTitle: "Rather talk to a person?",
    howPersonText: "Can't work it out with the guide, or do you have more questions? Book a free conversation with an adviser from Impact Connect.",

    // Profile
    profileInfo: "This is what the guide knows about you. You can only look here. You change things in the Check step.",
    profileTabProfile: "Profile",
    profileTabCv: "CV and documents",
    profileTabPreferences: "Search preferences",
    profileTabMemory: "Memory",
    profileRouteNone: "No starting point chosen yet",
    profileBadgeNone: "No analysis yet",
    profileBadgeOpen: "Analysis not confirmed",
    profileBadgeConfirmed: "Analysis confirmed",
    profileSeeAll: "See everything the guide has written down",
    profileAnalysisLater: "Your analysis appears here once the guide has written it. That is step 3.",
    profileCvFound: "This is what the guide wrote down from your CV or experience text.",
    profileCvNothing: "The guide wrote nothing down from a CV or experience text.",
    profileCvLater: "Did you share your CV or experience on the start screen? Then you see here what the guide wrote down from it, once your analysis is ready.",
    profilePreferencesLater: "Your search preferences appear here once the guide has written your analysis.",
    profileMemoryIntro: "Everything the guide has written down about you, every point with your own words.",
    profileChangeHint: "Want to change something? You do that in the Check step.",
    profileBack: "Continue with the guide",
    strengthLabel: "Profile strength",
    strengthOf: "{count} of {total} parts filled in",
    strengthEmpty: "Still empty",
    strengthStarted: "Started",
    strengthHalf: "On the way",
    strengthGood: "Good",
    strengthComplete: "Complete",
    strengthNextStart: "Choose where you are now and start the conversation.",
    strengthNextAnalysis: "Answer the guide's questions. After that your analysis is here.",
    strengthNextPreferences: "The guide doesn't know yet how much time you have or where you want to work. Tell it in the conversation.",
    strengthNextConfirm: "Check and confirm your analysis. Then your profile is complete.",
    strengthNextDone: "Your profile is complete.",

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
    talkButton: "Book an adviser",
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
    stepTalk: "Talk to an adviser",

    // Start: what happens, and consent
    startTitle: "Find out which direction in sustainability fits you",
    startIntro:
      "The guide asks you a few questions and then writes down, in your own words, what it has understood. You check that. After that you see programmes and alumni that fit.",
    startTime:
      "It takes 10 to 20 minutes, less if you already know what you're looking for. You can stop at any time and continue later.",
    startAi:
      "The guide is an AI, not a person. Would you like to talk in person with one of our advisers, because the website doesn't get you there or you have more questions? You can book a conversation completely free of charge, at any time, with the button at the top.",
    consentTitle: "Before you start",
    consentTransparency:
      "To improve this guide, the Impact Connect team can read conversations. Don't share anything you wouldn't want them to see.",
    consentStored: "We keep your conversation and your analysis, so you can continue later.",
    consentCheckbox: "I understand this and agree.",
    consentContinue: "Continue",
    consentNeeded: "Tick the box first to agree.",

    // Start: the route and optional experience
    routeTitle: "Where are you now?",
    routeTitleHint: "Pick what fits you best right now.",
    routeIslandName: "Lost",
    routeIslandText: "I don't know what I want yet. My interests are unclear or too broad.",
    routeLandName: "Crossroads",
    routeLandText: "I roughly know what I want. Show me which paths exist in my field.",
    routeOnTrackName: "On track",
    routeOnTrackText: "I know what I'm looking for. Take me to the programmes.",
    routeIslandHelp: "We build the bridge.",
    routeLandHelp: "We show the way.",
    routeOnTrackHelp: "We take you there.",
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
    startFromIsland: "Start and find your way",
    startFromLand: "Start from the crossroads",
    startFromOnTrack: "Start on track",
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
    chatResumed: "Welcome back. Your conversation is still here, just continue where you were.",
    chatExperienceRead:
      "The guide has read your experience and noted it in your analysis. You'll see exactly what later, and you can correct it.",
    chatExperienceNotRead:
      "Your experience couldn't be read. The conversation simply continues. Tell the guide in your own words.",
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
      "Your analysis is confirmed and saved. The step with programmes and alumni is being built. This test version stops here. You can ask for a conversation with an adviser from Impact Connect.",

    // Talk to a person
    talkTitle: "Book a conversation with an adviser",
    talkUnsure:
      "Not knowing yet is completely normal. A conversation with someone who knows this work often helps more than another round of questions.",
    talkIntro: "An adviser from Impact Connect will contact you at {email} to set a time. The conversation is free.",
    talkMessageLabel: "Anything you'd like to say already? (optional)",
    talkShareLabel: "Share my analysis with the adviser, so the conversation doesn't start from zero.",
    talkShareHelp: "Without the tick, the team only receives your request and your email address.",
    talkNothingSent: "Nothing is sent until you click the button.",
    talkSend: "Send my request",
    talkSending: "Sending…",
    talkSent: "Your request has been sent. An adviser from Impact Connect will get in touch.",
    talkSavedNotSent: "Test version: your request is saved, but not yet sent to the team.",

    // When something goes wrong
    errorSignedOut: "You've been signed out. Sign in again to continue.",
    errorTooLong: "That is too long. Shorten your text and try again.",
    errorDailyLimit: "You've reached today's limit. Everything is saved, and you can continue tomorrow.",
    errorConversationLimit: "This conversation has become very long. Look at your analysis, or start a new conversation.",
    errorEnded: "This conversation was closed because you started a new one. Reload the page.",
    errorBusy: "The guide is busy right now. Your message is saved. Try again in a moment.",
    errorConnection: "The connection dropped. Check your internet and try again.",
    errorContactDetails: "Leave out email addresses and phone numbers. They never go into your analysis.",
    errorNothingToShare: "There is no analysis to share yet. Untick the box, or send your request after the analysis.",
    errorDeliveryFailed: "Your request couldn't be sent. Please try again later.",
    errorFailed:
      "Something went wrong on our side. Try again. If it keeps happening, book a conversation with an adviser with the button at the top.",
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
