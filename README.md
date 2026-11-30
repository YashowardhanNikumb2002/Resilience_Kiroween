# Project Resilience

An evidence-informed, person-centered support platform for people living with Alzheimer's disease and the family members and professionals who care for them. Built for the [Kiroween 2026](https://kiroween.devpost.com/) hackathon.

> **Status: requirements stage.** There is no application code yet. The requirements spec is drafted and under team review.
>
> **Fictional data only.** This project is a hackathon prototype. It is not a diagnostic tool, not medical advice, and not a clinically validated product. It never diagnoses, and it never changes medications or care instructions.

## What it aims to do

A mobile-friendly web app built for family caregivers. It is designed to help them feel prepared and less alone while protecting the person's dignity, autonomy, preferences and continuity of care, with room for comfort and good moments. We have not tested whether it improves quality of life:

- Short caregiver onboarding in plain language
- Individual profile with preferences, strengths, routines and support needs
- Daily tasks with a status (completed, declined, postponed and so on) recorded separately from the level of support needed
- Shift handoffs that the next caregiver must acknowledge
- ABC (Antecedent, Behavior, Consequence) observations in non-judgmental language
- Guidance with cited sources and honest uncertainty, drawn from a reviewed knowledge library
- A progress overview built around comfort, participation and continuity, not clinical scores

Forum, wearable data and doctor-visit notes are later-phase or preview features. See the requirements for exact priorities (P0, P1, P2).

## Documents

| Document | Purpose |
|---|---|
| [`docs/research/Project_Resilience_Expanded_RD_Case_Study_v2.md`](docs/research/Project_Resilience_Expanded_RD_Case_Study_v2.md) | The approved R&D case study by Nishita Amle. Source of truth for product intent. Converted from the original `.docx` on the `docs` branch, then revised by Nishita after the November 2026 team decisions. |
| [`docs/research/literature-review-brief.md`](docs/research/literature-review-brief.md) | Brief for Suchith's independent literature review: starting sources, questions to answer, what to deliver. |
| [`docs/strategy/judging-alignment.md`](docs/strategy/judging-alignment.md) | How our tools and Kiro features map to the hackathon judging criteria, and the bonus prizes. |
| [`docs/review/palette-mockups.html`](docs/review/palette-mockups.html) | Six color palettes in day and night views (decision OD-24). Option D, Soft lavender, was chosen. Open in a browser. |
| [`docs/legal/README.md`](docs/legal/README.md) | Checklist for protecting the project (license, notices, team agreement, what stays private). Drafts only, not legal advice. |
| [`.kiro/specs/mvp-requirements/requirements.md`](.kiro/specs/mvp-requirements/requirements.md) | MVP requirements: roles, user stories with acceptance criteria, safety and privacy rules, hackathon constraints, decisions log and traceability to the case study. |

## Team

| Name | Role |
|---|---|
| Nishita Amle | Product Owner. Psychology background, former Registered Behavior Technician (RBT). Original idea and research. |
| Yash | Backend and AI |
| Suchith | Frontend |

## Repository layout and who owns what

One Next.js app, organized by owner (decision OD-36). There is no separate backend server: the browser talks to Next.js, and Next.js talks to Supabase with the signed-in user's token.

| Folder | What is in it | Owner |
|---|---|---|
| `src/app`, `src/components` | Screens, routes and interface parts | Suchith |
| `src/server` | Server-only logic: guidance, red-flag rules, audit helpers, safe logger | Yash |
| `src/content` | Standard texts and labels (wording approved by Nishita) | Nishita and Yash |
| `supabase/` | Database migrations, security rules and database tests | Yash |
| `scripts/`, `.github/` | Seed, import and check scripts, and CI | Yash |
| `content/`, `seed/` | Guidance library and fictional demo data (JSON) | Nishita |
| `docs/`, `.kiro/` | Research, decisions, specs, steering and the Kiro usage log | Nishita and the team |

`.github/CODEOWNERS` lists who reviews each folder. GitHub does not ask them automatically on our plan, so the author requests the reviewers by hand. Everyone may change any folder through a pull request.

## Working agreement: pull requests and reviews

Decision OD-37.

- **Every change goes through a pull request, even a small one.** No direct pushes to `main`: a typo, a one-line fix, a docs edit and a usage-log entry all get a pull request. Small is fine and quick to review. Put the usage-log entry in the same pull request as the work it describes, so the log never needs a pull request of its own.
- **The other developer approves.** Yash's pull requests are approved by Suchith, and Suchith's by Yash. Nishita's are approved by either of them.
- **Nishita approves the product-owner files**, whoever wrote the change: `src/content/`, `content/`, `seed/`, `docs/research/`, `docs/decisions/`, the requirements file and the two safety and wording steering files (`.kiro/steering/product-safety.md` and `.kiro/steering/terminology-and-copy.md`). She approves by **seeing the result**, not by reading the diff (2026-11-27): the author adds screenshots, a preview or a click-to-select review form to the pull request. For files with no screen (`requirements.md` and the two steering files), the pull request description quotes the changed rows, before and after. She does not review code, so a pull request with none of those files never asks her.
- **A technical-only change to those files can skip her.** If the only product-owner file in a pull request changes in a technical way (a command quoted in a requirement, a status line, a decision row about hosting or tooling), the other developer adds the `coding-only` label when approving. The author cannot add it for their own pull request. Wording, requirement criteria, the library and the demo persona are never coding-only.
- **A comment is not an approval, and you cannot approve your own pull request.** Use GitHub's Approve button. A review that says "approved" but is posted as a comment shows no approval on GitHub. If the team merges on a written approval anyway, that is a recorded exception, with a note on the pull request.
- **The author merges, after the approvals and green CI, never before.** Use a merge commit, not a squash, so a pull request stacked on this one keeps the same commits and needs fewer conflict fixes. Before you delete the merged branch, change the base of any pull request stacked on it to `main`. GitHub closes a pull request whose base branch is deleted.
- **Ask for the reviewers yourself.** When you open a pull request, add the other developer as reviewer, and Nishita too if it changes product-owner files (the list is in `.github/CODEOWNERS`). There is no automatic check (OD-37, option B), and GitHub cannot force approvals on a private free plan, so the rule depends on us.
- **Kiro never approves or merges on its own.** It can prepare a review. You give the go-ahead.
- If a review is blocking you, say so in the team chat. Do not merge unreviewed.

## How we work with Kiro

The project follows a requirements-first workflow in Kiro: spec, then design, then tasks, then implementation. Specs live in `.kiro/specs/`. Steering files, hooks and other Kiro configuration will also live under `.kiro/`. The `.kiro` directory is intentionally committed.

## Roadmap

1. Requirements review and open decisions (in progress)
2. Steering files for safety rules, terminology and stack
3. `design.md`: architecture, data model, authorization, tech stack evaluation
4. `tasks.md` and implementation, starting with the P0 end-to-end demo
5. Deployed demo with synthetic data, demo video and submission

Submission deadline: **December 4, 2026, 2:00 PM PT**.

## Running the project

You need Node 26 (see `.nvmrc`), npm, and, once the database tasks land, Docker and the Supabase CLI.

```bash
nvm use            # or install Node 26 another way
npm ci             # install the exact versions in package-lock.json
cp .env.example .env.local   # then fill in values (names only are committed)
npm run dev        # http://localhost:3000
```

Other commands: `npm run build`, `npm run lint`, `npm run typecheck`, `npm run format:check`.

### Local database (Supabase)

On a Mac, Docker runs through Colima: `brew install supabase colima docker`. Use a dedicated Colima profile so this project does not share a Docker disk with other projects:

```bash
colima start --profile resilience --cpu 4 --memory 6 --disk 60   # after each restart
npm run db:start    # starts the local Supabase stack (first run pulls images)
npm run db:reset    # recreates the empty local database from supabase/migrations
npm run db:test     # runs the database tests in supabase/tests (includes: row-level security on for every table)
npm run db:test:rls # five-person security-rule tests in supabase/rls, signing in through the real Auth API
npm run demo:reset  # puts the demo back to its starting state (seed/demo-v1.json); needs .env.local, see below
npm run library:check   # checks content/library/library.json (also part of npm test)
npm run library:import  # loads the library into the database; needs .env.local, Yash only
npm run db:stop
```

**Demo reset.** `npm run demo:reset` reads `.env.local` (copy `.env.example`). It needs `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DEMO_RESET_ALLOWED_HOSTS` (for local: `127.0.0.1:54321`) and the four `DEMO_PASSWORD_*` values, at least 12 characters each. It refuses any host not on the allow-list and never prints passwords. It replaces the demo circle and keeps the audit log as it is. Only Yash runs it against the hosted project.

**Supabase MCP server (optional).** `.kiro/settings/mcp.json` connects Kiro to the local database's MCP server, read-only. It only works while the local stack runs (`npm run db:start`). Otherwise Kiro shows a failed connection for `supabase-local`, which you can ignore. **It must stay on `127.0.0.1` and must never point at the hosted project**: the read-only role skips row-level security and can read every row. If you install the Supabase Local Development power, turn off its own MCP server, because it has no read-only mode (task 0.15).

**Security note.** The Supabase CLI publishes its local services (API 54321, database 54322, Studio 54323, mail 54324) on all network interfaces, and Colima forwards them the same way. The local database uses the default password and Studio has no login. Everything here is fictional demo data, but on an untrusted network run `npm run db:stop` or turn on the macOS firewall.

## Deploying the demo (Yash only)

Hosting is Netlify Personal with Supabase Pro (OD-34). Netlify builds only the `release` branch (`netlify.toml`), so pushing anything else costs nothing.

**Netlify site settings** (once): production branch `release`; deploy previews and branch deploys off; environment variables `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the publishable key), `APP_ENV=demo` and `AWS_LAMBDA_JS_RUNTIME=nodejs24.x` (Netlify's functions run on Node 24; our builds use 26). **Never** put the service-role key in Netlify.

**Database changes** go to the hosted project by hand, after the pull request is merged to `main`:

```bash
supabase link --project-ref <ref>          # once; asks for the database password
supabase db push --remote --dry-run        # shows what would be applied
supabase db push --remote                  # applies the migrations
supabase test db --remote                  # the same database checks as CI, on the hosted project
```

**Publishing** a new version: `git push origin main:release`. Do this at the Dec 1 checkpoint and before submission, after the database changes. Each publish costs 15 Netlify credits.

**Health check:** `.github/workflows/health.yml` calls `/api/health` and the home page every day and fails if either stops answering. Set the repository variable `DEMO_URL` to the site address to turn it on. A failure notice goes to whoever last changed the `cron` line, so that person keeps GitHub Actions notifications on. In a public repository GitHub switches scheduled workflows off after 60 days without a commit, so push a small commit before Jan 1, 2027 or re-enable the workflow under Actions if it stops; it must run until Jan 29, 2027. Supabase Pro does not pause, so only the monitoring would stop.

## Checks that run on every pull request

GitHub Actions (`.github/workflows/ci.yml`) runs two jobs on every pull request and every push to `main`:

- **Checks:** lint, type check, format check, unit tests, the standard-text check, the banned-wording scan, the dependency-license scan, and the build.
- **Secret scan:** gitleaks over the whole git history, with our own rules for Supabase keys and demo passwords (`.gitleaks.toml`).

Run the same checks on your computer before you push:

```bash
npm run check            # everything except the secret scan
brew install gitleaks    # once
npm run scan:secrets     # the secret scan
```

Good to know:

- **A red check is a stop sign.** This repository is private on a free GitHub plan, so GitHub cannot force checks to pass before a merge. Please wait for green.
- **Banned wording.** `npm run scan:wording` reads text people can read (strings and JSX text in `src/`, and files in `content/` and `seed/`) and fails on wording our safety rules forbid. If a use is deliberate, add a comment `wording-ok: <reason>` on that line or the line above, and explain it in the pull request.
- **Licenses.** `npm run scan:licenses` reads `package-lock.json`. The policy in `scripts/license-policy.json` is a draft until the project license is decided (OD-18). It lists, but does not fail, weak-copyleft packages that need a person to look.
- **Unit tests.** `npm test` runs Vitest. Database security tests run separately with `npm run db:test` and `npm run db:test:rls`, and in the CI "Database" job.

### Safeguards on your computer

- **Git pre-commit hook.** `npm install` points this clone at `.githooks/pre-commit` (`npm run hooks:install` does it by hand). This sets `core.hooksPath` for this repository and replaces any hooks path you had set for it. **Install gitleaks** (`brew install gitleaks`): without it the hook only warns, and 8 of the 19 hook tests are skipped while `npm test` still shows green. CI always has it. Before every commit it blocks environment files (`.env.local` and the like), a `.gitignore` rule that hides `.kiro`, secrets (cloud keys, Supabase keys, demo passwords), and real-looking personal data in `src/`, `seed/` and `content/` (real email addresses, US phone numbers, social security numbers). Use fictional values: an `example.com` email, a `555-01xx` phone number.
- **It needs gitleaks.** Install it once with `brew install gitleaks`. Without it the hook warns and lets the commit through, and CI still scans every pull request.
- **Kiro commit guard.** `.kiro/hooks/commit-guard.json` stops the Kiro agent from running a commit with the no-verify flag (or `-n`), and scans the uncommitted changes before the commit runs. Hooks run shell scripts on your computer, so review any change to files in `.kiro/hooks/`.
- **Not a wall.** The guard only recognises a commit command that starts a command, and a person can still bypass it on purpose. CI is the backstop.

## Safety and privacy

- Only fictional patient data is used. Never commit real patient information, credentials or API keys.
- AI output is decision support. It is not professional medical advice.
- Care plans, medication schedules and clinician instructions are never changed automatically.

## License

The code is licensed under the GNU Affero General Public License v3.0 only (`AGPL-3.0-only`), decided on 2026-11-29 (OD-18). If you run a modified version as a service that other people use over a network, you must offer those users the source of your version under the same license. The `LICENSE` file and the file headers are added when the repository is published (task 6.6). The wording is drafted in [`docs/legal/notices.md`](docs/legal/notices.md).

- The knowledge-library entries the demo uses are public under the same license. Each source links to a publisher, and the publisher's own text and terms are not covered by our license.
- "Project Resilience" is a project name. The license does not grant any right to the name or a logo.
- This is a hackathon prototype with fictional data. It is not medical advice and it is not a medical device.
