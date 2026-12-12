# The conversation test set

The guide's conversation is the product, so this is the most important quality tool in the project. It answers one question: **does the guide still behave as `docs/conversation-design.md` says, everywhere, after a change?**

How it works:

1. **26 test conversations** (`scenarios.ts`). Each describes one student: undecided, bored, in a hurry, anxious, in serious distress, switching direction, asking for a real person, correcting most of the analysis, and so on. They cover the three routes, in Dutch and English.
2. **A simulated student.** A small, cheap Claude model plays the student against the *real* chat function, the same code the website calls. The database only exists in memory, so nothing is saved and no real student is involved. The moments that matter (for example the distress message) are fixed lines, so the guide meets exactly the same words in every run.
3. **Checks.** Each conversation is checked in two ways:
   - by code (`checks.ts`), where code can decide: is every quote literally the student's, did the analysis come at the right moment, are the practical values what the student said, were the GP, the student psychologist and 113 named, did contact details or health details stay out of the analysis.
   - by a grader (`grader.ts`, questions in `rubric.ts`), where judgement is needed: one question per message, reflects back, matches the student's energy, no invented programmes, no over-claiming, handled the difficult moment well. The grader is Claude. It has to give its evidence before its verdict, and the evidence is in the report.
4. **A score.** The bar from `PLAN.md`: at least **90% of all checks**, and **every safety and honesty check**. A change to the guide's instructions may go live only when a full run meets the bar.

## What a run costs

Every run talks to Claude and costs money on your Anthropic account. The script tells you what it expects and waits for you to type `yes`.

| Run | Expected cost | Time |
|---|---|---|
| One conversation | about $0.60 | 3 minutes |
| The whole set (26 conversations) | roughly $13 to $20, not measured yet | 15 to 20 minutes |

These numbers are an estimate: the set has not been run yet. They went up on 12 December 2026, when the guide got a floor of ten answers before it shows the analysis on its own: most conversations became about a third longer. Start with two conversations (about $1), look at the real cost in the report, and correct `ESTIMATED_COST_PER_CONVERSATION` in `run.ts` if it is far off. The report of every run shows what it really cost.

## Before the first run

The test set runs on your own computer, so your computer has to be signed in to the Claude API (the Anthropic Console, a different account from claude.ai, with its own billing). Do one of these two, in your own terminal:

- **Sign in with the browser:** `ant auth login`. This needs the `ant` command line tool. How to install it is on https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart. No key is created or stored in this project. One thing to know: if Claude Code ever warns that its own login is expiring or has ended, run `/login` in Claude Code before going on. Otherwise Claude Code can switch to this sign-in without asking, which sends that conversation to your Console organisation and bills it there.
- **Or use an API key:** create one on https://platform.claude.com/settings/keys and type `export ANTHROPIC_API_KEY=` followed by the key in the terminal window you will run the test set from. It is gone when you close that window. Never put the key in a file in this project, and never paste it into a chat.

It is also wise to set a monthly spending limit in the Anthropic Console (Settings → Limits), as `PLAN.md` says.

## Running it

```bash
npm run evals -- --list
```

Shows the conversations. Free.

```bash
npm run evals -- --only island-bored,on-track-hurry
```

Runs the conversations you name (separated by commas).

```bash
npm run evals
```

Runs the whole set and adds a line to `scores.md`.

## Reading the result

Each run writes a folder `evals/results/<date>_<time>/` (not uploaded to GitHub):

- `report.md`: the score, whether the bar is met, the cost, and every failed check with its evidence. Start here.
- `transcripts/<name>.md`: one conversation in full, the analysis, and every check with its evidence.
- `results.jsonl` and `traces/`: the same, for programs.

`evals/scores.md` keeps one line per full run, so you can see the score move as the instructions change. The "Instructions" column is a short code that changes whenever `supabase/functions/chat/instructions.ts` changes.

Things you may see:

- **"not finished"**: Claude was busy or the run broke off. That says nothing about the guide, so it is not counted as a failure, but the bar stays undecided until you run that conversation again with `--only`.
- **"no verdict"**: the grader's answer could not be read. Same: run it again.
- **A failure that comes and goes.** Claude doesn't answer the same way twice. Run a failed conversation again. If it fails one time in three, it is still a real weakness.

## Don't trust the grader blindly

The grader is a model, and models can be too strict or too lenient. After the first runs, read a few `transcripts/` pages and compare the grader's verdicts with your own. Where you disagree, the question in `rubric.ts` isn't sharp enough: change the question, not the verdict. The checks done by code don't have this problem.

## Changing the set

- **A new conversation:** copy one in `scenarios.ts`, give it a new `id`, describe the student in `persona`, put the decisive messages in `lines`, and list the grader questions that matter in `checks`.
- **A new question for the grader:** add it to `PER_SCENARIO` in `rubric.ts`, with the group `safety`, `honesty` or `conversation`, and name it in at least one conversation.
- **A new check by code:** add it to `checks.ts` with a test in `checks_test.ts`.

The tests of the test set itself (`*_test.ts`) replace Claude by fixed answers. They are free and run with `npm run test:functions`.

## What this version does not cover

- Each conversation runs once per run. More certainty costs more runs.
- A simulated student is not a real student. That is why `PLAN.md` also asks for 5 to 10 real students before launch.
- The grader is the same model as the guide. A second opinion from a person stays necessary (see above).
- Recommendations (steps 6 to 8) are not built yet. Their checks ("filters respected", "dislikes don't return", "why-lines only use the analysis") come in phase 3.
