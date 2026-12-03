### 2026-11-28 · Yash · PR #89 review fixes by a Kiro sub-agent
- A Kiro sub-agent fixed the five "Fix before merge" items from the semantic review of PR #89 (guidance screens), changing only the files those items name plus `SignOutButton` and a small `sessionDrafts.ts` helper.
- Guidance drafts now use sessionStorage keyed by user and circle, and sign-out clears every `guidance:` key. This overlaps PR #88's plan for `task-draft:` keys: #88 should add its prefix to `SESSION_DRAFT_PREFIXES` in `sessionDrafts.ts`.
- Lint, typecheck, format check, tests and the wording scan were run. The screens were not run in a browser, so the notice order, focus move and Start over behavior are checked by reading the code only.
- Not merged: #89 was closed on 2026-12-02 (superseded by task 3.3, #137). This entry was copied to `main` from the closed branch.
