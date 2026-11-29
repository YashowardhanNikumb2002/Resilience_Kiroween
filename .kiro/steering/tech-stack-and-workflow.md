---
inclusion: always
---

# Tech stack and working agreements

## Stack: decided 2026-11-19, hosting 2026-11-25

Next.js (App Router), TypeScript, Tailwind CSS, Supabase (Postgres, Auth, Row Level Security) and Netlify. Installable web app (web manifest), mobile-first at 360 px. Details and reasons are in `.kiro/specs/mvp-requirements/design.md`.

Rules that follow from the decision:
- Authorization is enforced with Row Level Security in the database. Never rely on UI checks alone.
- The Supabase service-role key is server-side only and is never sent to the browser. Use environment variables, with a `.env.example` that has no real values.
- Audit entries are written by database triggers or server-called SECURITY DEFINER functions, never by client-supplied rows.
- Hosting (OD-34, decided 2026-11-25): Netlify Personal and Supabase Pro, on Yash's account. Production deploys only from the `release` branch, because each costs Netlify credits. Keep the scheduled health check running from GitHub Actions until Jan 29, 2027.
- The AI model provider for P1 is not decided. Do not add one before the team chooses it.
- Do not scaffold code until `design.md` is approved and `tasks.md` exists.

## Repository layout (decided 2026-11-23, OD-36)

One Next.js app organized by owner. Do not create a separate `frontend/` or `backend/` project. Our design has no backend server.

- `src/app`, `src/components`: screens and interface parts. Do not import from `src/server` in a Client Component.
- `src/server`: server-only logic. Start every module with `import "server-only";`. Never use the service-role key here.
- `src/content`: standard texts and labels. `supabase/`: migrations and database tests. `scripts/`, `seed/`, `content/`: tooling and fictional data.
- Put new code in the folder that matches its job. Ownership is listed in `.github/CODEOWNERS` and the README.

## Workflow

- Requirements-first: requirements, then design, then tasks, then implementation. Specs live in `.kiro/specs/`.
- Work one task at a time. Do not implement features outside the current task.
- Do not add tests unless the task or the user asks for them. Property-based test candidates are listed in `docs/kiro-usage-log.md` (entry of 2026-11-19) and the design's correctness properties, and become tasks in `tasks.md`.
- Keep priority tiers: P0 core demo, P1 differentiator, P2 prototype. Do not start P1 or P2 work before P0 works end to end.
- `docs/research/Project_Resilience_Expanded_RD_Case_Study_v2.md` is Nishita's document. Edit it only when Nishita asks, put each addition in one place only (no repeated information), and list each revision in a usage-log entry in `docs/kiro-usage-log/`.
- Record Kiro usage as one new file per entry in `docs/kiro-usage-log/` (see `kiro-usage-log.md` steering). Do not append entries to `docs/kiro-usage-log.md`; only its Coverage checklist is still updated there.

## Pull requests (decided 2026-11-23, OD-37)

- Make every change on a branch and open a pull request, however small: a typo, a one-line fix, a docs edit or a usage-log entry. Never push to `main`. Put the usage-log entry in the same pull request as the work it describes.
- Run `npm run check` before you open it, and say what you did not verify.
- Review is by the other developer: Yash's pull requests are approved by Suchith (`pinreddysu`), Suchith's by Yash (`YashowardhanNikumb2002`), and Nishita's (`09nishita`) by either. Nishita also approves the product-owner files listed in `.github/CODEOWNERS`. She approves by seeing the result, not by reading the diff (Nishita, 2026-11-27): for a change to wording, content, the persona or a screen she owns, put screenshots, a preview or a click-to-select review form in the pull request, built locally so it costs no Netlify credits. For files with no screen (`requirements.md`, `product-safety.md`, `terminology-and-copy.md`), quote the changed rows or lines, before and after, in the pull request description. She does not review code, and a pull request with none of those files never asks her. When the only product-owner file change is technical, the other developer (not the author) may add the `coding-only` label to skip her. Never add that label to your own pull request, and never to a change in wording, requirement criteria, the library or the demo persona.
- Never approve a pull request, and never merge one, unless the user says so in this conversation. You may prepare review comments. Do not merge your own pull request before the approvals exist and CI is green. Merge with a merge commit, not a squash. Before deleting a merged branch, change the base of every pull request stacked on it to `main`, because GitHub closes a pull request whose base branch is deleted.
- When you open a pull request, request the reviewers yourself (the other developer, plus Nishita for product-owner files). If an approval is missing, say who is still needed. Do not merge around it. There is no Review rule check (OD-37, option B).
- A comment is not an approval: GitHub counts only the Approve button. If a reviewer writes "approved" in a comment, ask them to click Approve. Merging on a written approval is an exception only the user can make in this conversation. When they do, leave a note on the pull request saying so (this happened for #23 to #43 and #44 to #50, 2026-11-26).

## Repository rules (hackathon)

- The `/.kiro` directory stays committed. Never add it to `.gitignore`.
- All data is fictional. No secrets in the repo. Use environment variables and a `.env.example` with no real values.
- Everything must be in English.
- Any third-party code, data or API must be used within its terms. Knowledge-library entries hold a link and a paraphrase, not copied publisher text.
- The repo is private until the team decides to publish (OD-18, OD-19).

## Mobile and accessibility defaults

- Design for 360 px wide screens first. Tap targets at least 44x44 px.
- Target WCAG 2.2 AA. Do not use color alone to convey status or support level.
- Keep forms forgiving: autosave drafts, keep entered data on errors.
