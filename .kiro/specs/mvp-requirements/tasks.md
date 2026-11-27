# Implementation Plan

Spec: `mvp-requirements`. Built from `requirements.md` (R1 to R17, OD-1 to OD-35) and `design.md`. Status: DRAFT for team review. Yash asked on 2026-11-23 to move to implementation. Nishita's review items (OD-35 Cuts 3 and 4, OI-14 and others) are tracked on GitHub issue 1, and none of them blocks the first phases.

## How to use this plan

- Work **one task at a time**. Do not build anything outside the task you are on. A task is done only when its "Done when" check passes.
- Owners: **(Yash)** database, security rules, functions, AI and deployment. **(Suchith)** screens and components. **(Nishita)** content and wording. **(Team)** shared. **[human]** means the task is not for Kiro to run.
- Dates are **proposed targets**, not estimates. The submission deadline is **Dec 4, 2026, 2:00 pm PT** (4:00 pm CT, 5:00 pm ET). We plan to submit by the evening of Dec 3. The **Dec 1 checkpoint** is task 6.1.
- Tests marked **(required)** are part of the task. Optional property tests are tagged `*`. We never cut the security-rule tests.
- Fallback tags, in the cut order agreed in OD-35: **[F1]** night view, **[F2]** live bar cards, **[F3]** helper view polish, **[F4]** R13 caregiver entry down to seed only. **Never cut:** security-rule tests, the escalation notice, the two OD-2 scenarios, seed and reset, scenario-card guidance.
- All data is fictional. No secrets in the repo. All text follows `terminology-and-copy.md` and `product-safety.md`.
- Blocked by a decision: **OD-18** (license) affects 0.9 and 6.6. **OI-1** (red-flag rules) and **OI-13** (wording) are needed before 4.3 and 4.4 are final. Build with the safe defaults in `design.md` until Nishita answers.

## Tasks

- [ ] 0. Foundations (Nov 23 to Nov 25)

  - [x] 0.1 Check the toolchain and pin versions (Yash)
    - Check that the installed Node (26.4) works with the Next.js version we choose. If it does not, pin the current Node LTS in `.nvmrc`. Install the Supabase CLI with Homebrew. Confirm Docker runs.
    - Done when: `node -v` matches `.nvmrc`, `supabase --version` prints a version, and `docker ps` works.
    - _Requirements: NFR-11_

  - [x] 0.2 Scaffold the app (Yash)
    - Create the Next.js project (App Router, TypeScript, Tailwind) at the repo root. Add ESLint and Prettier. Add `.env.example` with variable names only. Make sure `.gitignore` excludes `.env*` and does **not** list `.kiro`. Add a README with run instructions.
    - Done when: `npm run dev` serves a page at 360 px, `npm run build` passes, and `git check-ignore .kiro` returns nothing.
    - _Requirements: HC-2, HC-3, NFR-1, NFR-6_

  - [x] 0.3 Set up the local database (Yash)
    - `supabase init` and `supabase start`. Create the `supabase/migrations` folder and a `seed/` folder with the structure from the design. Add scripts `db:reset` and `db:test`.
    - Done when: `npm run db:reset` recreates an empty local database with no errors.
    - _Requirements: NFR-6, NFR-11_

  - [ ] 0.4 Create the shared constants file (Suchith, with Nishita)
    - One file, `src/content/standard-texts.ts`, holds the guidance disclaimer, escalation notice, demo banner, tags note, trend note, the fixed "A new or sudden change means contacting the person's clinician" step, and the enum labels. Use the draft wording from `terminology-and-copy.md`. Mark it "draft, Nishita approves".
    - Done when: no screen contains these texts as literals, a script lists every constant for Nishita to review, and a reading-level check reports each text at about 8th grade or lower.
    - _Requirements: 7.10, 6.5, 8.6, 4.10, S-3, R12.4, NFR-3, S-1_
    - Status 2026-11-23: the file `src/content/standard-texts.ts`, the review script (`npm run texts:report`) and the review page `docs/review/standard-texts-review.md` are done, and the script finds no copies of these texts in other code. **Left open:** Nishita approves the wording (all texts are still drafts), and 2 safety texts (the disclaimer, grade 9, and the escalation notice, grade 16.5) and 2 support-level descriptions read above grade 8. Leave this task unticked until she decides. Proposed simpler wording for those four texts is in `docs/review/standard-texts-proposals.md` (2026-11-24), for Nishita to decide on; no live text changed.

  - [x] 0.5 Add the day theme tokens (Suchith)
    - Define the day colour tokens as CSS variables in the Tailwind config, including the `border` token. Build every component on tokens only, never on raw hex values. Add the token file with the list of allowed color pairs.
    - Done when: a unit test passes for every allowed day pair (text 4.5 to 1, borders and focus 3 to 1).
    - _Requirements: 17.2, 17.3, 17.4, A-3_
    - Status: done in PR #18. The `border` token is still "proposed" in `design.md` and waits for Nishita. The night values come at the Dec 1 checkpoint (OD-35).

  - [ ] 0.6 Build the app shell and safety components (Suchith)
    - AppShell, BottomNav, DemoBanner, EscalationNotice, Disclaimer, InfoLabel (Recorded, Pattern noticed, Suggestion), AccessDenied, ErrorState (shows a reference ID), DraftSaveIndicator. 44 by 44 px targets. The demo banner shows on every screen that shows person data.
    - Done when: each component renders at 360 px with keyboard focus visible, and the escalation notice renders even when the rest of a page fails.
    - _Requirements: 12.4, 3.6, E-7, E-8, NFR-1, NFR-2, A-2, E-1, E-2_
    - Status 2026-11-24: built, in review, not ticked until the open items below are done. Checked at 360 px with a keyboard tab-through (every stop has a visible focus ring, targets are at least 44 px) and with a forced page failure (the escalation notice, a reference ID and the disclaimer still show). **Still open:** (1) no screen-reader test, (2) no production-build check of the error page, because the preview route `/dev/components` returns 404 in production, (3) the bottom-nav links go to pages that do not exist yet, (4) E-2 (keep entered data) applies once forms exist, (5) the new interface labels in `src/content/ui-labels.ts` are drafts for Nishita (the error text no longer says entries are kept, because drafts are not saved yet, E-4). Browser-side error references are now logged through `/api/report-error` (E-8), and the reference no longer needs HTTPS.

  - [ ] 0.7 Build the info point (Suchith)
    - `InfoPoint` is a button with `aria-expanded` and `aria-controls`. It opens on tap or on Enter or Space, not on hover and not on bare focus. It stays open until dismissed by a close button, a tap outside, or Escape, and focus returns to the button.
    - Done when: a keyboard-only test and a touch test both pass.
    - _Requirements: 17.5, A-2_

  - [x] 0.8 Add the safe logger and error handling (Yash)
    - A logger that never writes patient free text. Unexpected errors show a reference ID and no stack trace.
    - Done when: a test that logs a sample note finds none of its text in the log output.
    - Status 2026-11-23: built. `src/server/safe-log.ts` accepts only allow-listed fields (ids, route, code, status, latency, error reference). Events, routes and codes must be on fixed lists (after Suchith's review: a pattern let a space-free path such as `/people/margaret-bath-ring` through). Any other value is redacted. `src/server/report-error.ts` returns a reference such as `RES-7K2M9QXD` and never reads the error's message or stack. ESLint now forbids `console` in `src/`. Eight tests pass. **Still open:** the global error screen that shows "Something went wrong. Reference: …" (Suchith, with the wording in the shared texts file), and the one-time check of the hosting platform's logs (host not decided, OD-34) and Supabase's logs (task 0.12).
    - _Requirements: P-4, E-8_

  - [x] 0.9 Set up CI checks (Yash)
    - GitHub Actions: lint, type check, unit tests, secret scan, a banned-wording scan (diagnosis, medication advice, deception, outcome claims, judgmental labels), and a dependency-license scan. The license rule is finished once OD-18 is decided.
    - Done when: a pull request with a fake secret fails CI, and a clean pull request passes.
    - Status 2026-11-23: done and tested on GitHub. Pull request #4 (clean) passed both jobs. Pull request #5 (a fake `sb_secret_` string and a banned phrase) failed the Secret scan job and the Banned-wording step, and was closed without merging. Actions are pinned to commits and gitleaks 8.30.1 is checksum-verified. **Still open:** (1) the dependency-license policy is a draft until OD-18 is decided, (2) the repository is private on a free plan, so GitHub cannot require these checks before a merge, (3) gitleaks skips obviously sequential placeholder text, so a real secret is caught but a fake like `abcdef0123…` is not, (4) no deployment workflow is planned: the host deploys from GitHub, and production should be published only from a `release` branch or by hand (see 0.12).
    - _Requirements: HC-10, HC-12, S-2, S-9_

  - [ ] 0.10 Add Kiro hooks and a git pre-commit backup (Yash)
    - Hook 1: scan for secrets and real-looking personal data before a commit (`gitleaks` is installed locally and `.gitleaks.toml` exists from 0.9). Hook 2, the usage-log reminder, was written by Suchith in pull request #3 as a `Stop` hook and checked against Kiro's hook documentation on 2026-11-23, so it is not part of this task once that pull request is merged. Add a plain git pre-commit hook as a backup for hook 1. Record what worked and what did not in `docs/kiro-usage-log.md`.
    - Done when: committing a fake key is blocked, and the usage-log reminder appears when a turn ends without a log entry.
    - _Requirements: HC-7, HC-10_

  - [x] 0.11 Build the security-rule test harness (Yash)
    - A harness that creates one circle with five people: owner, family caregiver, professional helper, non-member, removed member. Each test signs in through the real auth API so the rules run with a real token. Add a CI check that fails if any table has row-level security off.
    - Done when: the harness runs one sample read for each person, and the non-member and removed member receive no rows.
    - Status 2026-11-23: built. `supabase/rls/harness.ts` creates the five people with random one-time passwords, signs each in through the Auth API and gives each a client with their own token. It reads keys only from `supabase status` and refuses any non-local URL. There are no app tables yet (they come in 1.1), so `sample-read.test.ts` uses a **temporary fixture** (two tables and a live membership check) that exists only during the run (decided with Yash). The removed member is removed after signing in. `supabase/tests/01_rls_enabled.test.sql` fails if any table in `public` has row-level security off. A new CI job "Database" runs both. Checked by planting faults: a table without row-level security failed the pgTAP check, and an open policy failed the non-member and removed-member reads. **Task 1.1:** point the sample read at the real tables and delete the fixture.
    - _Requirements: 2.2, 2.3, E-3, NFR-12_

  - [ ] 0.12 Deploy a skeleton and add health checks (Yash) (host decided: Netlify Personal and Supabase Pro, OD-34)
    - Hosted auth setting (from the #39 review): in Authentication settings, set the minimum password length to 12 and turn off the character-type requirement. `supabase/config.toml` covers the local stack only.
    - After the team decides the host, deploy the skeleton with a `GET /api/health` route. Add a scheduled GitHub Action that calls it and touches the database every few days, and a daily health check on the demo URL. Run both from GitHub Actions, not from the host. **No deployment workflow of our own (decided 2026-11-23):** once connected to GitHub the host deploys by itself, so we only choose what it deploys. Publish production from a separate `release` branch or by hand (at the Dec 1 checkpoint and before submission), keep previews off, and apply database migrations and `demo:reset` by hand. Reasons: judges see whatever is live until Jan 29 (HC-4), each production deploy costs 15 Netlify credits, and the host never touches the hosted database. The exact host setting names are not yet checked.
    - Done when: the skeleton URL responds from a signed-out browser, and the scheduled job runs once on its own.
    - Status 2026-11-25: code built, in review; not ticked until the done-when is shown on the live site. `GET /api/health` (`src/server/health.ts`) calls the database's `health_ping()` as a signed-out visitor and returns only `{"status":"ok"}` or `503 {"status":"error","code":"DB_UNAVAILABLE"}`, never a message (checked locally both ways, and the log line holds no key). `health_ping()` is the one function signed-out visitors may call, and the database check allows exactly that one. `netlify.toml` builds only the `release` branch, so other pushes spend no credits. `.github/workflows/health.yml` checks the health route and the home page daily from GitHub once the repository variable `DEMO_URL` is set. README "Deploying the demo" has the runbook: Netlify settings, `supabase db push --remote` and `supabase test db --remote` (the CLI's current flag is `--remote`, not `--linked`), and publishing with `git push origin main:release`. Checked in Netlify's docs: functions run in US East (Ohio), and on Node 24 unless the build's Node version is a supported Lambda runtime, so `AWS_LAMBDA_JS_RUNTIME=nodejs24.x` is set in the UI. `@supabase/supabase-js` moved to runtime dependencies (Suchith's note on #10). **Still to do (Yash):** link the site and set its environment, then, once the stack is merged, push the migrations, run the hosted database checks (including whether the `auth.sessions` sign-in trigger was allowed), publish `release`, set `DEMO_URL`, and see the schedule run once. **After Suchith's review of #31:** the workflow comment and README now say a scheduled workflow's failure notice goes to whoever last changed the `cron` line (keep Actions notifications on), and the README notes GitHub's 60-day switch-off for scheduled workflows in public repos. The pgTAP exception matches `public.health_ping()` exactly (a planted same-name function that `anon` could run failed it). The database call aborts after 5 seconds, and `supabase/rls/health.test.ts` checks the success path as a signed-out visitor. **Hosted check 2026-11-26 (read-only queries, because `pgtap` is not installed there):** every table has row-level security, signed-out visitors and signed-in people have no table write rights, every view runs as the caller, the sign-in audit trigger on `auth.sessions` is enabled and wrote an entry for a real sign-in, the sign-up hook refused a sign-up without an invite, and admin-created demo accounts got through. Signed-out visitors may execute `health_ping()` and Supabase's own `rls_auto_enable()`; the second is the event-trigger function behind the "automatic RLS" setting, which PostgreSQL refuses to call directly and the API does not expose, so it is accepted, and the pgTAP check now skips event-trigger functions.
    - _Requirements: HC-4, NFR-4, NFR-5_

  - [x] 0.13 Create the safety-reviewer custom agent (Yash)
    - Use Kiro's custom agent feature. The agent reads `product-safety.md` and `terminology-and-copy.md`, reviews UI copy, library text and guidance text, and returns each violation with the file and line. It is a check and not an approver, and Nishita still approves wording. Run it on the shared constants file and log what it found.
    - Done when: the agent flags a planted banned phrase ("noncompliant") and finds nothing in clean text.
    - Status 2026-11-23: done. `.kiro/agents/safety-reviewer.md` (Markdown format from kiro.dev/docs/custom-agents, read-only tools, no MCP or powers). Planted text: "noncompliant" flagged. Clean text: `SAFETY_REVIEW: CLEAN`. On `src/content/standard-texts.ts` it found two issues in one draft heading, "Possible causes I checked (not a finding)": it uses the banned term "finding" and frames the checks as causes. It also raised, without counting them, "Entered from clinician or care team" (glossary has "a clinician"), the tags "Agitation" and "Wandering or exit-seeking", and the "not done" choices. All go to Nishita, who owns the wording. Nothing was changed.
    - _Requirements: HC-7, S-2, S-9, 4.10_

  - [x] 0.14 Try the Supabase MCP server (Yash)
    - Configure MCP only when asked, and ask before editing the MCP settings. Use a local project only, read-only if possible, and never give it the service-role key of a hosted project. Test whether it can show the schema and the row-level security policies, and log whether it helped or why it did not. This is unverified until tested.
    - Done when: the usage log records what it could read, what it could not, and whether we kept it.
    - Status 2026-11-23: done, kept. `.kiro/settings/mcp.json` connects to the local stack's built-in MCP server (`http://127.0.0.1:54321/mcp`) with `read_only=true` and only the `database`, `debugging` and `development` tool groups (`docs` dropped after Suchith's review, because it returns third-party pages), no key or token, nothing auto-approved, and `get_publishable_keys` off. Yash pasted the file in, because Kiro blocks agent writes to `.kiro/settings/`. It could read: tables with columns and row-level security status, the policies (through `pg_policies`), and the security advisor, which flagged a planted table with row-level security off. It could not write: `delete` and `create table` failed, and a query could not switch read-only off. **Limit:** the read-only database role skips row-level security and can read every row, including `auth.users`, so this server stays local with fictional data and is never pointed at a hosted project. It does not replace the persona tests in 0.11.
    - _Requirements: HC-7, NFR-6_

  - [x] 0.15 Check Kiro powers (Yash)
    - List the powers available in the IDE. Use any that fit (for Supabase, testing or accessibility) and log whether each helped. (The registry was checked on 2026-11-23; see the status line.)
    - Done when: the log has a paragraph that names each power tried, or says none fit.
    - Status 2026-11-23: done. Checked the registry at kiro.dev/powers. Tried the Supabase Local Development power (supabase-community/kiro-powers, MIT). It added a second MCP server to the local database **without read-only mode**; Yash disabled it so the read-only server from 0.14 stays the only connection. Only 2 of its 12 guides installed (the other 10, including the row-level security guide, are symbolic links that the installer skipped). Its database guide loads, but it advises changing the schema with SQL first and generating migrations afterwards, which is the opposite of our migration-first design, so our specs win. Skipped: BrowserStack and Kane CLI (paid outside accounts), Netlify (hosting not decided, OD-34). After Suchith's review: the power's schema-first guide should not be active during row-level security work, so Yash uninstalled it on 2026-11-24 (Kiro confirmed its MCP tools were gone and the read-only server still answered). Reinstall only for a deliberate test. **Teammates:** if you install it, turn off its own MCP server (`power-supabase-local-supabase`), because it has no read-only mode.
    - _Requirements: HC-7_

- [ ] 1. Access and the person (Nov 24 to Nov 26)

  - [x] 1.1 Create the access tables and rules (Yash)
    - One migration: care circles, user profiles, memberships (role, `can_verify_medication`, `is_away`), invitations (no email column), consents (purposes, with AI assistance as a separate opt-in), `is_member()` and `has_role()`. Deny by default. Last-owner trigger.
    - Done when: the five-person harness shows every table returns nothing to the non-member and the removed member.
    - Status 2026-11-24: built, in review. Migration `20261124024939_access_tables.sql`: `user_profiles`, `care_circles`, `memberships`, `invitations`, `consents`, `is_member()`, `has_role()`, `shares_circle_with()` and the last-owner trigger. Supabase grants `anon` and `authenticated` full rights on new tables by default, so the migration revokes that default and grants SELECT only. Row-level security is forced on every table. No app role can write yet; writes come as functions in 1.5. The invite code hash is not readable by anyone. The temporary fixture from 0.11 is deleted, and `supabase/rls/access.test.ts` now reads the real tables (28 tests), and the database check also fails on unforced row-level security or any write right for the app roles. Planted faults (an open policy, a removed member seeing their own row, no last-owner trigger, a write grant, unforced row-level security) each failed a test. After Suchith's review: new functions are no longer executable by everyone by default (a probe showed the per-schema revoke did not remove PostgreSQL's database-wide default), the database check now also fails on any function `anon` can run and on column-level write grants, and the last-owner rule also covers moving the owner's row to another circle. **Choices confirmed by Yash 2026-11-24:** (1) no `memberships.status` column, because `removed_at` already marks an active member; (2) family caregivers read the whole member list, helpers only their own row; (3) consents are owner-only, so guidance will need a narrow function for the consent flags; (4) the non-member and removed member still read their own `user_profiles` row, which is not circle data; (5) `user_profiles` rows are created at sign-in (1.4).
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, E-3_

  - [x] 1.2 Create the audit log (Yash)
    - Append-only `audit_log`. Audit entries come from triggers and server-called SECURITY DEFINER functions, never from client rows. Cover every action listed in R2.8.
    - Done when: an update or delete on `audit_log` is rejected for every role, and each listed action creates one entry.
    - Status 2026-11-24: built, in review. Migration `20261124030336_audit_log.sql`: `audit_log` with an `audit_action` enum of every action in the design, a writer `write_audit()` that no app role can call, and triggers that reject UPDATE, DELETE and TRUNCATE for every app role, `postgres` and the service role (a database superuser, which only Supabase holds on the hosted project, could still disable them). Triggers write `sign_in` (a new row in `auth.sessions`; no IP address or browser details), `member_invited`, `invite_accepted`, `member_removed`, `role_changed` and `consent_changed`. The owner reads the circle's entries, and each person reads their own sign-ins. `supabase/rls/audit.test.ts` has 9 tests, and four planted faults each failed one. **Actions added later, with their tables:** `profile_edited` and `clinician_instruction_edited` (1.6), `routine_template_saved` and `medication_administration_verified` (2.1, 2.2), the handoff actions (3.7), `guidance_requested` (4.1), `doctor_visit_confirmed` (P1). `suggestion_accepted` and `suggestion_rejected` come with the P1 `suggestions` table (design, P1 content). An earlier note here called this a gap; it was not. **Not built:** the demo-reset exception (OI-9), which comes with `reset_demo()`. **Unverified:** that the hosted project allows the trigger on `auth.sessions` (it works locally); check it in 0.12, and if it is refused, write the sign-in entry from `POST /api/auth/after-sign-in` (1.4) instead. **After Suchith's review:** a failed sign-in entry no longer blocks the sign-in (the trigger catches the error), one update that removes a member and changes the role writes both entries, and tests now cover entries outliving their circle and the consent metadata. **Decided by Yash 2026-11-24 (option A):** if the sign-in entry ever fails, the person still signs in and that one sign-in goes unrecorded, rather than being locked out; a warning with only the error code goes to the database log. Sign-ins stay personal (owners do not see members' sign-ins).
    - _Requirements: 2.8, 2.9, NFR-8_

  - [x] 1.3 Create provenance and history (Yash)
    - Author, time and source type on every editable table, and the `capture_version()` trigger with `record_versions`.
    - Done when: editing a profile field keeps the previous value readable with editor and time.
    - Status 2026-11-24: built, in review. Migration `20261124210520_provenance_history.sql`: `source_type` enum, `set_provenance()` (author from the signed-in user, `created_*` unchangeable, version check for E-5), `capture_version()` and append-only `record_versions`. **Profile tables come in 1.6**, so the done-when is shown on `consents`, the one existing table on the design's history list: an edit keeps the old value readable with editor and time (`supabase/rls/history.test.ts`, 11 tests; four planted faults each failed). 1.6 attaches the same two triggers to the profile tables and repeats the done-when there. **Changes from the design, to confirm:** (1) the design lets every circle member read `record_versions`, which would show old consent records to helpers; instead each table's history follows that table's own read rule through `can_read_history()`, and a table not listed there has no readable history; (2) `handoff` added to the source types, because the design uses it for handoff profile notes but left it out of the list; (3) an update that changes nothing writes no version. **For later writers:** every writer function takes `p_expected_version` and sets `version = p_expected_version`, because an update without it skips the check (1.5 and later). Functions that write a clinician or seed source type set `resilience.trusted_source` for the transaction. **After Suchith's review:** signed-in people cannot choose a clinician or seed source type, the source type never changes on update, a no-op update no longer bumps the version, and a test shows a signed-in editor overrides a spoofed `updated_by`.
    - _Requirements: 3.3, 4.11, 6.11, section 4.3_

  - [ ] 1.4 Build sign-in and the onboarding guard (Yash, Suchith)
    - Supabase Auth sign-in screens and `POST /api/auth/after-sign-in`. Server middleware sends any owner, family caregiver or helper without all four onboarding parts to `/onboarding`. Database access never depends on onboarding.
    - Invite-only sign-up (OD-39, decided by Yash 2026-11-25): the invite page offers "create account" and "sign in". "Create account" calls Supabase sign-up with the invite code in the user metadata, and a Before User Created hook (a Postgres function) rejects the request unless the code is valid (not used, cancelled or expired). After sign-in the page calls `accept_invitation()`. The app never uses the service-role key. Turn email confirmation off on the hosted project and register the hook there (Authentication → Hooks). To verify: whether the hook also runs for accounts the seed creates through the admin API (if it does, it must let those through without a spoofable marker), and that the function is callable only by Supabase Auth, not through the API.
    - Done when: a user with unfinished onboarding reaches only onboarding, sign-out and the safety information, while a direct query to the database still follows the normal rules. A sign-up without a valid invite code creates no account, a sign-up with one does, and `npm run demo:reset` still creates the demo accounts.
    - Status 2026-11-25: **Yash's half built, in review; screens not started (Suchith), so unticked.** Migration `20261125070000_signin_and_onboarding.sql`: `hook_require_invite()` (Before User Created hook, registered in `supabase/config.toml`; callable only by Supabase Auth), a trigger that gives every new account its `user_profiles` row (display name from sign-up, else the part of the email before @), `onboarding_progress` with `complete_onboarding_part()` and `my_onboarding_complete()`. App: `@supabase/ssr` (MIT), `src/proxy.ts` (Next.js 16's renamed middleware: refreshes and verifies the session with `getClaims()`, then applies `src/server/route-guard.ts`), `src/server/supabase.ts`, `POST /api/auth/after-sign-in`. Tests: `supabase/rls/signup.test.ts` (10: plain, used, cancelled, expired, made-up and spoofed sign-ups refused with no account created; a valid code creates the account, its profile row and lets it join; nobody can call the hook through the API; onboarding needs all four parts, keeps the first time, and no data policy depends on it), `src/server/route-guard.test.ts` (6), and the matrix now covers the new table and functions. Four planted faults each failed. Checked on a running build against the local database: signed-out pages go to sign-in with a return address and API calls get 401, a forged cookie counts as signed out, a new person reaches only onboarding (pages) and gets 403 (API), and after four parts everything opens. **Found:** locally the hook does not run for accounts created through the admin API; the seed and harness still set `app_metadata.resilience_seed`, which a sign-up cannot set, in case the hosted project differs. **For Suchith:** `/sign-in`, `/invite/[code]` (create account passes `invite_code` and `display_name` in the sign-up's `options.data`, then calls `accept_invitation` and refreshes the session so the access token no longer holds the code), `/sign-out` and `/onboarding/[part]` (calls `complete_onboarding_part`); after sign-in, call `POST /api/auth/after-sign-in` and go to its `next`. **After Suchith's review of #33 (Yash chose option B, 2026-11-25):** one code creates at most one account. The hook records the first sign-up as `invitations.claimed_by` and refuses later sign-ups with the same code while that account exists; a claim whose account was never created does not use up the code. Only the claiming account can accept a claimed invite, and `accept_invitation()` removes the plain code from that person's user metadata. 3 more tests (13 in `signup.test.ts`); two planted faults (the hook ignoring claims, and accepting without the claim check or the clean-up) each failed. **Invites locked to an email (Yash chose option B, 2026-11-25):** `invite_member(p_circle_id, p_role, p_email)` now needs the invitee's email address and keeps only a SHA-256 hash of it (`invitations.email_hash`; no email column). The hook and `accept_invitation()` both require the account's email to match, ignoring case and spaces. Email is not confirmed (OD-28), so this stops someone who finds a link without knowing the invitee's address, not someone who has both. The claim check is now a second line of defense and is tested by calling the hook directly. 2 more tests (15 in `signup.test.ts`, 179 in total); three planted faults (no email check in the hook, none in accept, no email validation) each failed. **For Suchith:** InviteForm (1.5) needs an email field, and the invite page should tell the person to use that address. **Hosted:** register the hook and turn email confirmation off (0.12), and check that `accept_invitation()` may update `auth.users` there (it can locally).
    - _Requirements: 2.1, 1.1, E-9, 2.4_

  - [ ] 1.5 Build member, invite and consent management (Yash, Suchith)
    - Functions: `invite_member` (one-time link that expires), `accept_invitation`, `remove_member`, `change_role`, `save_consent`. Owner screens: MemberList, InviteForm, ConsentForm, AuditTable. Removing a member ends access immediately and keeps earlier entries attributed.
    - Done when: an invite link works once, an expired link is refused, and a removed member's next request returns nothing.
    - Status 2026-11-25: **functions built, in review (Yash); screens not started (Suchith), so unticked.** Migration `20261125034623_member_functions.sql`: `invite_member`, `accept_invitation`, `remove_member`, `change_role`, `save_consent`. Each checks the signed-in user and role inside and gives one plain refusal ("You don't have access.") for missing and forbidden records (E-3). Unknown, used, cancelled and expired invite codes get one message too. Decided by Yash 2026-11-24: links last 7 days, an owner may invite an owner, family caregiver or professional helper (no clinician), and removing a member cancels their open invites. From Suchith's review notes: `save_consent` revokes the old consent in the same transaction and a unique index allows one current consent per circle; a database check fails on any function signed-in users can call that is not on a fixed list. `supabase/rls/members.test.ts` (15 tests, as signed-in people through the API) shows all three done-when points; four planted faults each failed a test. **Not built:** circle creation (seed only, OD-28), so time-zone validation waits for it; the helper's separate medication grant. **For the screens:** the error `hint` tells cases apart in tests only; show the message. **After Suchith's review of #23:** `accept_invitation()` refuses an invite whose sender is no longer an active owner, so a demoted or removed owner's invites stop working (hint `invite_sender_not_owner`); `save_consent()` refuses a future consent date; and the migration comment now says hints reach every API caller, so a hint must never tell a missing record from a forbidden one. 2 more tests; a planted fault for each failed. The screens map hints and codes to wording in `src/content` (Suchith).
    - _Requirements: 2.4, 2.5, 2.6, 2.7, 2.9_

  - [ ] 1.6 Build the profile and care instructions (Yash, Suchith)
    - `person_profiles`, `profile_fields` (with `review_status`, `helper_visible`, `usable_for_guidance`), `clinician_instructions` with `save_clinician_instruction`, and a column-limited view for helpers. Screens: the profile with the preferred name first, the "what matters to me" field, and a separate section "Entered from clinician or care team" with no write path from guidance or suggestions.
    - Done when: a helper sees only the helper-visible fields, and no guidance or suggestion code path can write to care instructions.
    - Status 2026-11-25: **database and guard built, in review (Yash); screens not started (Suchith), so unticked.** Migration `20261125040746_profile_and_care_instructions.sql`: `person_profiles` (preferred name, fictional only, no risk score), `profile_fields` (one row per field, `review_status`, `helper_visible`, `usable_for_guidance`), `clinician_instructions` (source note "Entered from clinician or care team", `confirmed_by` and `confirmed_at` required, no write policy). Functions: `save_person_profile`, `save_profile_field` (owner or family caregiver), `set_profile_field_sharing` and `save_clinician_instruction` (owner only, version checked). Provenance, history and audit from 1.2 and 1.3 are attached, and audit metadata holds keys only, never the text. Done-when: a helper reads only fields that are helper-visible and confirmed (`supabase/rls/profile.test.ts`, 16 tests, five planted faults each failed); `scripts/lib/care-instructions-guard.mjs` fails if guidance, suggestion or AI code mentions care instructions, or if any file not on its allow list calls `save_clinician_instruction` (a planted file in `src/server/guidance/` failed it). The same tests show 1.3's done-when on a real profile field. **Choices confirmed by Yash 2026-11-25:** (1) new "Known context" fields start hidden from helpers, other groups visible, and no field is usable for guidance until the owner says so; (2) helpers see only confirmed fields, so intake drafts stay hidden; (3) the medication schedule reference cannot be entered from the app in P0 (seed only, OD-35); (4) no separate column-limited helper view: the design's "view is the only path" does not work with `security_invoker` views, which the database check requires, and profile fields have no sensitive columns, so the row rule is the control; handoffs (3.7) will need a function instead; (5) helpers do not read profile history. **Not built:** deleting fields or instructions, and confirming intake drafts (2.4). **For the screens:** add the owner's care-instructions server file to `ALLOWED_WRITERS`. **After Suchith's review of #27:** every care instruction now records who recommended it and when (`recommended_by`, `recommended_on`, both required, also on the seed path), because the safety rule says a clinician-entered medication reference is shown with both. `save_clinician_instruction()` takes them and refuses a missing name or a future date. 1 more test; a planted fault (no recommender check) failed it. **For Suchith:** the profile screen shows "Recommended by <name>, <date>" on each item. **After Suchith's review of #24:** a field moved into "Known context" by an edit is hidden from helpers again until the owner shares it, like a new Known context field; 1 more test, and a planted fault failed it.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.8, S-10_

  - [ ] 1.7 Build onboarding (Suchith, content by Nishita)
    - OnboardingStepper with the four parts, the scenario example, the optional four-checks teaching text, the standard disclaimer, and a "Replay orientation" link. Progress saves per user and stays open to reopen from the menu.
    - Done when: a new user completes four parts in about five minutes of reading and the completion time is recorded. Nishita approves the text.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.6, 1.7, 1.8, 1.5_

  - [x] 1.8 Add the security-rule tests for phase 1 (Yash) **(required)**
    - Persona tests for every table and view from 1.1 to 1.6, including removal in the middle of a session, the same response for a missing and a forbidden record, and the audit-log rules.
    - Done when: the whole suite passes in CI.
    - Status 2026-11-25: built, in review. `supabase/rls/matrix.test.ts` (66 tests) puts the phase-1 permission matrix in one place: reads for every table and person, history per table, a signed-out visitor, a missing and a forbidden record answering the same (every table with a uuid id, and the write functions), direct insert, update and delete refused on every table for every person, each write function refused for the wrong roles and for a missing version (Suchith's note on #21), audit-log rules, and removal in the middle of a session ending access to every table. Its first two tests read the tables and callable functions from the database and fail if any is missing from the matrix, so a later table or function cannot skip it. Five planted faults (a new table, an open read rule, a direct write grant, removal ignored, a family caregiver changing sharing) each failed. The full database suite is 154 tests. CI passed on PR #25 (Checks, Database, Secret scan), 2026-11-25. **After Suchith's review of #25:** E-3 is also tested by role (the helper asking for the hidden profile field, a consent and an invitation by id gets the same answer as for a missing id; a planted role leak on consents failed it), a removed family caregiver's next write is refused in the same session, and the audit test title says what it checks.
    - _Requirements: 2.2, 2.3, 2.5, 2.9, E-3, P-3_

  - [x] 1.9 Write property tests for access (Yash) **(required, because property-based testing is a judged Kiro topic and access rules are where it helps most)**
    - Properties 2, 9, 12 and 13 from the design, using fast-check where the logic is pure. Log any bug a property test finds in `docs/kiro-usage-log.md`, and log it too if none was found.
    - Done when: the properties run in CI.
    - Status 2026-11-25: built, in review. fast-check 4.11 (MIT, dev only). **Property 12 (L)** in `src/server/safe-log.property.test.ts` (unit job): for any fields, values and event name, no generated note reaches the log line, every logged value passed its field's rule, and `reportError` logs nothing from any thrown value. **Properties 2 (B), 9 (I) and 13 (M)** in `supabase/rls/properties.test.ts` (database job), as signed-in people through the API: outsiders get the same answer for real and random ids on every table and the one plain refusal from every write function; for any profile text no audit entry contains it and update, delete or truncate never change the log; and a model-based test runs random sequences of joins, role changes, removals and reads and checks every read against a model of who is active. **Result:** no bug found in the current code. Planted faults were each found with a shrunk counterexample (for example `read(removedMember)` when `has_role` ignored removal). One weakness was in the test itself: the first note generator missed a planted path-pattern fault, the same gap Suchith found by hand in #9, so the generator now also makes path, code, event and no-space notes, and it finds both of his findings. CI passed on PR #26 (unit and database jobs), 2026-11-25. **After Suchith's review of #26:** property 9 now expects exactly one `profile_edited` entry when the text changes and none when it repeats (with profile auditing switched off, it fails; the old `<= 1` passed), the model also checks memberships, consents and the circle's audit entries after each step (a planted consents leak to family caregivers failed it), and one title no longer claims the service role. Property 2's by-role gap is covered by the new E-3 test in 1.8.
    - _Requirements: 2.2, 2.5, 2.8, P-4_

  - [x] 1.10 Seed version 1 and the reset command (Yash)
    - A fictional composite person with a placeholder structure (to be replaced by Nishita's content), the circle, five roles, one consent record with AI assistance off, a library placeholder, and `reset_demo()` with `npm run demo:reset`. The reset refuses to run on a host that is not on the allow-list.
    - Done when: the reset removes the demo circle and everything in it (audit and history entries stay but nobody can read them, OI-9 option B) and recreates the same demo state twice in a row, and refuses to run against a non-demo host.
    - Status 2026-11-25: built, in review. `seed/demo-v1.json` is a **placeholder** fictional persona drafted from section 4.4 (Hal, with Maria as owner, Sam as family caregiver, Denise and Jordan as professional helpers), waiting for Nishita's content (OD-7, risk R-7). It covers the tables that exist: circle, four demo accounts, consent (care coordination and personalized guidance, AI assistance off), profile fields in all four groups with "what matters to me", hearing and heat notes, and care instructions including the seed-only medication schedule reference with no dose text. `content/library/library.json` is the empty library placeholder. `npm run demo:reset` (`scripts/demo-reset.mjs`) refuses any host not on `DEMO_RESET_ALLOWED_HOSTS` before any request, sets up the accounts with passwords from the environment and calls `reset_demo()`, which replaces the circle in one transaction and writes a `demo_seeded` marker. **OI-9, option B (Yash 2026-11-25):** the reset never deletes audit or history entries; it recreates the circle under a new id, so old entries are unreadable. Done-when shown in `supabase/rls/reset.test.ts` (two resets give the same state, the old circle's data is gone, a non-allowed host is refused and nothing changes) and `scripts/demo-reset.test.mjs`. Three planted faults each failed a test. **Interpretation:** "five roles" read as the five people of the harness; the seed has the three P0 roles (owner, family caregiver, professional helper) in four accounts, and the clinician login is P1. **Later, with their tasks:** routine, shifts, handoffs, observations, the second "General guidance only" circle, judge accounts with onboarding complete (1.4, 1.7) and the library import (4.2). **After Suchith's review of #27:** the reset finds the old circle by a fixed key (`care_circles.demo_key`, set only by the seed) instead of its name, so a renamed persona cannot leave a second circle; a test renames the circle between resets, and putting the name match back failed it. Each seeded care instruction says who recommended it and when (placeholder "Dr. Patel's office (fictional)", 2026-11-01, for Nishita to replace in seed v2). The done-when now says audit and history entries stay. **Known, left as is:** the demo accounts are updated, not recreated, so their own earlier sign-in entries carry over between resets. Recreating them would cut them off from those entries, and the entries are fictional. **Checked:** the invite-only hook does not run for admin-created accounts locally, and the seed marks them anyway (#34, where the reset tests pass with the hook on).
    - _Requirements: 12.1, 12.2, 12.3, HC-10, NFR-7_

- [ ] 2. Plan, tasks and intake (Nov 25 to Nov 28)

  - [x] 2.1 Create the plan and task tables (Yash)
    - `routine_templates`, `task_definitions` (with `origin`, `valid_from`, `valid_to`, `is_medication_related`, a category for meals), `task_entries` with separate `status` and `support_level` enums. CHECK: a support level is allowed only for `completed` or `needs_follow_up`. `not_done_choices` as a list of up to three values, allowed for `declined`, `postponed`, `not_attempted` and `needs_follow_up`. `medication_entry_type`, `medication_concern`, `client_id` and `version`. The `medication_administrations` view.
    - Done when: the database rejects a support level on `declined`, rejects four choices, and counts only verified entries as administered. Saving a routine template writes one `routine_template_saved` audit entry (R2.8, review on #16).
    - Status 2026-11-26: **done, merged 2026-11-26 (#43), on the hosted project too.** The `choices_offered` drop (#44) reaches the hosted project only when `supabase db push --remote` runs after #44 merges. Migration `20261126060000_plan_and_tasks.sql`: `routine_templates` (one active per circle), `task_definitions` (with `origin`, `valid_from`, `valid_to`, `is_medication_related`, and a `category` enum `meal`, `personal_care`, `activity`, `rest`, `other` for the Meals tile), `task_entries` with separate `task_status` and `support_level` enums and the CHECKs from the design, `not_done_choices` (1 to 3 distinct values, only for declined, postponed, not attempted and needs follow-up), `med_entry_type`, `medication_concern`, `client_id` (unique per circle) and `version`, and the `medication_administrations` view (verified entries only). Triggers: same circle for task and routine, and for entry and task; a medication entry type only on a medication task; `administration_verified` only by a member with `can_verify_medication` (owner and family caregiver by default, a helper only when granted); audit entries `routine_template_saved` and `medication_administration_verified` with ids and flags only; provenance and history on all three tables, readable by every active member. **No API writes yet:** reads only, and the writer functions come in 2.2. `shift_id` gets its foreign key with shifts (3.6). Tests: `supabase/rls/tasks.test.ts` (15) and the 1.8 matrix now covers the three tables and the view; 219 database tests pass. Five planted faults each failed (support level on any status, four choices, the view counting every medication entry, no routine audit, no verify check). **To confirm:** the category list. **Stacked on #34**, because `can_read_history()` is redefined in full by each task (1.6 adds the profile tables) and the 1.8 matrix must list every table; branched from `main`, it would have dropped the profile history rules. **2026-11-26:** `choices_offered` dropped by migration `20261126170000_drop_choices_offered.sql`, because Nishita removed the tile (#42, OI-14).
    - _Requirements: 4.3, 4.4, 4.5, 4.6, 4.7, 4.12, 4.15_

  - [x] 2.2 Build the task entry service (Yash)
    - Create or update a task entry with a `client_id` so a retry never creates a duplicate, and an `expected_version` so two edits never overwrite each other silently. Template changes need an explicit save and an audit entry.
    - Done when: repeating the same write 10 times leaves one row, and of two edits with the same version exactly one succeeds. A verified medication administration writes one `medication_administration_verified` audit entry (R2.8, review on #16).
    - Status 2026-11-26: **done, in review (Yash).** Migration `20261126180000_task_entry_service.sql`: `save_task_entry()` (any active member; a professional helper edits only their own entries; a retried create with the same `client_id` returns the existing entry unchanged, including two copies sent at once; an edit needs `expected_version`; an entry stays with its task and day) and `save_routine_template()` (owner or family caregiver; every save bumps the template version through `last_saved_at` and writes one `routine_template_saved` entry, also when only the tasks changed; tasks left out are switched off, never deleted; activating a routine switches the old one off). `POST /api/tasks/entries` (`src/app/api/tasks/entries/route.ts`, checks in `src/server/task-entries.ts`): 401 without a session, 422 with field codes, 409 with the latest entry on a stale edit, 404 for a missing or forbidden task (E-3), and the log holds only route, code, status and time. Tests: `supabase/rls/task-entry-service.test.ts` (14 at first, 21 after both review rounds), the 1.8 matrix and the pgTAP allowlist cover both functions. Three planted faults each failed at first (retries overwriting, no helper limit, no version bump on a tasks-only save), and two more after the first review (five in all). Checked on a running build against the local database with a real session: create, retry (same entry), edit, stale edit (409), support level on declined (422), unknown task (404), bad JSON (422). **For Suchith (2.3):** call `POST /api/tasks/entries` with `{circleId, clientId, taskDefinitionId, entryDate, status, supportLevel?, notDoneChoices?, medEntryType?, medicationConcern?, notes…, expectedVersion?}`; make `clientId` once when the entry starts and reuse it on every retry. **After Suchith's review of #45:** a verified dose is allowed only on a completed task (CHECK `task_entries_verified_only_when_completed`), and `medication_administrations` also requires `completed`; setting or removing a verification needs the verify permission, and removing one writes a new audit action `medication_verification_removed`; the route merges an edit over the stored entry, so a field left out keeps its value (sending null clears it); impossible calendar dates (2026-02-31) get 422, and conversion errors map to 422 instead of 500; an edit of an unknown entry gets the missing-record answer; a new entry needs a task that is switched on and valid that day (`task_not_active`); a routine save without an active flag keeps the current state. 6 more tests (20); planted faults for the two blocking points each failed; the partial edit and the date were checked on a running build against the local database. **Not changed:** a retried edit whose first response was lost gets 409 with the latest entry, which the conflict dialog shows (E-5). **After Suchith's second review of #45:** the trigger refuses a verified dose on a task that is not completed with hint `verified_needs_completed`, so the screen gets a clear reason (the CHECK stays behind it); a comment on `save_task_entry()` says partial edits are merged by the route, so other callers must send the full entry; `design.md` lists `medication_verification_removed`; the 2.3 task notes that a status-only edit must clear `supportLevel` and `medEntryType`. 1 more test (21). **Not changed:** a create retry with an existing `client_id` returns that entry without the helper-own-entry check; it needs the other entry's UUID, so the risk is very low, and the row is in the helper's own circle.
    - _Requirements: 4.11, 4.14, E-4, E-5_

  - [ ] 2.3 Build the Today and Tasks screens (Suchith)
    - TaskCard, TaskEntrySheet, StatusPicker, SupportLevelPicker (shown only for `completed` and `needs_follow_up`), the "What got in the way?" choices, MedicationEntryTypePicker and MedicationUncertaintyNotice. A medication concern shows only "Follow your care plan or contact the prescriber or pharmacist" and the care contacts. Draft autosave.
    - Done when: completing a task with "verbal cue" works at 360 px, no screen shows an overall independence score or stage, and no label reads "refused", "failed" or "noncompliant".
    - Note from 2.2 (review on #45): an edit that changes only the status to declined, postponed or not attempted must send `supportLevel` and `medEntryType` as `null`. The route keeps every field the body leaves out, so the old support level would stay and the database refuses it (422). A verified dose on a task that is no longer completed returns the reason `verified_needs_completed`.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.8, 4.10, 4.12, 4.13, 4.15, NFR-5, 4.9, E-2, S-1_

  - [ ] 2.4 Build the intake (Yash data, Suchith screens, Nishita questions)
    - `intake_forms` and `caregiver_availability`, `submit_intake()`, autosave per section with finish-later, the "stressful situations" checklist plus free text, and IntakeReview where the owner confirms fields and activates the routine. Medication references from the care-instructions section become proposed recommendations and never write care instructions directly. Draft fields are not used by guidance until confirmed.
    - Done when: submitting the intake creates draft profile fields and an inactive routine, and none of them appears in "Context used" until the owner confirms.
    - _Requirements: 15.1, 15.2, 13.3, 13.5, S-6_

  - [ ] 2.5 Build clinician-recommended items (Yash, Suchith) **[F4]**
    - `clinician_recommendations` with `add_clinician_recommendation()` and `decide_clinician_recommendation()`. The setting `allow_medication_entry` is false, so a medication reference cannot be entered in P0. Confirming creates a labeled task ("Recommended by Dr. X, date") with `origin = clinician_recommendation`, using a time group the confirmer picks. The seed shows one confirmed medication reference, read-only, in Care instructions. No guidance, suggestion or plan code can write to this table.
    - Done when: a proposed or declined item never appears in the plan, a helper cannot add one, and an insert of the medication kind is rejected for every role.
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.6, 13.7, 13.8_

  - [ ] 2.6 Add the security-rule tests for phase 2 (Yash) **(required)**
    - Persona tests for the new tables, the CHECK rules, the medication entry rules and the recommendation permissions.
    - Done when: the suite passes in CI.
    - _Requirements: 4.5, 4.6, 4.12, 13.3, 13.7_

  - [ ]* 2.7 Write property tests for tasks and recommendations (Yash)
    - Properties 1, 7, 16, 17, 19 and 22 from the design.
    - _Requirements: 4.5, 4.6, 4.12, 13.3, 15.2_

- [ ] 3. Observations, behavior bar, shifts and handoffs (Nov 27 to Nov 30)

  - [ ] 3.1 Create the observation and bar tables (Yash)
    - `behavior_tags` seed (concern, positive and neutral), `abc_observations` (with `source`, `needs_finishing` and links to task, shift and handoff), `abc_observation_tags`, `abc_cause_checks`, `circle_bar_buttons`, `bar_tag_hints`, and `review_flags` with the `bar_add` and `bar_hide` kinds. CHECK: `source = 'bar' or behavior is not blank`.
    - Done when: the database accepts an empty-behavior row only from the bar, and rejects it from the form.
    - _Requirements: 6.1, 6.2, 6.4, 6.8, 14.3, 14.4_

  - [ ] 3.2 Build the bar functions (Yash)
    - `quick_log_observation()` saves before the "right now" screen opens. `save_bar_buttons()` allows at most eight buttons and at least two positive, owner only, with an audit entry, plus a backstop trigger. `suggest_bar_tags()` reads the checked situations and `bar_tag_hints`, always keeps two positive tags, and predicts nothing. `evaluate_bar_flags()` runs when the owner opens Today.
    - Done when: the add card appears at exactly 4 logs in 7 days and not at 3, the hide card at 30 days without a log, and hiding deletes no observation.
    - _Requirements: 14.1, 14.2, 14.3, 14.11, 14.14, 14.15, 14.16_

  - [ ] 3.3 Build the behavior bar and the "right now" screen (Suchith)
    - BehaviorBar (up to eight text buttons at 44 px, at least two positive), RightNowSheet showing the safety check first, then the four checks with the fixed clinician step, up to three tips, "Did it help?" and "Save for later". "Just log it" keeps the observation marked "to finish". Positive buttons skip the safety check and tips. The escalation notice sits above everything when the safety answer is yes or a red-flag rule matches.
    - Done when: one tap saves an observation before the screen opens, and with the guidance service turned off the escalation notice and safety text still render.
    - _Requirements: 14.1, 14.3, 14.4, 14.5, 14.6, 14.9, 14.11, 6.9, E-7, 14.12_

  - [ ] 3.4 Build the ABC form (Suchith)
    - AbcForm with "What happened" as the only required field, the examples and prompts beside each field, TagPicker (the full tag list), JudgmentalWordPrompt (a gentle prompt that can be ignored), and the optional four checks section, headed "Things to check" with the helper line "Ideas that could help. Tick any that fit, or add your own." and saved as "Things I checked" (approved by Nishita 2026-11-25).
    - Done when: a caregiver saves a complete entry in under one minute, typing "noncompliant" shows the prompt and still saves, and the helper line shows directly under the "Things to check" heading (the heading alone no longer says they are not findings; review on #44).
    - _Requirements: 6.1, 6.2, 6.3, 6.5, 6.6, 6.7, 6.9, 6.10_

  - [ ] 3.5 Build the bar settings and the live bar cards (Suchith) **[F2 for the cards]**
    - A shared "choose your bar" component used by the intake step and by settings (owner only). **Pattern noticed** cards on Today for `bar_add` and `bar_hide`, with neutral wording and a dismiss action.
    - Done when: the owner can change the bar, a dismissed card does not reappear for 14 days, and the card text never says the person improved.
    - _Requirements: 14.2, 14.14, 14.15, 14.16, S-5, S-6_

  - [ ] 3.6 Create shifts and the shift start screen (Yash, Suchith)
    - `shifts` and `shift_assignments`, creation and coverage views, and the shift start panel showing carried-over items, recent profile updates, open follow-ups and relevant profile notes first.
    - Done when: a caregiver starting a shift sees the previous shift's unfinished items before anything else.
    - _Requirements: 5.1, 5.2, 5.3_

  - [ ] 3.7 Build handoffs and carry-forward (Yash, Suchith)
    - `handoffs` (draft or submitted only), `handoff_items`, `handoff_addenda`, `carried_over_items`, `handoff_reads`, `handoff_profile_notes`. Functions: `submit_handoff`, `mark_handoff_read`, `close_carried_over_item`, `add_profile_note_from_handoff`, `decide_profile_note`. Postponed, not-attempted and needs-follow-up items carry forward as to-dos. A declined item carries forward as information only. A medication item never carries forward as "give later". Submit rules from R5.6. "To finish" observations are listed and never block submit. Helper view `handoffs_helper_v`. Screens: HandoffForm, CarriedOverList, MarkReadButton, AddToProfileToggle, RecentUpdates, AddendumForm.
    - Done when: journey J3 passes (a postponed walk becomes a to-do, a declined bath shows as information, a note ticked "add to profile" appears on the next caregiver's start screen), and a submitted handoff cannot be edited except by addendum. Submitting, reading, closing a carried-over item, saving a profile note and deciding one each write one audit entry (`handoff_submitted`, `handoff_read`, `carried_over_closed`, `handoff_profile_note_saved`, `handoff_profile_note_decided`) (R2.8, review on #16).
    - Names after removal (review on #22): `shares_circle_with()` needs both people to be active, so once a member is removed nobody can read their display name, while their entries stay attributed to them (R2.5). Handoffs and history must still show who wrote each entry: let active members read the display name of anyone who has ever been a member of the same circle, through a narrow policy or function, and add a persona test.
    - _Requirements: 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12, 5.13, 5.14, 14.10, 4.13_

  - [ ] 3.8 Add the security-rule tests for phase 3 (Yash) **(required)**
    - Persona tests for observations, the bar, handoffs, carried-over items and profile notes, including who may close an item and the helper limits.
    - Done when: the suite passes in CI.
    - _Requirements: 5.11, 5.12, 14.2, 14.10_

  - [ ]* 3.9 Write property tests for observations and handoffs (Yash)
    - Properties 4, 15, 20, 21 and 27 from the design.
    - _Requirements: 5.6, 5.8, 5.9, 14.3, 14.16_

- [ ] 4. Guidance cards (Nov 28 to Nov 30)

  - [ ] 4.1 Create the library and guidance tables (Yash)
    - `knowledge_sources` (with the approval status), `scenario_cards`, `scenario_card_options` (at most three per card), `red_flag_rules`, `guidance_requests`, and `record_guidance_request()`. The approved library has no write path for app roles.
    - Done when: only `approved` entries are readable, and no forum or user content is reachable from the guidance code. Each call to `record_guidance_request()` writes one `guidance_requested` audit entry (R2.8, review on #16).
    - _Requirements: 7.3, 7.5, 7.12, 7.14, P-2_

  - [ ] 4.2 Import the library and the two scenarios [human + Yash]
    - Nishita approves 8 to 15 entries (a link plus a paraphrase, never copied text) and writes the cards for the two OD-2 scenarios: the outing conflict and a declined task such as bathing. No card suggests lying, arguing or coercion. Danger guidance is limited to distance, removing hazards, calling emergency services and contacting the clinician, with no medication or restraint advice. Yash writes the import script and a terms-of-use record per source.
    - Done when: the import is repeatable, and every entry shows its source, review date, limits and approver.
    - _Requirements: 7.3, 7.14, 14.7, HC-9, S-4, S-8_

  - [ ] 4.3 Build the matcher, red-flag rules and response builder (Yash)
    - A deterministic matcher over approved cards, a transparent red-flag evaluator (keyword and record rules, failing closed), the response structure from R7.2 with an uncertainty statement, the "Context used" list limited to confirmed fields marked usable for guidance, and the fallback when nothing matches. The escalation notice is placed first. Rules are proposals until Nishita approves OI-1.
    - Consent flags (review on #22): consents are owner-only (1.1), but guidance for any caregiver must respect the circle's current consent. Add a narrow SECURITY DEFINER function that returns only `purpose_personalized_guidance` and `allow_ai_assistance` to active members, and add it to the database check's function allowlist.
    - Done when: with no approved match the response says so and shows general safety information, and any red-flag match puts the escalation notice before every suggestion.
    - _Requirements: 7.1, 7.2, 7.4, 7.6, 7.7, 7.8, 7.9, 7.13, S-3, 7.15, S-7, E-6_

  - [ ] 4.4 Build the guidance screens (Suchith)
    - The "What's happening?" button (two taps from any screen), SituationInput, ScenarioCardPicker, GuidanceResponse, OptionCard, SourceCitation, ContextUsedList and the disclaimer on every response.
    - Done when: journey J2 passes at 360 px, and the response shows a source, a review date, an uncertainty line and when to seek help.
    - _Requirements: 7.1, 7.2, 7.10, 7.11, A-7_

  - [ ] 4.5 Link guidance outcomes to ABC entries (Yash, Suchith)
    - "I tried this" links the tip to the observation. The wording never states or implies that the tip caused the outcome.
    - Done when: the linked entry shows the tip and the outcome the caregiver chose, with no causal wording.
    - _Requirements: 7.11, 14.8, 6.7_

  - [ ] 4.6 Add tests for guidance (Yash) **(required)**
    - Tests that no response appears without an approved source, that the escalation notice comes first, that every request leaves a provenance row, and that no patient text reaches the logs.
    - Done when: the suite passes in CI.
    - _Requirements: 7.3, 7.4, 7.9, 7.12, P-4, NFR-9_

  - [ ]* 4.7 Write property tests for guidance (Yash)
    - Properties 5, 8 and 11 from the design.
    - _Requirements: 7.3, 7.9, 7.12_

- [ ] 5. Progress (Nov 30)

  - [ ] 5.1 Build the progress views (Yash) **[F3 for the helper view polish]**
    - Views for status counts, support-level history per task, positive and comfort observations, handoff continuity (submitted, read, carried-over items closed, follow-ups closed). `progress_summary_helper_v` for helpers. No column named score, stage, decline, severity rank or risk.
    - Done when: a schema test finds no forbidden column name, and a helper reads counts only.
    - _Requirements: 8.1, 8.2, 8.4, 8.5, 8.7, 4.9_

  - [ ] 5.2 Build the progress screens (Suchith)
    - ProgressTile, EvidenceDrawer (each figure links to the entries and who recorded them), NotEnoughEntries, the trend note, and a first tile "Comfort and participation". Items are labeled Recorded.
    - Done when: a period with too little data shows "Not enough entries to show a trend" and fills nothing in.
    - _Requirements: 8.1, 8.2, 8.3, 8.6, 8.9, S-11_

- [ ] 6. Checkpoint, release and submission (Dec 1 to Dec 3)

  - [ ] 6.1 Dec 1 checkpoint (Team)
    - Review what works end to end. Decide the night view. Apply the fallback order for anything behind, stopping as soon as we are back on track: [F1], then [F2], then [F3], then [F4]. Record the decision in `requirements.md` and the usage log.
    - Done when: the team has written down what ships.
    - _Requirements: OD-35, HC-1_

  - [ ] 6.2 Add the night view (Suchith) **[F1]**
    - The night token values, ThemeSwitch (Auto, Day, Night), the inline boot script in the page head that sets the theme before the first paint, and two `theme-color` meta tags. No flashing and no large animation. If the checkpoint says no, skip this task and record it.
    - Done when: the contrast test passes for every allowed night pair, and the switch overrides the phone setting and is remembered.
    - _Requirements: 17.1, 17.2, 17.4_

  - [ ] 6.3 Run the accessibility pass (Suchith)
    - axe on every P0 screen at 360 px and at 200% zoom, an automated 44 by 44 px target check, a keyboard-only pass, a screen-reader pass on the main flows, and a reduced-motion check. If the night view shipped, check it with older caregivers in a dim room before calling it accessible.
    - A smoke run on current Safari on iOS and Chrome on Android covers the main flows. Done when: no serious axe issues remain on P0 screens and both smoke runs pass.
    - _Requirements: A-1, A-2, A-3, A-4, A-5, A-6, A-7, NFR-2, NFR-10, NFR-13_

  - [ ] 6.4 Write the end-to-end tests (Yash, Suchith) **(required)**
    - Playwright flows at 360 px for J1 (golden path), J2 ("Stroll & Purpose") and J7 (behavior bar). Write each as a clear step list so it doubles as the demo-video script.
    - Done when: all three flows pass against the seeded demo.
    - _Requirements: NFR-12, HC-5_

  - [ ] 6.5 Deploy the demo and prepare judge access (Yash)
    - Production environment variables, `demo:reset` on the demo host, the seeded judge accounts (passwords go only into the submission form, never into the repo, README or video), onboarding marked complete for judge accounts, the web manifest, and the scheduled keep-alive and health jobs. Test from a signed-out browser.
    - Done when: a judge account completes J1 on the public URL, and the URL still responds the next day.
    - _Requirements: HC-4, R12.3, 12.4, 1.1_

  - [ ] 6.6 Prepare the repository for going public (Yash, Team)
    - Run the secret and fictional-data scan on the working tree and full history. Complete the license decision (OD-18) and add the `LICENSE` file. Follow the public-repo checklist, including the case study summary (OD-19) and the git-history decision (OI-21). Confirm `.kiro/` is committed and `git check-ignore .kiro` returns nothing. Open the repo signed out and follow the README. Do not make the repo public without all three members agreeing.
    - Done when: the checklist in `design.md` is complete and the three members have said yes.
    - _Requirements: HC-1, HC-2, HC-3, HC-10, HC-12, P-1, P-2_

  - [ ] 6.7 Record the demo video (Suchith)
    - Under 3 minutes, public on YouTube, at mobile width, following J1, J2 and J7. No third-party logos (including CentralReach) and no copyrighted music. Keep a copy and screenshots as a backup.
    - Done when: a signed-out viewer can play it, and a frame check finds no logo or music.
    - _Requirements: HC-5, HC-11_

  - [ ] 6.8 Write the submission materials [human]
    - The feature description (Nishita, HC-6), the Kiro usage write-up from `docs/kiro-usage-log.md` with a paragraph per topic including topics we did not use (Team, HC-7), the Frankenstein theme-fit paragraph (Nishita with Yash, HC-8), the "Pre-existing work" list (HC-1), the third-party terms checks (HC-9), the judge credentials and the J1 steps. Optional: the blog post and the social post. The write-up and description say plainly that no outcome has been tested and that guidance is general information, not medical advice. Yash submits as Representative.
    - Done when: every field in the submission form is filled, and the submission is entered by the evening of Dec 3.
    - _Requirements: HC-1, HC-6, HC-7, HC-8, HC-9, HC-10, HC-11, S-9, S-12_

  - [ ] 6.9 Try the other Kiro apps for the write-up (Team)
    - The write-up has to say how the Kiro IDE, CLI, Web and Crew differ if we tried more than one. Run one small real task in the CLI (for example running the tests or drafting a migration) and one in Kiro Web (for example a documentation change delivered as a pull request). Read the Crew docs first. Log each as used or not used, and why. Do not force any of them into the main build.
    - Done when: each of the four apps has a paragraph in the usage log.
    - _Requirements: HC-7_

- [ ] 7. Content and decisions that unblock the build [human]

  - [ ] 7.1 Nishita: persona content (OD-7). Review and edit the fictional composite person, routine, caregivers, a week of history, one handoff, and the intake answers. Due Nov 26 for seed version 2.
  - [ ] 7.2 Nishita: the bar lookup table (about ten rows, OD-35) and the intake situations checklist. Due Nov 26.
  - [ ] 7.3 Nishita: red-flag categories and keywords (OI-1), the wording for tags and enums (OI-13), and the minimum entries for a trend (OI-8). Due Nov 27.
  - [ ] 7.4 Nishita: approve library entries and write the two scenario card sets. Due Nov 28.
  - [ ] 7.5 Nishita: answer the license page (OD-18) (Cuts 3 and 4 and the "choices offered" tile are settled), and write the theme-fit paragraph. Due Nov 26.
  - [x] 7.6 Team: decide hosting (OD-34). Due Nov 25, before task 0.12.
    - Done 2026-11-25: Netlify Personal ($9 per month) and Supabase Pro ($25 per month), on Yash's account.
  - [ ] 7.7 Team: write the ownership agreement before the repo goes public. Due Dec 1.
  - [ ] 7.8 Suchith: finish the literature review fixes, then open a pull request (per-source table, AA claim, library candidates). Due Nov 27.

- [ ] 8. Bonus prizes (start only after journey J1 passes) [human]
  - Rules (checked 2026-11-23 on kiroween.devpost.com/rules): a project can win one overall or category prize and any number of bonus prizes. Everything here is extra work, so none of it starts before the main flow works, and it is the first thing we drop if we fall behind.

  - [ ] 8.1 Bonus Blog post. A public post about Kiro and how we built the project, on a third-party blog platform, published during the submission period (by Dec 4), that says it was written for the Kiroween 2026 hackathon. Put the link in the submission form. Write it by hand from `docs/kiro-usage-log.md`. Owner to be agreed.
  - [ ] 8.2 Social Blitz post. A public post on any social platform that **starts with `#KiroweenHackathon26`**, shares the favorite thing about Kiro and how it changed the way we built, and links in the form. It is judged on original thoughts versus AI writing, so a teammate writes it by hand. Owner to be agreed.
  - [ ] 8.3 Best Demo. No extra entry. It goes to the top Presentation score among the top 10% of submissions, so the video gets a review by someone other than Suchith before it is final.
  - [ ] 8.4 Best Kiro Crew App. Needs a separate public GitHub repo for an app built with Kiro Crew, created during the submission period, under the **same GitHub account as the main submission**, with a feature description. We do not yet know what counts as a Crew app. Read the Crew docs, then decide go or no-go at the Dec 1 checkpoint. Do not start it before.
  - [ ] 8.5 Best Startup Project. Needs a founder profile and a startup website, and a real startup. Nishita decides. We do not claim it unless a company and a website exist.
  - Best Student Project does not apply, because the team members are no longer students.
  - Best Ghost of Kiroween Past does not apply: no teammate registered for Kiroween 2025; all three are first-time entrants (Yash, 2026-11-25).

## Not started until P0 works end to end

Do not start these before journey J1 passes: live AI guidance over the approved library (provider not decided, OI-6), suggested day or week plans (R15.3, R15.4), handoff preparation and the "Who is with me next" card (R16), trend labels (R8.11, R8.12) and support-level pattern cards (R8.8), profile suggestions from patterns (R3.7), doctor-visit notes (R9), the clinician login (R13.9), caregiver entry of medication references (R13), caregiver self-report (R8.10), the optional episode timer (R14.13), and the forum preview (R10). Wearables (R11) are on the roadmap and are not built.
