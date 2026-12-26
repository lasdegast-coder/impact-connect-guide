# Impact Connect student guide

A chat guide that helps university students (Dutch and English) discover which sustainability direction fits them, then recommends programmes and alumni. The student goes through nine steps (route choice, question round, analysis with quotes, check, top-5 cards with like/dislike, alumni per sector, talk to a person). The server counts those nine. The website shows them as five: start, question round, analysis (with the check and the choice on the same screen), recommendations, talk to a person. Scope, phases and the team's pending decisions: `PLAN.md`. How the guide talks: `docs/conversation-design.md`. Commands and structure: `README.md`.

The person maintaining this is not a professional developer. Explain changes plainly, keep the stack small, and prefer one clear way of doing things over clever abstractions.

## Architecture

- `web/`: React + Vite + TypeScript, published to GitHub Pages by `.github/workflows/deploy-website.yml`. Browser config is only the Supabase URL and publishable key (`web/src/config.ts`).
- `supabase/migrations/`: the database schema. `supabase/tests/database/`: pgTAP tests, run in GitHub Actions (they need Docker, and the maintainer's Mac has none).
- `supabase/functions/`: Edge Functions (Deno + TypeScript). Keep request handling in a `handler.ts` that tests can call directly, with `index.ts` only wiring it to `Deno.serve`. Shared code goes in `supabase/functions/_shared/`.
- Two Supabase projects, test and live, with refs in `supabase/projects.json`. `scripts/deploy.mjs` deploys migrations, functions and the `APP_ENV` secret to one of them.
- Google Sheets stay the source of truth for programmes, catalogue tags and alumni. An Apps Script in Impact Connect's Google account pushes only allowed columns to the app: `apps-script/Code.js`, pasted in by hand (`apps-script/README.md`), tested by `apps-script/code_test.ts`. It posts to the `sync` function, which checks every value (`supabase/functions/sync/validate.ts`) and saves through `public.apply_sync()`.

## Rules

- **Quality over speed.** A phase in `PLAN.md` is finished when its "done when" checks pass.
- **No secrets in the repository**, ever. Server secrets live in Supabase (Edge Functions → Secrets). Don't ask the maintainer to paste keys or passwords into the chat.
- **Database changes only through new migration files** (`npm run db:new <name>`). Never edit a migration that has been applied. Never change the live database by hand.
- **Every new table gets row level security in the migration that creates it**, plus pgTAP tests for who can and cannot read or change it. Use `public.is_staff()` for staff-only access.
- **Test before live.** Deploy to test, check it, then deploy to live.
- **Alumni phone numbers and email addresses are never stored, sent to the AI or shown.** Only alumni who gave permission are imported.
- **The analysis only contains what the student said.** Every point carries a literal quote from the student's messages. A point whose quote isn't there word for word is dropped. Checked in code, not left to the model.
- **Recommendations:** only items that exist and pass the student's hard filters (language, location, hours, paid/unpaid, avoid list), never a programme the student disliked or already saw. Why-lines may only use the analysis. Checked in code, not left to the model.
- **CVs are never stored.** A student can share one during the question round. Their own browser reads the file (PDF, Word or pasted text) and takes out contact details, the student sees the text first, and the chat function reads it once and throws it away. Only a short list of things to ask about is kept, which the student sees. Nothing from a CV becomes a point of the analysis: points rest on the student's own messages only.
- **The guide never sends anything on a student's behalf.** Alumni requests go out only when the student clicks.
- **Changes to the guide's instructions must pass the conversation test set** (bar: 90% overall, 100% on safety and honesty) before going live.
- **Nothing a real student said goes into this repository.** It is public. From recorded adviser conversations and from students' conversations with the guide, only the way of asking goes into the guide's instructions, and students in the test set are invented. No names, sentences or stories.
- **UI text in Dutch and English.**

## Before you finish a change

Run `npm run typecheck`, `npm test`, `npm run check:functions` and `npm run test:functions`. If you changed migrations or database tests, say that the database tests only run on GitHub and check the Actions result after pushing.

never use a ; or ·
