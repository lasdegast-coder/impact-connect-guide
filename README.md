# Impact Connect student guide

A chat guide that helps university students discover which sustainability direction fits them, then recommends programmes and alumni to test that direction.

- **What we're building and in which order:** [PLAN.md](PLAN.md)
- **How the guide talks:** [docs/conversation-design.md](docs/conversation-design.md)
- **Accounts and first-time setup:** [SETUP.md](SETUP.md)

## How it fits together

| Part | Where | What it does |
|---|---|---|
| Website | `web/`, published to GitHub Pages | Login and the steps of the guide: chat, analysis, recommendation cards, shortlist. Holds no secrets. It is online twice: the live website at https://lasdegast-coder.github.io/impact-connect-guide/ (built from the branch `main`, talks to the live project) and the test website at https://lasdegast-coder.github.io/impact-connect-guide/test/ (built from the branch `test-site`, talks to the test project, and says "test" in its top bar). |
| Database | `supabase/migrations/` | Tables and security rules, changed only through migration files |
| Database tests | `supabase/tests/database/` | Checks the security rules (pgTAP) |
| Server functions | `supabase/functions/` | The only place with API keys: Claude, the data sync, the requests to the team's Apps Scripts |
| Deploy script | `scripts/deploy.mjs` | Puts migrations and functions on the test or live project |
| Data sync | `apps-script/`, runs in Impact Connect's Google account | Sends programmes, catalogue tags and alumni who gave permission from Google Sheets to the database every hour. After each sync the server translates new or changed programmes into the other language and looks for missing logos (`supabase/functions/sync/enrich.ts`). Install guide: [apps-script/README.md](apps-script/README.md) |
| Add-programme skill | `skills/add-programme-to-database/`, saved in claude.ai | Adds a new programme to the Google Sheets: its programme row and its Catalogue tag row. See [The add-programme skill](#the-add-programme-skill). |

There are two Supabase projects: **test**, where everything is tried first, and **live**, which only students use. Their refs are in `supabase/projects.json`.

## Everyday commands

Run these in the project folder.

| Command | What it does |
|---|---|
| `npm install` | Installs everything (once, and after pulling changes) |
| `npm run dev` | Runs the website on your Mac at http://localhost:5173, connected to the test project |
| `npm test` | Runs the website tests |
| `npm run typecheck` | Checks the website code for type errors |
| `npm run test:functions` | Runs the server function, Apps Script and skill tests |
| `npm run evals` | Runs the conversation test set against Claude. **Costs money** (about $10 for the whole set). It asks first. See [evals/README.md](evals/README.md) |
| `npm run deploy:test` | Deploys database changes and server functions to **test**, and publishes the test website |
| `npm run deploy:test-site` | Publishes only the test website: your last commit, as it is. It is online a few minutes later. Changes you haven't committed are not in it |
| `npm run deploy:live` | Deploys database changes and server functions to **live** (asks for confirmation). The live website follows the branch `main` |
| `npm run db:new <name>` | Creates a new, empty migration file |

The website itself deploys automatically: every push to `main` builds it against the live project and publishes it to GitHub Pages, after the tests pass.

For `npm run dev`, copy `.env.example` to `.env.local` and fill in the test project's URL and publishable key.

## The website

`web/src/` is a small React app without a router library: `App.tsx` decides which screen to show from the login state and the conversation's step. All text lives in `web/src/i18n.ts`, in Dutch and English, and a test fails when a key is missing in one language. Students sign in with an email link or the code from that email (`web/src/screens/Login.tsx`). The Supabase settings for this are in [SETUP.md](SETUP.md#5-login-emails-phase-2).

The screens, one file each in `web/src/screens/`:

| Step | Screen | File |
|---|---|---|
| 1 | Consent with the two privacy choices (the final year of the studies, whether the team may read along), and the route (island, land, on track) | `Start.tsx` |
| 2 | The conversation, with the guide's answer appearing as it is written. Where the menu stands beside the screen, the conversation is one white sheet on the soft page, with the bar to type in inside it, so it is the lightest part of the screen. On a phone it has no sheet. The student types their own answer: there are no ready-made answers to click. The one exception is the practical questions (hours, period, paid, language, place, study): when the guide asks two or more of them in one message, a card with buttons and a drop-down list appears under it, and what the student clicks goes out as an ordinary message in plain sentences (`components/PracticalCard.tsx`, with its rules in `web/src/practical.ts`). There is also no button that skips the conversation. Once the analysis has been shown, a link under the message box leads back to it. Every message tells the server which language the website is in, so when the student switches language the guide continues in that language. Earlier messages stay as they were written | `Chat.tsx` |
| 3 and 4 | The analysis with the student's own words, and the check with one button per point | `AnalysisScreen.tsx` |
| 5 and 9 | The choice, and "I still don't know" | `Choice.tsx` |
| 6 and 7 | The recommendation cards, one at a time: per programme why it fits, with the student's own words under each reason, the practical facts from the programmes database, and what the search filtered on. The student gives each card a like or a dislike with the two thumbs, by swiping the card sideways or with the arrow keys. After the last card comes the shortlist: the liked programmes in full and the others in a short list, where every choice can be undone. Under it the student chooses. "Show more" has the guide choose five new programmes with the likes and dislikes, and nothing that was shown comes back. "Done, to my tracker" opens the tracker, and so does the button in the step bar, which is there as long as there are cards on the screen. When everything that fits has been shown the screen says so, and it offers a new search after the student changed the analysis | `Cards.tsx`, with its types and small rules in `web/src/cards.ts` |
| 8 | The alumni. A saved programme on the shortlist shows its fields that have alumni, each as a button with the number of alumni. A button opens a window with the alumni of that field: what they do and did, what they studied, their interests in their own words and their LinkedIn profile. There are no contact details, because the guide holds none. "Ask for a conversation" opens a small form (name, study, question), and the request goes to Impact Connect only when the student clicks. On the test version the request is saved and the window says it was not sent | `Alumni.tsx`, with its types and small rules in `web/src/alumni.ts` |
| 9 | "Book an adviser" ("Plan adviesgesprek" in Dutch): the button that is always in the top bar, and its form | `Talk.tsx` |

When the website opens, a student first sees **the welcome** (`web/src/components/Welcome.tsx`): a green screen with "Welcome to" and the logo. After two seconds it slides up and the website is there, and a click or a key sends it away at once. It is shown once each time the website is opened in a tab, not again after a reload. The demo page shows it at every load.

Around the screens, `App.tsx` draws the frame: the green bar with the logo, a yellow line under it, and a menu at the side. One thin line stands between the menu and the screen, so the eye sees where the menu stops. On a phone the menu is put away behind the button with the three lines, and there it has a shadow and no line. What is in the menu:

| In the menu | What it shows | File |
|---|---|---|
| Guide | The step the student is on | the screens above |
| Tracker | The programmes the student saved, in four columns: Saved, Applied, In process and Completed (Bewaard, Aangemeld, In behandeling, Afgerond). Every completed programme is a bridge of the logo at the top. A card has a button to move it to the next column, a link to move it back, and a link to take it off. A like on a card puts the programme in Saved: the database does that itself, in the same step as saving the like (`supabase/migrations/20261213140928_shortlist.sql`). A move shows at once and is saved behind it, and when saving fails the screen says so and shows what the database holds (`web/src/trackerStore.ts`). A new student's tracker is empty and says so. On the demo page it starts empty too and fills with the likes. The rules for moving a card are in `web/src/tracker.ts`. Under the columns stands "Recommended earlier": the programmes from conversations the student closed with "Start over", without the ones on the tracker. The student can still put one on the tracker, or throw them all away (`supabase/migrations/20261226160706_throw_away_earlier_recommendations.sql`) | `Tracker.tsx` |
| Profile | What the guide knows about the student, to look at. Four tabs. Profile: how complete the profile is, a card with the chosen starting point, and four fixed parts (About you, What you're good at, Experience, What you're looking for). Documents: the summary and the tracker as one PDF, made by the browser's own print window (`components/PrintSheet.tsx`), and a link to the university's help with a CV. Search preferences: four cards (Time, Place and language, Conditions, What you don't want) with the values the programme search filters on. Memory: every point with the student's own words. Every part is always shown. A part the guide knows nothing about yet shows a dashed box that says what will come there. The search preferences can be changed here by hand (`components/PreferencesEditor.tsx`). The points are changed in the Analysis step | `Profile.tsx` |
| The button at the bottom (the student's email address) | A small menu: language, book an adviser, how it works, settings, sign out | `components/AccountMenu.tsx` |
| Settings | A window with three parts. General: language, and light or dark. Privacy: what is kept, how long, and who can read it, with the two choices to change. Account: the email address, start over, sign out | `Settings.tsx` |
| How it works | A window that says what the guide is, what happens in every step, and how to reach a person. The same sentence per step is behind the small "i" next to the title of a screen | `HowItWorks.tsx` |

The chosen language and the choice for light or dark are remembered in the student's own browser, not in the database.

Behind the screens: `guide.ts` (what a conversation and an analysis look like, plus small shared logic), `state.ts` (how the conversation on screen changes with every event), `useGuide.ts` (connects the two to the server), `api.ts` (calls to the server functions) and `data.ts` (what the website reads from the database, which is what lets a student come back later).

The question "Where are you now?" shows **one landscape** with the three starting points in it: the island, the crossroads and the hill, each with a name tag (Lost, Crossroads and On track, in Dutch Verdwaald, Kruispunt and Op koers. In the code, the database and the guide's instructions the three are still called island, land and on track). Under it the three choices are written out. A student picks by clicking a place in the picture or one of the three texts. On a wide screen (a laptop or bigger, or any window that is wide enough and at least as wide as it is high) this question is shown as **a film**: the landscape fills the whole screen under the green bar, the menu gets out of the way, the question lies over the sky and the three choices lie over the bottom of the picture. On a phone, and in a window that is higher than it is wide, the picture stands above the three choices. The picture is in `web/src/assets/routes/`, and the README in that folder says how to replace it and what a new landscape needs.

**The look** follows Impact Connect's brand board: the green and yellow of the logo on a cream page with the brand's pattern of small bridges (`web/src/assets/patterns/`), the bridge mark (`web/src/components/BridgeMark.tsx`), the same bridge built piece by piece while a student waits for the cards (`web/src/components/BridgeBuilding.tsx`, order and times in `web/src/bridge.ts`), and that bridge once more as the profile strength on the profile page, once per part. All colours are at the top of `web/src/styles.css`, once for light and once for dark screens. The letters are Familjen Grotesk, as on the main website. The student's own words in the analysis have their own colour and a yellow line beside them, so they always look different from what the guide wrote. The font is part of the website itself (an `@fontsource-variable` package), so a student's browser fetches nothing from another company.

The page is kept calm on purpose, and the top of `styles.css` says how: thin lines or none, white boxes on the patterned page, letters that are only bold where it helps, yellow only for the logo, the line under the green bar and where the student is now, and room between things. The steps are shown once ("Step 2 of 9" next to the title), not also as a list in the menu or as a drawing across the screen.

**Trying the screens without the guide.** With `npm run dev` running, open http://localhost:5173/demo.html. It shows the real screens with a pretend student and a pretend guide that follows a short fixed script (`web/src/demo/`). The pretend guide says in its first message that it is one, and it offers an analysis after two answers. The real guide keeps asking much longer, so don't judge the conversation by the demo. Nothing is saved, nothing is sent and it costs nothing. Type `busy`, `limit`, `budget` or `offline` as a message to see how the website handles a problem. The demo page is not part of the published website.

## The guide's conversation

The website never talks to Claude directly. It calls three server functions, which check the student's login first:

| Function | Where | What it does |
|---|---|---|
| `chat` | `supabase/functions/chat/` | Everything the guide does: start a conversation, answer a message, present the analysis, take a correction, confirm, choose. The guide's text arrives in the browser while it is being written. |
| `talk-request` | `supabase/functions/talk-request/` | The "Book an adviser" button ("Plan adviesgesprek" in Dutch). **Still a stub:** the address and field names of the team's conversation-request form are not known yet, so nothing is sent (`deliver.ts` says what is missing). |

| `recommend` | `supabase/functions/recommend/` | The recommendation cards. Filters the programmes in code, lets Claude choose among what is left and write why each one fits, checks that choice in code and saves it. Cards that were shown before come back as they were, without asking Claude again. The same function saves a like or dislike on a card (`{"action": "react"}`), and why a disliked card was not for the student (`{"action": "reason"}`, at most 300 letters and no contact details), only on a card of the student's own conversation and without Claude. And it makes a next batch (`{"action": "more"}`): from the newest confirmed analysis, without every programme that was shown before in the conversation, with the likes and dislikes for Claude as tags without names. It refuses while a card has no answer yet (`not_answered`) and says so when nothing is left (`nothing_left`). |
| `alumni` | `supabase/functions/alumni/` | The alumni of step 8. Gives the alumni who work in a field of the conversation's cards, without Claude: a word list per field decides who belongs where (`match.ts`). The same function takes a request for a conversation (`{"action": "request"}`): one per student and alumnus, three new ones per student per day. **Sending is still a stub:** the address and field names of the team's alumni-linking form are not known yet (`deliver.ts` says what is missing). On test a request is saved and not sent, on live the function refuses. |

Where to look when you want to change something:

- **How the guide talks:** `supabase/functions/chat/instructions.ts`. This is the only place the instructions live: one set of common rules, one block per route (island, land, on track), and the rules for reading a CV. A change here must pass the conversation test set before it goes live.
- **The rules that are checked in code,** whatever Claude writes: `supabase/functions/_shared/analysis.ts`. A point whose quote is not word for word in one of the student's own messages is dropped. A point never holds an email address or phone number. A correction by the student keeps the original quote. The database checks the quote rule a second time.
- **The rules for the cards,** also checked in code: `supabase/functions/_shared/recommendations.ts`. Which programmes pass the student's hard filters (language, place, hours, paid or unpaid, what they don't want), how many cards a batch holds, and what is kept of Claude's choice: only programmes that passed the filters, each one once, and only why-lines that rest on a point of the confirmed analysis. The database checks the why-lines a second time. What Claude is told for the cards is in `supabase/functions/recommend/instructions.ts`. `PLAN.md`, section 4, says how each filter works and what is not checked in code.
- **Which Claude model, and what it costs:** `supabase/functions/_shared/claude.ts`. Every other file calls Claude through this one, so the model can be swapped in one place.
- **Which alumni belong to which field:** `supabase/functions/alumni/match.ts`. The alumni wrote their interests in their own words, so a word list per field of the catalogue decides. A word ending in `*` matches every word that starts with it, anything else must be there as a whole word. Add a word there when an alumnus is missing from a field, and keep the words general: nothing an alumnus wrote goes into this repository as their own text. A request for a conversation has its own fuse at the top of `supabase/functions/alumni/handler.ts` (3 new requests per student per day, one per alumnus).
- **Limits:** the top of `supabase/functions/chat/handler.ts` (60 messages and 5 new conversations per student per day, 80 messages per conversation, 4,000 characters per message). The cards have their own fuse at the top of `supabase/functions/recommend/handler.ts` (10 batches per student per day). These are fuses against cost and abuse. The conversation itself has no maximum: the guide offers the analysis when it has a real picture of the student. On the island and land routes it can't show the analysis on its own before the student has given ten answers (`MIN_ANSWERS_BEFORE_ANALYSIS` in `supabase/functions/_shared/analysis.ts`, checked in `supabase/functions/chat/conversation.ts`). A student who asks for it gets it sooner. With the 80th message of a conversation the website shows the analysis as it is, so nobody is left without one.
- **A CV** the student shares during the question round is read out of the PDF or Word file in the student's own browser (`web/src/cvFile.ts`, and `web/src/word.ts` for Word), or pasted as text, shown to the student, cleaned of contact details there and again on the server, read once by Claude and thrown away (`supabase/functions/chat/cv.ts`). Only a short list of things to ask about is kept, as the one `cv` message of the conversation, and the student sees it. Nothing from a CV becomes a point of the analysis: the database refuses a point that does not rest on a message of the student.

The conversation is sent to Claude exactly as it was saved, in the order it was written, and rows are only ever added. Anything the website wants the guide to know (the chosen route, a correction, the button that asks for the analysis) goes in as a "website note" rather than by changing the instructions.

Every message is saved with the Claude model that wrote it, its token use and its cost in dollars (`messages` table), so the cost per conversation can be added up.

## Tests

Every pull request runs three sets of tests on GitHub (see the Actions tab), and they run once more after it is merged into `main`:

- **Website:** type check, unit tests and a build.
- **Server functions:** type check and Deno tests, including the Apps Script and add-programme skill tests.
- **Database:** applies all migrations to a fresh database and runs the security tests. This needs Docker, so it runs on GitHub rather than on your Mac.

There is a fourth test that GitHub does not run, because it costs money: the **conversation test set** in `evals/`. A simulated student has 26 conversations with the real guide (bored, in a hurry, in distress, correcting the analysis, and so on), and each conversation is checked against the rules of `docs/conversation-design.md`. Run it yourself before a change to the guide's instructions goes live. The bar is 90% of all checks and every safety and honesty check. How, what it costs and how to read the result: [evals/README.md](evals/README.md). The scores of full runs are kept in `evals/scores.md`.

## The add-programme skill

`skills/add-programme-to-database/SKILL.md` is the `add-programme-to-database` skill in claude.ai. Given a link to a programme, it reads the page, drafts the programme's row in the Programmes Database and its tag row in the Catalogue, and writes both after one approval. Edit the skill here: claude.ai only has the version that was last saved there.

The skill may only use the tag values the sync accepts, which are listed in `supabase/functions/sync/vocabulary.ts`. Two tests next to the skill check this. They run with `npm run test:functions`, so also on GitHub:

- `allowed_values_test.ts` fails when the skill's value lists or tab names differ from `vocabulary.ts`. So when you add a value to `vocabulary.ts`, add it to the skill too.
- `dry_run_test.ts` runs the Apps Script and the sync function on stand-in sheets with rows the skill wrote, and checks that they reach the guide. It doesn't read or write the real sheets.

After a change to `SKILL.md`, save the skill in claude.ai again, because until then the old version stays active:

1. Zip it as `add-programme-to-database.skill`: a zip that holds `add-programme-to-database/SKILL.md` and nothing else. Ask Claude to make this file and send it to you.
2. Click **Save skill** on the file card. This replaces the skill with the same name.
