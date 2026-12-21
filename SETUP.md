# Setup: accounts for Phase 0

You create these accounts. I can't create accounts or handle passwords. **Never paste an API key, secret key or database password into the chat or into the code.** Where a value is safe to share, this guide says so.

Time: about 45-60 minutes. Menu names on these sites shift a little now and then. If you can't find a setting, use the site's search for the term in quotes.

---

## 1. Anthropic API (Claude)

1. Go to **console.anthropic.com** (it may open as platform.claude.com) and sign up with your Impact Connect account.
2. If asked, create an organisation called **Impact Connect**.
3. **Billing:** add some credit. About $20-30 is plenty for building.
4. **Limits:** set a monthly spending limit, for example $50 while building. You can raise it before launch.
5. **API keys:** create two keys, named `guide-test` and `guide-live`. Save each one in your password manager straight away, because you can only see a key once.

You'll add these keys to Supabase in step 2.6.

---

## 2. Supabase (two projects)

1. Go to **supabase.com** and sign up. "Continue with GitHub" is easiest.
2. Create an organisation called **Impact Connect** (free plan for now).
3. **New project:** name `guide-test`, region in Europe (Frankfurt if you can choose). Click "Generate a password" and save it in your password manager. Leave the other options as they are.
4. **New project** again: `guide-live`, same region, its own database password. Free is fine for now. Free projects pause after a week without use. If that happens, open the project and click Restore. Before launch we move this one to the paid plan, which doesn't pause and makes daily backups.
5. For **each** project, copy these two values into the chat. They're safe to share, because they end up in the website anyway.
   - **Project URL** (Project Settings → Data API, or the **Connect** button at the top), looks like `https://abcdefghijklmnopqrst.supabase.co`. The part before `.supabase.co` is the project ref, and I take it from there.
   - **Publishable key** (Project Settings → API Keys), starts with `sb_publishable_`. If you only see an "anon public" key, copy that one.

   Do **not** copy the secret key or the service_role key.
6. In **each** project: **Edge Functions → Secrets** → add a secret named `ANTHROPIC_API_KEY` with the matching key: the `guide-test` key in the test project, the `guide-live` key in the live project.

---

## 3. GitHub repository

1. In the GitHub account where your website lives (`lasdegast-coder`), create a new repository called **`impact-connect-guide`**. Don't add a README, .gitignore or licence. The project already has them.
   - **Public** if you're on GitHub's free plan, because there GitHub Pages only works for public repositories. That's safe: no keys are ever in the code, and the Jack & Jill research notes are kept out of the repository. Anyone can read the code and the plan, though.
   - **Private** only if you pay for GitHub (Pro or Team).
2. **Settings → Pages → Build and deployment → Source:** choose **GitHub Actions**.
3. **Settings → Secrets and variables → Actions → Variables** tab (not the Secrets tab) → add two repository variables:
   - `VITE_SUPABASE_URL` = the **live** Project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = the **live** publishable key
   - `TEST_VITE_SUPABASE_URL` = the **test** Project URL (set on 13 December 2026)
   - `TEST_VITE_SUPABASE_PUBLISHABLE_KEY` = the **test** publishable key (set on 13 December 2026)

   The last two are for the test website, which is published next to the live one with `/test/` behind the address. For that, the branch `test-site` may publish to GitHub Pages as well: **Settings → Environments → github-pages → Deployment branches** lists `main` and `test-site` (also set on 13 December 2026).
4. Send me the repository URL.

---

## 4. On your Mac (I'll walk you through this when we get here)

In the project folder:

1. `npx supabase login` opens your browser once to connect your Supabase account.
2. `npm run deploy:test` deploys the database and server functions to the test project. If it asks for a database password, paste the `guide-test` one. Nothing shows while you type or paste. At the end it publishes the test website: your last commit, a few minutes later online at https://lasdegast-coder.github.io/impact-connect-guide/test/. `npm run deploy:test-site` does only that last part.
3. `npm run deploy:live` does the same for the live project, after you type `live` to confirm.

---

## 5. Login emails (Phase 2)

Students sign in with a link (or a code) that Supabase emails them. Three settings in the Supabase dashboard make this work. Do them for **each** project (test first, live later). Only step 3 needs a decision from you.

1. **Where the link brings students back.** Authentication → URL Configuration:
   - **Site URL:** `http://localhost:5173` for `guide-test`, and `https://lasdegast-coder.github.io/impact-connect-guide/` for `guide-live`.
   - **Redirect URLs:** add both addresses to both projects, so a test build of the website can also talk to the live login later. For `guide-test`, add the address of the test website as well, exactly like this with the slash at the end: `https://lasdegast-coder.github.io/impact-connect-guide/test/`. Without it, the link in the login email brings a tester to `localhost` instead of to the test website.
2. **The email itself.** Authentication → Emails → **Magic Link**. Set the subject to `Je inlogcode voor Impact Connect / Your sign-in code for Impact Connect` and replace the body with the contents of `supabase/templates/magic_link.html` (open the file, copy everything, paste). The email is in Dutch and English and holds only a code, no link. Decided on 21 December 2026: a mail scanner, as universities often use, can open a link before the student does and so use it up, and a link can open in another tab or browser than the one the student started in. A code has neither problem.

   Then do exactly the same for the template **Confirm signup**: the same subject and the same body. Supabase sends that one, and not Magic Link, the first time somebody signs in, as long as "Confirm email" is on. Leave "Confirm email" on: with it off, an account could be made for an email address without ever opening its mailbox. On 13 December 2026 the subject on `guide-test` was still Supabase's own ("Your sign-in link"), so this step is still to do there.
3. **The sender.** Supabase's built-in sender is meant for testing: it sends two emails per hour, they can land in spam, and it only delivers to the email addresses of the members of your Supabase organization (Organization settings → Team). Fine for the test project as long as only you log in there. A colleague who is not in that team gets no login email, on your Mac or on the test website. So set up your own sender on `guide-test` too before colleagues test. Before real students use the live project, set up your own sender under Project Settings → Authentication → **SMTP Settings**. Two good options:
   - **Your Google Workspace mail:** host `smtp.gmail.com`, port 587, the full email address as the user, and an app password for that account as the password (https://myaccount.google.com/apppasswords, and 2-step verification must be on). Google allows about 2,000 emails a day this way. The login emails also land in that mailbox's Sent folder. This is what `guide-test` uses since 13 December 2026, with the team's own mailbox. A login on the test website worked that day. Do the same on `guide-live` before students use it.
   - **An email service** such as Resend or Postmark: create a free account, verify your domain there, and copy the SMTP host, port, user and password they give you. Free tiers cover a pilot easily.

   Either way: the SMTP password goes into the Supabase dashboard only, never into the chat or the code. After saving, raise Authentication → Rate Limits → "emails sent per hour" to about 100.

The login itself needs no code changes when you switch senders.

---

## 6. The "Plan adviesgesprek" button (Phase 2)

Not possible yet: it waits for the address of the team's conversation-request form (the Apps Script web app behind it) and the names of its fields. Until then the button saves the request in the database and, on the test project, tells you it was not sent.

When the details are there:

1. I fill in the field names in `supabase/functions/talk-request/deliver.ts`.
2. You add a secret named `TALK_REQUEST_URL` with the form's address in **each** project: **Edge Functions → Secrets**. The address goes into Supabase only, not into the chat or the code.
3. We send a test request from the test project and check that it arrives in the conversation-request sheet, with the analysis.

---

## Later phases (not now)

- **Phase 1:** an Apps Script in your Google account for the data sync. I'll write it and you paste it in.
- **Phase 4, only if the team keeps companies** (PLAN.md, section 10, decision 1): an Exa account for the company search.
