---
inclusion: always
---

# Tech stack and working agreements

## Stack status: proposed, not decided

The team proposed Next.js, TypeScript, Tailwind CSS, Supabase/PostgreSQL and Vercel. The repo has no code yet. The decision is open (OD-16) and will be made in `design.md` against requirements R2 (authorization at the data layer), R7 (retrieval and audit) and NFR-4 (performance).

Until `design.md` is approved:
- Do not scaffold an app, add dependencies or create database schemas.
- When the stack is decided, replace this section with the decision and the reasons.

## Workflow

- Requirements-first: requirements, then design, then tasks, then implementation. Specs live in `.kiro/specs/`.
- Work one task at a time. Do not implement features outside the current task.
- Do not add tests unless the task or the user asks for them. Property-based test candidates are listed in `docs/kiro-usage-log.md` and become tasks in `tasks.md`.
- Keep priority tiers: P0 core demo, P1 differentiator, P2 prototype. Do not start P1 or P2 work before P0 works end to end.
- Do not edit or rewrite `docs/research/Project_Resilience_Expanded_RD_Case_Study_v2.md`. It is the approved source document.
- Record Kiro usage in `docs/kiro-usage-log.md` (see `kiro-usage-log.md` steering).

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
