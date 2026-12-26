# MVP build plan: Impact Connect student guide

A chat guide that helps students discover which sustainability direction fits them, then recommends **programmes and alumni** to test that direction. Built by Impact Connect with Claude Code.

**Approach: a good build, not a fast one.** Every phase ends when its "done when" checks pass, not on a date. Once live, running it takes about 2 hours a week (section 7).

**Revised on 10 December 2026** after the team's document "Hey Lyra - wel en niet nice" (Valentijn's observations from testing another career tool, plus a nine-step plan for our conversation). The foundation (phases 0 and 1) didn't change. Sections 1, 3 and 4 and phases 2 to 5 now follow the nine steps. The points where the team still has to decide are in section 10, and the plan assumes the recommendation given there.

**Revised on 21 December 2026** after the team's first own test round on the test website (three testers, their notes stay in the team's own folder and not in this repository). Built that day, on the maintainer's computer only until it is deployed to test:

- **The website shows five steps instead of nine**: start, question round, analysis, recommendations, talk to an adviser. Reading the analysis, changing a point and confirming are one screen. "This is right, show my recommendations" confirms and leads straight to the programmes. "This doesn't feel complete yet" offers to talk on with the guide or to book an adviser. The screen in between only shows when the guide reacted to a change. The server still counts nine steps and did not change.
- The analysis is shorter on the screen: two points next to each other on a wide screen, and the points about time and the practical points are one block that opens on a click. Its title line says the values the search filters on.
- Small things: the green bar stays in view while scrolling, the guide's closing question is bold, "the guide is writing" became "let me think" with the logo's bridge moving, "Start over" is in the menu, the empty stages of the tracker name the button that fills them, and on the shortlist "View the programme" and "Not for me after all" stand next to each other.
- **Two changes to the guide's instructions**, which have to pass the conversation test set before they go live: a point says what the quote shows instead of repeating it, and around the middle of the question round the guide says once, unasked, what it has and what it still wants to know. The sentence about correcting "on the next screen" now says "right there". The guide is also told that the website has five steps, and what the bachelor's programmes GSS and NWI of Utrecht University are (their tracks and projects, as the university's own pages describe them on 21 December 2026), so it understands a student who names them. It is told never to assume anything about a student from their programme.
- Still open from that round, for the team: asking permission before the team reads a conversation instead of only telling, the name "guide", a mascot, programme logos, descriptions in the student's language, and how long a conversation is kept. What was still to build from that round is in the next point but one. Decided by the maintainer later on 21 December 2026, see the next point.
- Decided by the maintainer on 21 December 2026, the points of that round that needed a choice. The order in which they are built is in the last sub-point. Stages 1 to 4 are built, the rest not yet.
  - **Reading along.** The team only reads a conversation when the student said yes. A tick box at the start, off unless the student ticks it, changeable in the profile. Checked in the database, not only on the screen. A photo of someone from the team can stand next to it. The text goes past the team's privacy person first.
  - **How long things are kept.** Until the end of the student's studies. The website asks once which year the student expects to finish, changeable in the profile, and deletes everything of that student automatically after it. Proposal for who gives no year or doesn't study: 12 months after their last visit.
  - **Logging in.** The email holds only a code, no link. A link can be used up by a mail scanner before the student clicks, and opens in another tab or browser. The maintainer pastes the new text into Supabase (`SETUP.md`, section 5).
  - **Speaking.** After the first pilot (decision 8 stays as it is).
  - **Descriptions in the student's language.** Translated once by Claude when the sheet is synced, kept next to the original, and marked "translated automatically" on the card with the original one click away. The sheet stays as it is.
  - **Logos.** Fetched automatically from each programme's website when the sheet is synced, and kept by us, so a student's browser contacts no other sites. A column in the sheet can replace one.
  - **Who can join.** A column "who can join" in the Catalogue (anyone, students only, bachelor only, master only, also after graduating). Claude (the assistant building this) fills in a proposal per programme from its description, the team checks it, and then it becomes a hard filter in code. The Apps Script has to be pasted in again for the new column.
  - **How many students saved a programme.** Shown on the card from five students on, so nobody can be recognised. Built now, so it appears by itself.
  - **The name.** The guide is called Impact Connect. It stays clear everywhere that it is an AI and not a person. This changes the guide's instructions, so it has to pass the conversation test set.
  - **A face.** For now the bridge from the logo, taken from the logo file in the team's Drive, next to the guide's messages, a warmer line while it writes, and a bridge in the tracker for every programme a student finishes. A real mascot is designed by someone from the team later.
  - **CV.** A CV becomes a source of questions. The student can choose a PDF. It is read once and never stored, contact details are taken out before Claude sees it, and the guide only uses it to ask about what is in it. So every quote in the analysis still comes from the conversation. This changes a rule in `CLAUDE.md` (the website asks for no CV) and the privacy text, and the guide's instructions, so it has to pass the conversation test set.
  - **The website.** The guide gets its own address under the team's domain (for example gids.impactconnectutrecht.com), and the team's website gets a button to it. Whoever manages the domain sets one DNS record.
  - Order of building: (1) the code in the login email, the name and the bridge, (2) asking before reading along and deleting after the studies, (3) who can join, the translations and the logos, which all change the sync, (4) the counts, (5) the CV, (6) the address, as soon as the DNS record is there. Speaking comes after the pilot.
  - *Stage 1, built on 21 December 2026.* The login email holds only a code (`supabase/templates/magic_link.html`, pasted into Supabase for both "Magic link" and "Confirm signup"). The website and the guide's instructions say Impact Connect where they said "the guide", and the guide is told it has no name of its own and is never one of the team's people. The bridge follows the logo file exactly now (`LOGO` in `web/src/bridge.ts`, measured on the logo in the team's Drive), in the header, the profile and the waiting screen, and it stands as a face in a green circle next to every message of the AI, moving while the AI thinks. When the money for Claude is used up, a student reads that, with the adviser button, instead of "it is very busy" (`out_of_budget` in `supabase/functions/_shared/claude.ts`). The bridge in the tracker for every programme a student finishes needed a choice, because the tracker had three stages and none of them was "finished" (decided on 12 December 2026). The maintainer chose the same day to add a fourth stage, finished (Afgerond), see the tracker in section 1. The guide's instructions changed, so the test set has to pass before this goes live.
  - *Stage 2, built on 21 December 2026.* Asked the same day: without a yes, the team sees no words of the student (no messages, summary, cards with their why-lines and reasons, or search filters), only the numbers (that the student exists, their conversations and step, the tracker), and the requests the student sends themself. The data of a student with a final year goes on 1 September of the year after it (the maintainer chose that over 1 January). A button to delete everything at once is not there yet. Built: `supabase/migrations/20261221165314_privacy_choices.sql` adds `team_may_read` (off for everyone, also for those who agreed before), `study_end_year` and `last_seen_at` to the students, lets staff read messages, analyses, cards and batches only after the student's yes, and deletes the expired students every night at 02:30 with pg_cron (`public.delete_expired_students()`, staff accounts never). The website asks both on the start screen and shows them in Settings, under Privacy (`web/src/privacy.ts`). In the Supabase dashboard the team can see every table, so the team agrees to read transcripts there only through the view `public.readable_transcripts`, which holds only the students who said yes. Next to the tick box stands a small photo of someone from the team, chosen by the maintainer from the team's photo folder in Drive (`web/src/assets/team/team-member.jpg`, cropped and without camera data). Still to do: the texts past the team's privacy person. The guide's instructions changed, so the test set has to pass before this goes live.
  - *Stage 3, built on 21 December 2026.* All three come with the hourly sync (`supabase/migrations/20261221171512_who_can_join_translations_logos.sql`).
    - **Who can join.** Two new Catalogue columns: "Who can join" (Anyone, Students only, Bachelor students only, Master students only, Students and recent graduates) and "Who can join checked", a tick box. Asked the same day: a value only counts once the team ticked it, row by row, so the team checks each proposal. Then it is a hard filter in code (`studyRulesOut` in `supabase/functions/_shared/recommendations.ts`): a bachelor student gets nothing for master students only, a master student nothing for bachelor students only, and someone who doesn't study nothing for students only. "Students and recent graduates" leaves nobody out, because someone who doesn't study may have just graduated. A student who didn't say whether they study is never filtered on it. A wrong value with a tick is a note in the sync report, and the report says how many proposals still wait for a tick. Claude wrote a proposal for every programme from its description. The add-programme skill proposes one for a new programme and leaves the tick to the team.
    - **Translations.** After every sync, the server has Claude translate the free text of each new or changed programme into the other language (`supabase/functions/sync/translate.ts`): the description, one-liner, good fit for, duration, location, costs and sign-up details, topics and skills. Asked the same day: all free text, never the name of the programme or its organisation. A translation is kept only when it has exactly the parts of the original (checked in code), in `public.programme_translations` with a fingerprint of the original, so a change in the sheet means a new translation. The card shows it to a student who reads that language, with "Translated automatically" and "Show the original". The first sync after a deploy translates for a few hours, about 2 dollars for all 154 programmes (measured on test: 73 programmes for 0.93 dollar), and after that only what changes.
    - **Logos.** After every sync, the server opens each programme's website once, takes the best icon the site gives itself (never SVG, at least 32 pixels, at most 300 KB) and keeps a copy in the public storage bucket "logos" (`supabase/functions/sync/logos.ts`). A student's browser only loads that copy. An optional Catalogue column "Logo URL" replaces it. A site without a usable icon is tried again after a month, a found logo is refreshed after half a year. The card and the tracker show the logo on a white tile, or the first letter of the name when there is none.
    - **Logos, after the first sync on test** (same day). 128 of the 149 websites gave a logo. Two were white on a see-through background and looked like an empty tile, and three websites that work from a laptop did not answer the server. Two rules were added (`supabase/functions/sync/visibility.ts` and `logos.ts`, migration `20261221194705_recheck_logos.sql`, which also has every logo looked at again). (1) A logo of which fewer than 2 in 100 pixels stand out on white is refused, and the search goes on to the next icon. PNG and ICO are checked, which is nearly every logo. On the 128 real logos the lowest that was not white had 10 in 100. (2) A website page that does not answer in time, or gives a server error, is tried again after a day, and the card keeps the logo it had until then (`unreachable` in `public.programme_logos`). A day and not an hour, because one website gave a connection error every time. "Not found" or "forbidden" still waits a month. The server also waits 12 seconds for a page instead of 6, because a test from a laptop saw one page take 15 seconds once and 1 second the next time. The other 18 websites give no usable icon at all, and for those the team can fill in "Logo URL".
    - The translations and logos run after the sync has answered, with a time limit, because the Apps Script waits at most a minute. What is left is done at the next hourly sync. Only counts go to the log. The Apps Script has to be pasted in again for the new columns, after the sync function is deployed.
  - *Stage 4, built on 26 December 2026.* Under the name of the organisation a card says "Bewaard door 12 studenten" or "Saved by 12 students", only when five students or more have the programme on their tracker. Every stage of the tracker counts, and taking a programme off the tracker takes the student out of the count. The team's own accounts never count. The number comes from the database function `public.programme_save_counts()` (`supabase/migrations/20261226121805_save_counts.sql`), which gives no number under five and which only the recommend function may call, so no browser can ask how many students saved a programme. The recommend function and the website check the five again (`SAVED_BY_MINIMUM`). The number is looked up each time the cards are shown, so it stays current. When it can't be read, the cards come without it. On test no programme had five students yet on 26 December 2026 (the most was three), so the line shows on the demo page only for now.
- Decided by the maintainer on 21 December 2026, and built the same day. (1) Students read "samenvatting" and "summary" where the website and the guide said "analyse" and "analysis": that word sounded like a case being studied. The code, the database and these documents keep the word analysis. (2) A student who writes long answers can get the analysis after six answers instead of ten: once their answers together are 2,000 letters or more (`MIN_ANSWERS_WHEN_LONG` and `LONG_ANSWERS_LENGTH` in `supabase/functions/_shared/analysis.ts`, checked in code). (3) The alumni also show in the deck: the label with a programme's field opens the alumni who work in that field, with how many there are, before the student saved anything. (4) The page carries the brand's own pattern of small bridges, cream in light and ink in dark. The tiles in `web/src/assets/patterns/` are one small piece cut from the team's pattern pictures.
- The look after that round, also 21 December 2026: the five steps on the start screen are coloured cards in a row, as on the main website. The profile strength is the logo's bridge, once per part. The shortlist shows two programmes next to each other on a wide screen. A programme's name leads to its website. The student's own words are no longer set in another font: they have their own colour and a yellow line beside them. Asked for by the maintainer the same day: the link "I would like to talk to a person" stands under every screen and opens the same window as the adviser button at the top. The explanation of the steps before the student starts is on the start screen.
- Built after that round, on 21 December 2026: the student can change the search preferences by hand (hours a week, language, place, and paid only), on the analysis screen and on the profile page. It is a new version of the analysis with the same points (`preferences` in `supabase/functions/chat/handler.ts`). These four values are the student's own choices, set on the website, so they need no quote, and they replace what the guide took from the conversation. The step stays where it is and a confirmed analysis stays confirmed. The guide gets a note that the student set them and is asked to leave them alone. That last part is an instruction and is not enforced in code: if the student talks on and the guide records a different value, the guide's value wins.
- Built later on 21 December 2026, the rest of that round that needed no choice. On the test project since the same day.
  - The conversation screen is wider, and the Documents tab of the profile links to Utrecht University's page on writing a CV. The website still asks for no CV.
  - Period, study, and whether the student is a bachelor or master student or doesn't study (`study_stage`) are in the search preferences, set by hand or recorded by the guide with a quote. A student who doesn't study gets no minors or exchanges, because those need a place at a university. That is a hard filter in code (`NEEDS_ENROLMENT` in `supabase/functions/_shared/recommendations.ts`). **A full level filter needs a column in the Catalogue that says who can join** (for example: any student, bachelor only, master only, also after graduating), filled in by the team. *Built on 21 December 2026, see stage 3 above.* The Catalogue only has an experience level from 1 to 3. That says how much experience helps, not who may join, so it stays a soft rule for Claude.
  - A card has "More about this programme", folded away: who it is good for, the level, what you do, the topics, what you learn and how to sign up. All of it comes from the Catalogue, in the language the team wrote it in.
  - The student can say why a programme was "Not for me": four quick answers or their own words. The reason is saved on the card (`dislike_reason`, migration `20261221145622_dislike_reasons.sql`, at most 300 letters, never contact details, only on a dislike, checked in code and in the database). The next batch gives it to Claude next to what the disliked programme was like, still without its name. It never goes into a why-line.
  - Changed the same evening, as the team proposed: the question comes at "Show more", for all programmes of that batch put aside without a reason at once, and not after every "Not for me". It is asked once. Leaving a box empty is fine, and "Search further" goes on. In the "Not for me" list a reason can be given, changed or taken away at any time.
  - In the deck every field of a programme that has alumni opens them, not only the main field. The other fields have a lighter label. Before, they only showed on the shortlist.
  - On the analysis screen the points of one category stand next to each other, to swipe through, with 2/5 in the corner and arrows for a mouse.
  - The step bar stays in view under the green bar. On the recommendations it leads back to the summary, and on a confirmed summary on to the recommendations.
  - More motivation: the guide's first message says why the conversation is there, the message with the summary ends with one sentence that looks ahead to the programmes, the cards open with "Now on to what you can do with it", and the tracker has an encouraging line with one small step for this week. **These are changes to the instructions of the guide and of the recommend function, so they have to pass the conversation test set before they go live.**
- Open, for later: on 21 December 2026 the picture on the route choice screen did not show on the maintainer's Mac on the local website, only the colours that lie under it while it loads. The cause is not found. The picture files and the style rules are in order locally and on the test website, and the picture does show on the demo page in the Claude app's own browser, also after "Start over". Not checked: the real guide while signed in, and the maintainer's own browser.

Related documents:
- `docs/conversation-design.md`: how the guide talks (the basis for its instructions)
- `research/jack-observations.md`: what we learned from testing Jack & Jill (private notes, kept out of the repository)
- Google Doc "Hey Lyra - wel en niet nice" (in the team's Drive): the team's nine-step plan and observations
- Google Sheet "Programmes Catalogue for Matching Platform": tags for all 139 programmes

---

## 1. What the first version does

The student goes through nine steps. Since 21 December 2026 the website shows them as five (steps 3 to 5 are one screen, and so are steps 6 to 8). The numbers in this plan are the nine of the server. The guide talks in steps 2 to 4. The other steps are screens with buttons and cards. Step 9 is reachable at every moment through a fixed button.

1. **Start.** One screen says what happens with the answers and that the team can read conversations, and the student agrees. Then the student chooses a route:
   - **Island (eiland, on the website this one is called Lost, in Dutch Verdwaald):** "I don't know what I want yet. My interests are unclear or too broad."
   - **Land (on the website this one is called Crossroads, in Dutch Kruispunt):** "I roughly know what I want. Show me which paths exist in my field."
   - **On track (op koers):** "I know what I'm looking for. Take me to the programmes."
   The start screen does not ask for experience or a CV. The guide asks about experience in the conversation (decision 2 in section 10).
2. **Question round**, different per route. Island: explore who the student is (what do you enjoy, what gives you energy, what are you good at, what have you done). Land: also start with who the student is, then narrow down (which sectors, which not, paid / volunteering / summer school, how much time next to study). On track: a short confirmation of interests and constraints, then straight to step 3. The guide asks one question at a time and follows up on earlier answers, as in the team's live conversations. There is no fixed number of questions: when the guide knows enough it offers the analysis, and the student chooses to see it or to tell more first (section 4).
3. **Analysis.** The guide summarises what the student said: interests, strengths, what gives energy, preferred sectors, type of opportunity, time, and what the student doesn't want. **Every point carries a literal quote** from the conversation, so the student sees that the analysis is built on their own words.
4. **Check.** Each point has one button: *"I said this, but I don't agree."* The student rewrites the point in their own words and the analysis updates at once. Nothing else to click: agreeing is the default. The flow continues only after the student confirms the analysis.
5. **Choice.** *Show my recommendations* (step 6) or *I still don't know where I stand* (step 9).
6. **Top 5.** Five programmes from the database that fit the confirmed analysis best, each on a card: name, organisation, type, sector, time, deadline, what it is, and a few sentences on why it fits, pointing at the analysis. Each card has **like** and **dislike**. A like adds the programme to the student's **shortlist**.
7. **More or done.** *Nothing for me / show more alternatives* gives five new cards, chosen with the likes and dislikes. Dislikes never return. *I'm satisfied* continues with the shortlist.
8. **Deepen.** Each saved programme on the shortlist shows its fields as buttons with a name and the number of alumni (no drawn icons: the name says more than a picture would, and a field without alumni gets no button). Choosing one shows **alumni who work in that field** (only those who gave permission, never contact details), with their LinkedIn link and a button to request a conversation through Impact Connect's existing alumni-linking flow. Each card also links to the programme itself.
9. **Talk to a person.** A button that is always visible: *I want a conversation with a person.* It requests a conversation with someone from Impact Connect through the existing conversation-request flow. With the student's consent, that person receives the confirmed analysis, so the conversation doesn't start from zero.

Also in the first version:
- Login with an email link (no password). Students can come back anytime: their analysis and shortlist are kept, and they can ask for more cards.
- Dutch and English.
- **Tracker.** The shortlist is shown as a tracker with three stages: saved, applied and in process (in Dutch, as a first proposal: Bewaard, Aangemeld, In behandeling). A like puts a programme in saved. The student moves it along by hand, because applying happens on the programme's own website and the guide can't see that. There are no other stages, and a student can take a programme off the tracker. The tracker has its own place in the menu at the side, between Guide and Profile. Decided on 12 December 2026, after looking at the tracker of Jack & Jill. *Changed on 21 December 2026:* a fourth stage, finished (Afgerond), for a programme the student completed. Every finished programme is a bridge of the logo at the top of the tracker, and the bridges stand next to each other on shared piers, so the bridge grows with each one. Before the first, one soft bridge says what is coming. A finished programme stays when the like on its card is taken back, like an applied one (`supabase/migrations/20261221163741_tracker_finished.sql`).
- Download the analysis and shortlist as PDF, and download or delete all their data.
- **Staff view:** read full conversations (pilot phase), see what gets recommended and liked most, see the requests. Built with summaries and flags so it fits in about 2 hours a week (section 7).

**Not in the first version**
- Companies found by live search (Exa, Deepline): decision 1 in section 10
- A live voice conversation like Jack's. Speaking into the chat with a button does come, right after phase 2 (phase 2b, and decision 8 in section 10)
- Deadline reminders or weekly digests by email to students, automatic new matches
- Personal events via WhatsApp: a monthly selection of events in a 1-on-1 chat, offered after "I'm satisfied" and on the profile page. Planned in `docs/personal-events-plan.md` (approved on 21 December 2026, nothing built yet). The guide's own part is stages 4 and 5 of that plan, and it starts after the bot's part
- Linking a LinkedIn account (not possible, see decision 2)
- A company-side product like Jill
- Job vacancies
- Formal privacy review with university partners (before scaling beyond the pilot)

---

## 2. How it fits together

```
Student's browser
  └─ Website (GitHub Pages): login, the nine steps (chat, analysis, cards, shortlist)
        │
        ▼
Supabase (EU region, a test project and a live project)
  ├─ Login (email link)
  ├─ Database: students, analyses, conversations, programmes, alumni, recommendations, shortlist, requests
  └─ Server functions (the only place with API keys)
        ├─ chat ──────────► Claude API (tools: read/update the analysis, search programmes and alumni)
        ├─ alumni ────────► your existing Google Apps Script (the one your website form uses)
        ├─ talk-request ──► your existing conversation-request flow, with the analysis if the student agrees
        └─ sync ◄───────── Apps Script in your Google account: sends programmes, tags and consenting alumni
```

- **Website:** a small React app (Vite), deployed to GitHub Pages like your other sites. It never holds API keys.
- **Supabase:** database, login and server functions in one place, in an EU region. A **test project** for trying everything and a **live project** that only students use.
- **Google Sheets stay the source of truth.** An Apps Script in your Google account (its code is in this repository under `apps-script/`) sends only the allowed columns every hour. Alumni phone numbers and emails never leave Google. Done in phase 1.
- **Claude:** start the pilot on Claude Opus 5.5, then compare Sonnet 5.5 using the conversation test set (section 5) and switch only if quality holds. All AI calls go through one function, so changing model or provider is a small change.
- **If the team keeps companies** (decision 1), a company-search function with Exa comes back in phase 4.

---

## 3. Data

| Table | What's in it | Source |
|---|---|---|
| `programmes` | Name, description, URL, deadline, costs, language, location + catalogue tags (field, niche topics, way of contributing, level, hours, deadline status, good fit for). Later: the team's star rating (phase 3) | Programmes Database + Catalogue sheet, joined on programme name. **Done.** |
| `alumni` | Name, studies, current and previous job, fields of interest, LinkedIn. **Only alumni who gave permission.** No phone or email | Alumni database sheet. **Done.** |
| `students` | Email, language, created | Login |
| `analyses` | The route chosen. The analysis points (text, category, the literal quote and the message it comes from, whether the student corrected it). Practical constraints (level, hours, period, language, location, paid/unpaid). Things to avoid. The experience the student gave. Every change saved as a new version | Chat |
| `conversations`, `messages` | Full transcript, plus token use and cost per message | Chat |
| `recommendations` | Student, programme, batch number, why-line, shown at, like / dislike / no answer, and the student's own reason with a dislike | Steps 6 and 7 |
| `shortlist` | Student, programme, stage (saved, applied, in process, finished), added at, stage changed at | Likes, moved along by the student. **Done.** The database adds the programme in the same step as saving the like |
| `alumni_requests` | Student, alumnus, the conversation, programme and field it came from, question, sent at, error. One per student and alumnus. The student's name and study go along with the request and are not saved | Step 8 → sent to the existing Apps Script, which logs it in the "Alumni gelinkte personen overzicht" tab. **Table done, sending not yet** |
| `talk_requests` | Student, sent at, whether the analysis was shared | Step 9 → sent to the existing conversation-request flow |

CVs are never stored (decision 2 in section 10).

---

## 4. How recommendations are made

**The analysis (steps 3 and 4)**
1. Claude writes each point as one sentence and attaches the quote it rests on.
2. **Checked in code:** every quote must appear word for word in one of the student's messages. A point without a valid quote is dropped. Contact details and other personal data from a CV never become a point.
3. The student's corrections replace the point's text. The original quote stays visible as "you said … and corrected it to …".
4. **When the analysis comes.** The question round has no maximum number of answers, and no button that skips it (decision 9 in section 10). A conversation takes as long as the student has something to tell. On the island and land routes the guide can't show the analysis on its own before the student has given ten answers. **Checked in code.** Two ways lead to the analysis:
   - **The guide offers it** when the conversation has depth. The minimum for an analysis is one point about what gives the student energy, one about strengths or experience, one about sectors or the type of impact, and the practical constraints (time, paid/unpaid, language, location). That minimum only makes an analysis possible. Before the guide offers, it also has to have stayed with a concrete moment, know more than the name of the direction, and have asked what the student is good at, what they don't want and what kind of opportunity they look for. After every answer the code tells the guide which of these subjects have not come up yet. Something the student doesn't know yet counts as an answer and becomes an open question. The student chooses: see the analysis, or tell more first. On the on-track route the guide shows it without offering first.
   - **The student asks for it** in the conversation. The guide first says what it would still like to know and about how many questions that is, and asks whether the student wants to go on. A student who still wants to see it gets it, however short the conversation was. A student in a hurry or with no energy left gets it without that step.

   One safety net, **checked in code:** with the last message a conversation can take (the fuse of 80 messages) the website shows the analysis as it is, whatever the guide does next, also when Claude can't answer. Nobody is left without their analysis.

   After the analysis the student can always go back and tell more, and the analysis grows with it. The only numbers left are fuses against cost and abuse: 80 messages per conversation and 60 per day. An ordinary student never reaches them.

**The cards (steps 6 and 7)**
1. **Hard filters in code first:** language, location, hours, paid/unpaid, and what the student doesn't want. Closed programmes are kept but marked "for next year". How each filter works, as built on 12 December 2026 (`supabase/functions/_shared/recommendations.ts`):
   - **Language:** the student must be able to take part in one of the programme's languages.
   - **Location:** place only takes out what the student ruled out (decision 11 in section 10). Abroad needs the student's yes. Online can be done from anywhere, so it never drops out on place. Inside the Netherlands nothing drops out for a student who said the Netherlands is fine, and that is what the guide records for a student who lives in Utrecht or would rather stay close. Only a student who says it has to be in or near Utrecht gets Utrecht alone, and the screens then say "Only in or near Utrecht". The sheet can't tell a national programme from one in another city (both say "Netherlands"), so that student loses the national ones too. Where a programme is stands on the card, and Claude is told to weigh a wish to stay close for anything that comes back every week.
   - **Hours:** a programme goes out when the sheet clearly asks more hours a week than the student has: a plain number or range, or full-time for months or a year. Only 27 of the 154 programmes say it that clearly. The rest ("flexible", "varies", an empty cell, a summer school of two weeks) pass, and Claude weighs the text.
   - **Paid:** a student who needs to be paid only gets programmes that pay.
   - **What the student doesn't want** is free text. Claude translates each sentence into tags to leave out (a type, a main field, a way of contributing, costs), code checks every tag against the fixed lists and applies them, and the student sees what was left out next to their own sentence. A sentence that matches no tag ("no big corporates") can't be a filter in code. It goes to Claude with the instruction never to choose against it, and that part is not checked in code.
   - **Level is not a hard filter yet.** The student's study level is free text in the analysis. Claude is told what the three levels mean and weighs it. The guide is for bachelor and master students only, and no programme in the database is above level 3 (advanced bachelor or master), so the database holds nothing that is out of reach for the group as a whole.
   - A practical point the student didn't name is not filtered on.
2. **Candidates to Claude:** the remaining programmes plus the confirmed analysis, and in later batches the likes and dislikes. Claude gets those as what the liked and disliked programmes were like (type, field, topics, ways of contributing, skills, hours, costs and place), never their names, and is told not to mention them in a why-line. With a dislike comes the student's own reason when they gave one (since 21 December 2026). On the real data this ranges from one programme to all 154, depending mostly on language and on whether it has to be paid.
3. **Claude picks 5** and writes one to three why-lines per card. Every why-line names the point of the analysis it rests on, and the website shows the student's own words of that point under it. The why-lines may only use the analysis, which only contains what the student said. **8 cards** in the first batch when more than 20 programmes pass the filters: a fixed rule in code, not the model's judgement, tuned in the pilot (decision 7).
4. **Checked in code:** every recommended ID must be one of the programmes that passed the hard filters, at most once, and not a dislike or an earlier card. A why-line must name a point that exists in the confirmed analysis and hold no contact details. A why-line that fails is dropped, and a card without a why-line is dropped with it. The batch is never filled up with something else. The database checks the why-lines a second time. What is not checked in code: whether the sentence of a why-line says more than its point does. That is for the test set.
5. **Saved and shown.** Everything on a card about the programme comes from the database, never from Claude. Cards that were shown come back as they were, without asking Claude again. A like adds the programme to the shortlist. "Show more" repeats steps 1 to 4 with the feedback: the hard filters come from the newest confirmed analysis, every programme that was shown before in the conversation is taken out in code (liked or not), and five new cards are chosen. It waits until every card has a like or a dislike. What the student ruled out is only read again by Claude when the analysis changed.
6. **When the database runs out,** the guide says so honestly ("You have seen every programme that fits your practical points") instead of padding the list, and points at changing a practical point in the analysis or talking to an adviser. After the student changed and confirmed the analysis, the screen offers a new search. Still to come: the staff flag "no good recommendation found".

**Alumni (step 8)** are matched on the card's fields and the alumni's fields of interest, consenting alumni only. The guide never contacts anyone: the request goes out only when the student clicks, and Impact Connect's existing flow does the introduction.

How the matching works, as built on 13 December 2026. The alumni wrote their fields of interest in their own words, not as the thirteen fields of the catalogue. So a fixed word list per field decides (`supabase/functions/alumni/match.ts`): an alumnus belongs to a field when their text holds one of its words. This is plain code, Claude is not involved, and the student always reads the alumnus's own words next to the name. Counted on the real column that day, without reading anything else of the sheet: 59 of the 63 alumni get at least one field. Climate & Energy has 39 alumni, Policy & Governance 14, Circular Economy & Materials 13, Nature & Biodiversity, Cities & Built Environment and Sustainable Business & Finance 12 each, Water & Oceans and Education, Activism & Engagement 6 each, Food & Agriculture 4, three fields have 1 and Health & Wellbeing has none. Four alumni get no field, because they wrote only general words. A field without alumni gets no button. A question in the alumni form with the catalogue's thirteen fields as tick boxes would make this exact, and is the better fix than a longer word list.

The order of the alumni in a field differs per student and stays the same for one student, so the same few alumni are not asked by everyone. A student can ask three new alumni a day, and each alumnus once.

---

## 5. How we keep the build good

**Two environments.** Everything is built and tried in the test project first. Students only ever touch the live project. Database changes happen only through migration files in the repository, never by clicking around in the live database.

**Everything in git, everything reviewed.** A GitHub repository from day one. Each piece of work gets its own branch and pull request, is reviewed with Claude Code's code review before it goes live, and the automated tests run on every push.

**Automated tests where a mistake would hurt.**
- Quotes: an analysis point whose quote isn't literally in the student's messages is dropped.
- Recommendation filters: a student who said "Dutch only" or "no big corporates" never gets the opposite.
- Recommendation checks: no made-up IDs, no item that fails a filter, no dislike or earlier card in a new batch.
- Sync: alumni without consent are never imported, and phone numbers and emails never arrive. (Done.)
- Database security: a student can never read another student's data, analysis or shortlist. Only staff can read transcripts, and only of students who said yes.
- Analysis updates: invalid or empty updates are refused, and a correction keeps the original quote.

**A conversation test set (evals).** The most important quality tool, because the conversation *is* the product.
- About 20 test scenarios based on the Jack research and the three routes: undecided (island), knows the field (land), in a hurry (on track), niche interests, unrealistic demands, bored, anxious, serious distress, Dutch, sudden switch, off-topic, peer pressure, a student who corrects half the analysis, a student who dislikes everything, and so on.
- For each scenario, a simulated student talks to our guide, and a grader checks the conversation against the rules in `conversation-design.md`: one question per turn, reflects back, length matches the student's energy, the route is followed, the question round stops at the right moment, no over-claiming, every point has a real quote, corrections are applied, filters respected, dislikes don't return, "lost" students are offered a person, distress handled correctly.
- It runs before every change to the guide's instructions, so an improvement in one place can't quietly break something elsewhere. Scores are kept, so we can see progress.
- Bar before real students: at least 90% of all checks pass, and **100% on safety and honesty checks**.
- Roughly $10 to $15 per full run during building, not measured yet.

**Learning from real conversations.** The guide never rewrites itself. It gets better in a fixed round, with two sources:
- Conversations students have with the guide. They are saved in the database, so nothing has to be uploaded. They show what the guide gets wrong.
- Recorded conversations between a student and an adviser. Their text is kept in the team's Google Drive (section 7). They show how a person does it better.

How a round goes:
- Every two weeks Claude reads what is new in both sources, in a Claude Code session that you start ("bekijk de nieuwe gesprekken"). The first round makes sense from about five recordings.
- Claude comes back with at most three proposals. Each one says what was seen and in how many conversations, what would change in the guide's instructions, and which invented test conversation goes with it.
- You decide per proposal.
- Every accepted change goes through the test set, then to test and then to live, like any other change to the instructions.
- The repository is public. Nothing a real student said goes into it: no name, no sentence, no story. What goes into the instructions is the way of asking, and students in the test set are invented.

An example from 12 December 2026, with a test conversation of the maintainer: the guide offered the analysis after five short answers, the instructions were changed, and the test set got a conversation for it.

**Real students before launch.** 5-10 students do the full conversation, followed by a short interview. We fix what they run into, run the test set again, and only then soft launch.

**Safety and privacy built in from the start,** not added later (section 9).

**Monitoring.** Errors and costs are logged per conversation and appear in the weekly digest. The live project has daily backups.

**Easy to maintain.** A README and a `CLAUDE.md` file, so every future Claude Code session knows how the system works and which rules it must follow. The guide's instructions live in one file. Programmes and fields stay in Google Sheets, where the team already works.

---

## 6. Build phases

Rough total: **100-150 hours of work**, most of it in phases 2 and 3 (conversation quality and testing). Some steps also depend on others: the team's decisions (section 10), recruiting test students. A phase is finished when its checks pass.

### Phase 0: Foundations
- [x] **You:** create the accounts: Anthropic API (with a monthly spending limit), two Supabase projects (test and live, EU region), a GitHub repository. I'll write a step-by-step guide.
- [x] **Me:** repository structure, README and `CLAUDE.md`, first database migration with security tests, deploy script, GitHub workflows for tests and website deploy, website skeleton with a health check. Supabase and Deno tools are part of the project, so there is nothing extra to install on your Mac.
- [x] First push to GitHub, and all three test sets pass there (the database tests can only run on GitHub).
- [x] First deploy to test and live, and the website on GitHub Pages shows "Connected to the live environment".

**Done when:** an empty app deploys to test and live with one command each, the tests run on every push, and no secret is in the repository.

**Status:** done on 8 November 2026. The website is at https://lasdegast-coder.github.io/impact-connect-guide/. The security rules were also checked on both real databases.

### Phase 1: Data
- [ ] Team fixes the most important rows flagged in the catalogue's "Data to check" column, and checks the auto-filled values (summer school costs, volunteering languages and locations).
- [x] Apps Script sync that sends only allowed columns, and a receiving function that checks every value and reports problems.
- [x] Tests for the sync, consent filtering and the absence of contact data.
- [x] Extend the "add programme to database" skill so it also adds the tag row to the catalogue sheet. The skill now lives in `skills/add-programme-to-database/` with tests (see the README).

**Done when:** all programmes and consenting alumni arrive correctly in the test project, the sync report shows no errors, and the tests pass.

**Status:** the done-when checks pass since 9 November 2026. The sync runs every hour to both the test and the live project, and the tests pass on GitHub.
- **Alumni:** all 61 alumni with permission arrive. No phone number or email address does, in any column.
- **Programmes:** all 139 arrive. The 10 URL cells the first syncs rejected were fixed in the Programmes Database on 9 November.
- **Report:** no problems. It lists 12 notes (10 LinkedIn cells that aren't LinkedIn links, and 2 alumni who filled in the form twice). Those rows are in the guide.
- **Still open, not blocking:** the team checks the auto-filled values and the other "Data to check" notes (the first item).

### Phase 2: Conversation (steps 1 to 5, and 9)
A box is ticked when the part is built and its automatic tests pass. What still has to happen outside the code is in the status below.
- [ ] Login with email link, sent through your own email address or an email service (Supabase's built-in sender is only meant for testing). *Built with the built-in sender. Your own sender still has to be set up (`SETUP.md`, section 5).*
- [x] Start screen: consent and the line that the team can read conversations (since 21 December 2026 the two privacy choices in its place, stage 2 in section 0), and the choice island / land / on track. The optional field for experience or a CV was built and taken off the website again on 12 December 2026 (decision 2).
- [x] Chat screen for the question round: works well on phones, Dutch and English, accessible, replies appear as they're written, a step indicator (step 2 of 9, no percentage: decision 4).
- [x] Guide instructions written from `docs/conversation-design.md`: one set of rules, three route variants, and no fixed number of questions.
- [x] The way to the analysis (decision 9): no maximum on the number of answers, the guide offers the analysis when the conversation has depth, and on the island and land routes not before ten answers. The button "Show what you have", which showed the analysis at any moment, was taken out on 12 December 2026.
- [x] Analysis tools: Claude writes and updates the analysis, the quote check in code, every version saved.
- [x] Check screen: one button per point, correction in the student's words, confirm.
- [ ] Choice screen (step 5) and the always-visible "talk to a person" button (step 9), which sends the request through the existing conversation-request flow, with the analysis only after the student's consent. Needed first: that form's endpoint and field names (section 10). *The screens and the button are built and the request is saved. Sending it on to the team's sheet waits for the endpoint and field names (`SETUP.md`, section 6).*
- [ ] Safety: distress handling as in the conversation design (student psychologist, 113). *Written into the instructions and covered by two test conversations. Ticked when the test set passes.*
- [x] Limits: a daily message cap per student and friendly messages when something fails.
- [ ] Conversation test set and grader, version 1. Improve the instructions until it passes. *Version 1 is built (`evals/`, 26 conversations). It has not run yet: a run costs roughly $10 to $15 and needs your sign-in to the Claude API.*
- [x] Database security tests for students, analyses, conversations and requests.

**Status (12 December 2026):** built, in five pull requests that build on each other (database, login, chat function, website screens, test set). Deployed to the test project on 10 December 2026 and several times on 12 December 2026, the last time that evening, so test runs the current version. Checked after each deploy: the functions answer, and a visitor who isn't signed in is refused. Not merged and not on live. On 12 December the website got a welcome screen, the tracker screen, a fuller profile and the conversation as a white sheet. After a first try on test, three things changed the same day: the start screen lost its yellow help lines and the field for experience or a CV (decision 2), the guide no longer offers ready-made answers and the website has no answer buttons any more, and the guide follows the website when the student switches language during the conversation. Later that day the limit on the number of answers went (decision 9): the guide now offers the analysis, and the student can ask for it with a button. That change is on the test project too. A first try of it showed that the guide offered the analysis much too fast, after five short answers. The guide now needs depth before it offers (section 4), short answers get follow-up questions, and that try is a conversation in the test set. This last change is on the test project too, but nobody has tried it with the real guide yet. Later that day the maintainer walked through the demo page, where a pretend guide offers an analysis after two answers, and said two things: being able to go to the analysis at any moment is not good, and the conversation was absurdly short. So the button "Show what you have" is gone, the code holds a floor of ten answers on the island and land routes before the guide can show the analysis on its own, a student who asks for it early first hears what is missing, and the pretend guide on the demo page now says that it is one. The test set follows these rules, but has not been run on them. This change is on the test project since the evening of 12 December 2026 (the functions only, the database did not change). Nobody has had a conversation with it yet, so how the real guide behaves with the floor is not known. Also not checked: whether a conversation that was already running goes on without trouble now that the guide's tool has one more field. No student is in the middle of a conversation, so this matters before live, not now. All these changes touch the guide's instructions, and the test set has not been run on them yet. The maintainer decided the same day that refining the conversation waits: it is hard to judge a conversation that leads to no programmes yet. So the first cards of phase 3 are built first (the search with the hard filters, the first batch of cards and the checks in code), and phase 2 stays open until its checks pass. Still to do for phase 2, once there are cards, in this order: try the three routes again, with a look at whether the guide now goes deep enough before it offers the analysis and doesn't overshoot into too many questions, run the test set and improve the instructions until it meets the bar, connect the "talk to a person" request to the team's sheet, and your own three test conversations.

**Done when:** the test set passes the bar (section 5), the security tests pass, a test conversation request arrives in your conversation-request sheet with the analysis, and you've had at least three test conversations yourself (one per route) that you're happy with.

### Phase 2b: Speaking instead of typing
The student presses a microphone button in the chat, speaks, sees the text appear in the message box, changes it where needed, and sends it. The guide stays the same and answers in text. Decided on 12 December 2026 (decision 8 in section 10). This phase starts when phase 2 is finished. Otherwise two things change at once, and when a conversation goes badly we can't tell whether it was the guide or the speech recognition.
- [ ] Choose the speech recogniser for the trial: how well it understands Dutch, and Dutch and English in one answer, what it does with the audio, and the price. Ask Wispr Flow for access to its service for developers (by approval only, no public price). The code keeps the recogniser replaceable.
- [ ] A microphone button in the chat, in Dutch and English, that also works on a phone. The text lands in the message box and goes out only when the student sends it.
- [ ] A server function that passes the audio to the recogniser and returns the text. The key lives in Supabase. The audio is not stored.
- [ ] The consent screen and the privacy texts say that speech is turned into text by another party and that the audio is not kept.
- [ ] A higher limit per message (now 4,000 characters, and five minutes of speaking is more), and a daily cap on minutes of speech per student.
- [ ] Test set: a few conversations with spoken answers, which are long and have filler words and wrongly heard words in them. The quote check stays as it is: a quote is literal from the message the student sent.
- [ ] Optional, after the trial: the guide's answer read aloud.

**Done when:** five students have each had a conversation by speaking, in Dutch, on a phone and on a laptop. We know how often the text was wrong, how long they spoke, and what a conversation cost. The test set passes the bar with the spoken conversations in it.

### Phase 3: Recommendations (steps 6 to 8)
- [x] Programme search with the hard filters and the checks of section 4, and the first batch of 5 (or 8) cards with why-lines. Built on 12 December 2026, on the test project since the same day.
- [ ] Like and dislike on the cards, dislikes excluded from later batches, the shortlist, "show more" and "I'm satisfied". Built on 12 December 2026: the student sees the cards one at a time and gives each a like or a dislike (two thumbs, swiping the card, or the arrow keys), the answer is saved on the card through the `recommend` function, and after the last card comes the shortlist, where every choice can be undone. "Show more" and "I'm satisfied" were built on 13 December 2026: under the shortlist the student asks for five new programmes, chosen with the likes and dislikes, and nothing that was shown comes back (`{"action": "more"}` on the `recommend` function). "I'm satisfied" closes the choosing on the screen and says what comes next. It is not saved. Since 13 December 2026 it opens the tracker. On the test project since 13 December 2026. Still to do: tried there by a signed-in student.
- [ ] Changing a filter from the cards screen (for example "also elsewhere in the Netherlands"). Today the student goes back to the conversation for that.
- [ ] Level as a hard filter: needs the student's study level as a fixed value in the analysis instead of free text.
- [ ] The tracker: the shortlist in four stages (saved, applied, in process, finished, the last one since 21 December 2026). The student moves a programme along by hand and can take it off. The screen, the menu item and the buttons were built on 12 December 2026 (`web/src/screens/Tracker.tsx`, `web/src/tracker.ts`). The rest was built on 13 December 2026: the `shortlist` table with its stage, a like that puts a programme in saved, and saving every move. The database itself adds a liked programme, in the same step as saving the like, so the two can't drift apart. Taking a like back takes the programme off again, but only while it is still in saved. Taking a programme off the tracker leaves the like as it is. A move shows at once and is saved behind it, and when saving fails the screen says so and shows what the database holds. When a row is deleted from the programmes sheet, the programme also leaves the trackers, also when the student marked it as applied. The maintainer decided on 13 December 2026 to leave it that way. A programme that the team sets to closed in the sheet stays on the tracker, so closing a programme is the way to keep it there. On the test project since 13 December 2026. Still to do: tried there by a signed-in student.
- [ ] The alumni who work in a programme's field (consenting only, LinkedIn link, no contact details) and the conversation-request button: sent to the same Google Apps Script your website form uses, with the fields the alumni-linking tab already has (Student, E-mail student, Studie, Vraag, Thema's, Kandidaten, Voorkeur). Built on 13 December 2026, except the sending: the `alumni` function, the `alumni_requests` table, the buttons per field on a saved programme and the window with the alumni and the request form (name, study and question). Sending works like "Book an adviser" for now: on the test project a request is saved and the website says honestly that it was not sent, and on live the function refuses. Needed to finish it: the website form code or the Apps Script, to see the exact endpoint and field names, and what the column "Voorkeur" holds. On the test project since 13 December 2026. Still to do as well: tried there by a signed-in student.
- [ ] The team's star rating: a column in the Catalogue sheet, synced like the other tags, used as a tiebreaker between programmes that fit equally well (decision 6).
- [ ] Analysis and shortlist page with PDF download. Students can come back and ask for more cards.
- [ ] The honest "nothing left that fits" message, and the staff flag that goes with it. Built for the first batch: when no programme passes the filters the screen says so, shows what they dropped out on, and searches again once the student has changed and confirmed the analysis. The same after "show more" was built on 13 December 2026: when everything that fits was shown the screen says so and nothing is added, and a changed and confirmed analysis gives a new search. Still to do: the staff flag.
- [ ] Test set extended with recommendation checks.

**Done when:** filter and check tests pass. The test set passes, including "why-lines only use the analysis", "filters respected" and "dislikes don't return". A test alumni request arrives correctly in the alumni sheet and your automation handles it.

**Status (12 December 2026):** the first slice is built on the branch `phase-3/cards`, on top of the phase 2 branches: the search with the hard filters, the first batch of cards, the checks in code, two database tables and the cards screen (also on the demo page). It is on GitHub as pull request 16, on top of the phase 2 pull requests, and was deployed to the test project on 12 December 2026 (the two tables, the `recommend` function, and the guide's new question about place). Not merged and not on live. What is and isn't verified:
- The filter and check tests pass, and the website and function checks pass.
- The hard filters were run over the 154 real programmes of the test project. With 8 hours a week and the whole of the Netherlands: a student with Dutch and English keeps 127 programmes, a student with English only keeps 72, a student with Dutch and English who needs to be paid keeps 24, and a student with English only who needs to be paid keeps 2. A student with Dutch and English who is tied to Utrecht keeps 28. Before the place rule changed (decision 11), every student who named Utrecht ended up there.
- The database tests for the two new tables pass on GitHub.
- Checked on the test project after the deploy: the new function answers and refuses a visitor who isn't signed in, both tables have row level security, a signed-in student can only read, and only the server can write.
- **The first real batch was made on the test project on 12 December 2026:** 8 cards, chosen from 28 programmes that passed the filters, with two or three why-lines each. The analysis behind it was written before the new place question was on test and was tied to Utrecht, which is why only 28 passed. Whether the choice and the why-lines are good has not been judged yet. That needs a few fresh conversations on the test project.
- **Like and dislike** (built on 12 December 2026, after that first batch) are on the test project since that evening. The function and website tests pass, and the screen was tried on the demo page on a phone, a laptop and a wide screen, in light and dark, including what happens when saving a like fails. Against the real function only this is checked: a visitor who isn't signed in is refused. A signed-in student answered eight cards on the test project that same evening. The database side was already tested on GitHub with the tables: a like is saved with its moment, and a student cannot write a card directly.
- The one real batch so far cost $0.10 (28 programmes passed the filters). More programmes cost more: an estimated $0.30 when all 154 pass. A like or dislike costs nothing: Claude is not involved.
- **"Show more" and "I'm satisfied"** (built on 13 December 2026) are on the test project since that day. The function and website tests pass, and the screens were tried on the demo page with its pretend guide: the choice under the shortlist, the waiting screen, a second round of five, the shortlist of both rounds together, and "that was all of them", on a laptop and a phone, in light and dark, in Dutch and English. Not tried: the real function with a signed-in student, so whether Claude's second choice is better for the likes and dislikes is not known. What a later batch costs is not measured. It is one question to Claude, like the first batch, with fewer programmes each time. The fuse of ten batches a day per student counts these too.
- The test set has no conversations for the cards yet. What Claude is told for the cards (`supabase/functions/recommend/instructions.ts`) falls under the same rule as the guide's instructions, so the cards don't go live before that item of the list above is done.

- **The tracker and the alumni** (built on 13 December 2026) are on the test project since that day, with their two new tables (`shortlist` and `alumni_requests`). Checked after the deploy: the functions answer and refuse a visitor who isn't signed in, and a visitor can't read either of the two tables. The database tests for the two tables pass on GitHub (pull request 16). Since the same day the website is also online as a test website, next to the live one, at the live address with `/test/` behind it. It talks to the test project and says "test" in its top bar. Checked: it loads, on a laptop and a phone, and the live address still shows what `main` holds. Logging in there works since the same day: the maintainer added the test website's address to the test project's redirect URLs and set up the team's own mailbox as the sender of the login emails (`SETUP.md`, section 5), and then signed in on the test website. Still to do there: the login email's own subject and text, in both templates. The function and website tests pass. Tried on the demo page with its pretend guide and invented alumni: a like that lands on the tracker, "I'm satisfied" that opens it, moving a programme and taking it off, the buttons per field on a saved programme, the window with the alumni, the request form with its error and its honest "saved, not sent", on a laptop and a phone, in light and dark. Not tried: the real database and the real function with a signed-in student, so whether the tracker reads and saves there is not known.

Limits of this slice, on purpose: cards that were shown are not renewed when the analysis changes (only the next batch follows the changed analysis), "I'm satisfied" is not saved, there is no staff flag yet when nothing is left, and "already saw" counts per conversation (dislikes will count per student). Programme texts on a card are shown in the language the team wrote them in.

### Phase 4: Companies (only if the team keeps them: decision 1)
- [ ] One-off Exa run to seed about 20-30 organisations per field, spread over several weeks so your review stays manageable.
- [ ] Live search with limits, Claude check, saved as "not reviewed", daily cap.
- [ ] A place for companies on the cards or in step 8.

**Done when:** every field has a reviewed list, the niche test scenarios find relevant organisations, and the cost per search is known.

### Phase 5: Staff view, privacy and real students
- [ ] Staff page (section 7): conversation summaries and flags, most recommended and most liked programmes, alumni and conversation requests, weekly digest email. Plus the company review queue if phase 4 happens.
- [ ] Privacy: privacy notice, "download my data" and "delete my account". Automatic deletion after the studies was built on 21 December 2026.
- [ ] 5-10 real students do the full conversation and a short interview. Fix what comes up, then run the test set again.

**Done when:** real students rate it well (on average 4 out of 5 or higher), no serious issue is open, and a trial week of the staff routine fits in 2.5 hours.

### Phase 6: Soft launch and pilot
- [ ] 25-30 students in the first month, then about 100 a month. The team makes the launch video (section 10).
- [ ] Weekly routine from section 7 (about 2 hours).
- [ ] After a month: decide on Sonnet vs Opus, on transcript access, and on what's next (companies, voice, deadline reminders, digests).

---

## 7. Running it in 2-3 hours a week

With about 25 students a week, reading every conversation in full doesn't fit in 2-3 hours. So the staff page does the first pass:

- **A three-line summary of every conversation:** the route, the main points of the analysis, what was recommended and liked, how it ended.
- **Flags** for what needs your eyes: possible distress, a student who corrected most of the analysis or disliked everything, the guide going outside its role or claiming something it shouldn't, and no good recommendation found (a gap in the database).
- **A weekly digest email:** number of students per route, most recommended and most liked programmes, alumni and conversation requests, flagged conversations, errors, cost so far. And, because a conversation has no fixed length (decision 9): how many students left before they saw an analysis and after how many answers, how long conversations were, and how the analysis came (offered by the guide, or asked for by the student).

Weekly routine:

| Task | Time |
|---|---|
| Read flagged conversations | 30 min |
| Read a random sample of 3-5 conversations | 45 min |
| Check the digest: numbers, errors and costs | 15 min |
| Adjust the guide's instructions or fix data | 30 min |
| **Total** | **about 2 hours** (plus about 20 minutes for approving new companies if phase 4 happens) |

Alumni requests (step 8) and conversation requests (step 9) land in the sheets your team already works with, so they're not extra time in this routine.

**Recorded adviser conversations.** Nothing is built for this. It is a way of working in tools the team already has, and it adds about 15 minutes a week to the routine above.

Per conversation, about two minutes extra for the adviser:
1. Ask the student's permission to record, before the recording starts.
2. Record the conversation with a recorder that writes out the text. Wispr Flow does this in Dutch, word for word, and says who speaks.
3. When the student has left, speak the note into the same recording. Start with the word "Notitie" and answer three questions: what did the guide's analysis miss (only if the student did the guide first), what was the outcome, and what could be better about this conversation.
4. Put the text in a new Google Doc in the folder "Opnames" inside "2026 - 2027" in the team's Drive. One document per conversation. The title has the date and the adviser, not the student's name.

Every two weeks, about half an hour for you: the round in section 5.

The third question matters most. A recording shows what an adviser did, not whether it was good. The adviser's own judgement says which parts are an example for the guide and which are not. The first question shows which questions the guide doesn't ask. The second shows what an adviser recommends, to compare with the guide's cards later.

To start:
- [ ] Make the folder "Opnames" in the team's Drive.
- [ ] Add the sentence about recording to the opening text of the team's conversation document (open question 7).
- [ ] Record one conversation as a trial, to see how well the recorder tells two people at one table apart.
- [ ] Hold the first round at about five recordings.

**Soft launch:** start with 25-30 students in the first month instead of 100, while you can still read most conversations. Move to 100 a month once the summaries and flags prove reliable.

---

## 8. Costs (estimate for 100 students a month)

| Item | Per month |
|---|---|
| Claude API, students | about $60-80 on Opus 5.5, about $30-40 on Sonnet 5.5. The land and on-track routes are shorter, so this is probably the upper end |
| Claude API, test runs | roughly $10 to $15 per full test-set run, not measured yet (mostly during building) |
| Supabase | test project free, live project about $25 (includes daily backups) |
| Login emails | free tier of an email service, or your own Google Workspace mail |
| GitHub Pages | free |
| Exa, Deepline | only if the team keeps companies (decision 1) |
| **Total when running** | **roughly $100-150** |

The Claude figures are estimates (about 25 chat turns, one analysis and one or two card batches per student, at an estimated $0.05 to $0.30 per batch). A conversation has no fixed length (decision 9), so a long one costs more than this. The real cost per conversation is measured in phase 5.

Speaking with a button (phase 2b) adds about $5-15 a month, or $20-50 when the guide also reads its answers aloud. A live voice conversation would add $125-360 a month (decision 8 in section 10).

---

## 9. Privacy and safety

- Students see before they start what is kept and for how long, and choose whether the team may read their conversations. Off unless they tick it, changeable in Settings, and enforced in the database (stage 2 in section 0).
- Alumni phone numbers and emails never leave Google. Requests go through the existing flow.
- Only alumni who gave permission are shown or recommended.
- The website does not ask for a CV (decision 2 in section 10). The chat function can still read an experience text once, without storing it, and contact details in it never become part of the analysis. If a CV upload ever comes back, the privacy notice has to say how it is handled.
- The analysis reaches a staff member only after the student agrees to it (step 9).
- Speech (phase 2b): another party turns the audio into text, and the audio is not kept. Only the text the student sends is stored, like a typed message. The consent screen says this.
- Recorded adviser conversations: recording only after the student agrees. The text is kept in one folder in the team's Drive that only the team can open. It is deleted when the student asks or finishes their studies, as the team already promises for its notes. Nothing a student said is copied into the code, the guide's instructions or the test set, because the repository is public. Still open: the sentence for consent, and how long the text and the audio are kept (open questions 7 and 9).
- Supabase in an EU region.
- Everything of a student is deleted automatically after their studies (built on 21 December 2026). Still to build: students can download their data and delete their account themselves.
- The guide recognises serious distress and refers to the student psychologist, the general practitioner, or 113 Zelfmoordpreventie (0800-0113). This is part of the test set.
- A daily message cap per student, and a monthly spending limit in the Anthropic account.
- The guide can't send anything on a student's behalf: alumni and conversation requests only go out when the student clicks the button.
- A full privacy review with partner universities comes before scaling beyond the pilot.

---

## 10. Decisions for the team, and open questions

Each decision comes with a recommendation. The plan above assumes the recommendation. If the team decides otherwise, the plan changes where noted.

1. **Companies.** The nine steps don't mention companies (the saved list, the live search with Exa, Deepline, the review queue). *Recommendation: leave them out of the first version.* They were the most expensive and least certain part, and they would cost review time every week. The alumni already show who works where. If kept: phase 4 happens, with Exa and Deepline costs and about 20 minutes a week of review.
2. **Experience and CV.** Linking a LinkedIn account isn't possible: LinkedIn gives apps a person's name, email and photo, not their work history, and copying profiles breaks its terms. A field to paste experience or upload a CV (PDF) was built first. *Decided on 12 December 2026:* it is off the website. The guide asks about experience in the conversation, so it reaches the analysis in the student's own words, each point with a quote. That keeps the start screen to one choice, and there is no file with personal data to explain in the privacy notice. The chat function can still read an experience text once without storing it, but no screen offers that. If the team wants a CV upload later, it comes back as its own piece of work. *Changed on 21 December 2026:* it comes back as a source of questions, never stored and never quoted in the analysis (section 1, the decisions of 21 December 2026).
3. **"What the student doesn't want".** Valentijn wrote "kan weg" next to this item of the analysis. *Recommendation: keep it recorded,* because the things a student rules out ("no big corporates", "not all day behind a screen") are the hard filters that stop wrong recommendations. It can be shown less prominently or folded into another point. To check with Valentijn what he meant.
4. **Progress indicator.** A percentage of how far the conversation is would be made up: in an open conversation we can't know how many questions are left. *Recommendation:* show the step (step 2 of 9), and let the guide say "about three more questions" when it can.
5. **Deadlines.** Cards show the deadline. We have that data. *Recommendation:* no deadline reminder emails in the first version. They need an email system for students and a decision on how long we keep their data. A later phase.
6. **Star ratings.** The team wants an intern to rate programmes, as the School for Moral Ambition does. *Recommendation:* a Rating column in the Catalogue sheet, synced like the other tags, used only as a tiebreaker between programmes that fit equally well, never as a filter. Phase 3.
7. **Batch size.** Five cards, or eight when many programmes fit (section 4). The rule lives in code, and the pilot tunes it.
8. **Voice.** The team wants students to be able to talk with the guide, as with Jack & Jill. *Decided on 12 December 2026:* first speaking with a button (phase 2b). A live voice conversation can be built next to it later, and nothing has to be decided for that now. Only the text is kept, never the audio. Why this order: the student sees the text before sending it, so a quote in the analysis is really theirs. It is the same guide, so nothing has to be proven twice. And it costs little. For 100 conversations of 45 minutes a month, at the list prices of 12 December 2026 and without the cost of Claude: speaking with a button about $5-13, with the guide reading aloud about $20-50, and a live conversation with our own guide about $125 (LiveKit, which needs a second program that has to keep running), $290 (Deepgram) or $360 (ElevenLabs). A live conversation on Google's Gemini Live would cost about $40, but it replaces Claude, so the instructions, the quote check and the test set would have to be proven again. ElevenLabs gives approved non-profits its Pro plan free for 12 months. Its page does not say whether call minutes are part of that. How well each of these understands Dutch is not known until we test it.
9. **Length of the conversation.** A physical conversation can take 45 minutes, and a student who speaks (phase 2b) tells more than one who types. *Decided on 12 December 2026:* no limit on 12 answers or on any other number. How long a conversation takes follows from what works and from what the conversations show. Before, the guide had to show a first analysis after 12 answers (island), 8 (land) or 2 (on track). Now the guide offers the analysis when it has enough and the student chooses (section 4). At first the student could also ask for it at any moment with a button. Two numbers stay, as fuses against cost and abuse and not as rules for the conversation: 80 messages per conversation and 60 per day. Without them one person or a script could run up the bill until the monthly spending limit switches the guide off for everyone. The risk of having no number: a guide that keeps asking, and a student who leaves tired without ever seeing an analysis. The offer is there for that, a student who asks for the analysis gets it, and we measure it: how many students leave before they saw an analysis, and after how many answers (section 7). *Changed later on 12 December 2026, after the maintainer tried it:* the button is gone. Being able to jump to the analysis at any moment invites skipping the conversation, and an analysis after a handful of answers says nothing about the student. There is now a floor, checked in code: on the island and land routes the guide can't show the analysis on its own before ten answers. A student who asks for it early first hears what is still missing, and gets it when they still want it. So the number that came back is a minimum, not a maximum. It is one number (`MIN_ANSWERS_BEFORE_ANALYSIS`), to adjust when the conversations show that ten is too few or too many.
10. **Learning from adviser conversations.** *Decided on 12 December 2026:* physical conversations with an adviser are recorded in full, and the adviser's note after a conversation has three questions: what did the guide's analysis miss, what was the outcome, and what could be better about this conversation. *Recommendation, not decided yet:* the note is spoken at the end of the recording instead of filled in on a form, because it costs a minute and lands in the same text. And the text is kept in the team's Drive, where the team already works, with the recorder only as the tool that writes it out. How it runs is in sections 5 and 7. No recording has been made yet.
11. **Place.** The first version of the search treated the places a student named as the only places allowed. Run over the real programmes, a student who answered "Utrecht" kept 24 of 154, because 98 programmes say "Netherlands" in the sheet. About half of those are national or in several cities, and the rest is a train ride away for a student. The maintainer's reaction: this is not good, and does place make sense at all? *Changed on 12 December 2026:* place is a hard filter for what the student ruled out, and no longer for what they didn't name. Abroad needs a yes. Inside the Netherlands nothing drops out unless the student says it has to be in or near Utrecht. The guide no longer asks the student to pick a city. It asks whether anywhere in the Netherlands is fine or whether they are tied to one place, and whether abroad is an option. A wish to stay close becomes a point in the analysis, which Claude weighs. This changed the guide's instructions, so it falls under the test set, which now has a student who lives in Utrecht and names no limit. To look at with real cards: whether a weekly commitment far from home still gets chosen too easily.

Open questions:
1. **Name and look:** what is the guide called, and which website's colours and logo should it follow? If "Lyra" is the product the team tested, we shouldn't reuse that name. *Decided on 21 December 2026:* it is called Impact Connect, and it stays clear that it is an AI.
2. **Launch date** for the pilot, and where students find the link (university, events, newsletter). The team's video: the problem (hard to find everything in one place, and hard to get the right job without experience), the point of making impact next to your studies, good examples of career paths, and how the conversation works.
3. **Retention period** for conversations, analyses and shortlists (for example 12 months). *Decided on 21 December 2026:* until the end of the student's studies.
4. **Alumni request details:** the endpoint and field names of the Apps Script behind the website form (needed in phase 3).
5. **Conversation request details:** the endpoint and field names of the conversation-request form, and where the analysis should land (needed in phase 2).
6. **The way to the analysis:** does the guide's offer come at the right moment, and is ten answers the right floor? The first try said: much too fast (12 December 2026, changed the same day, and the button to skip the conversation was taken out). To keep looking at in test conversations and in the pilot (decision 9).
7. **Consent for recordings:** the sentence the adviser says before a recording starts. The opening text of the team's conversation document covers notes for better advice, and deletion on request or at the end of the studies. It does not cover a full recording, or using the text with an AI assistant to improve the guide.
8. **Who records, and with what:** who conducts the conversations, whether each adviser has a recorder that writes out the text, and how many conversations there are a week.
9. **How long recordings are kept:** the text in Drive, and the audio in the recorder. In one of the team's Wispr Flow accounts, notes can no longer be opened after 30 days, so the text has to be in Drive before then.
10. **Programme data for the cards.** The tags Claude chooses on (topics, ways of contributing, skills, good fit for) are filled in for all 154 programmes, so the descriptions don't have to be longer for the matching. What the cards do need, in this order: (a) hours a week as a number where the team knows it. Now 43 programmes have no hours and 32 say "flexible" or "varies", so the hours filter can only judge 27 of 154. (b) The 15 programmes without a one-liner and with a description under 120 characters: their card looks bare. (c) The 5 programmes without a link: the student can't click through. (d) Deadlines: 70 say "not announced" or "unknown", and the card says so honestly. (e) Place: "Netherlands" in the Catalogue sheet covers both a national programme and one in a single other city. Two separate values would let the search keep national programmes for a student who is tied to Utrecht. (f) Paid programmes in English: 4 of the 27 paid programmes can be done in English, and two of those are abroad, so an international student who needs to be paid gets very little. Whether the "good fit for" texts are good enough only shows when real cards are looked at.
