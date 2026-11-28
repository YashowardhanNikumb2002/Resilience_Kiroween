### 2026-11-28 · suchith · Wording and error-text fixes on #48 from Yash's review
- Used Kiro to apply the review's suggested wording in `src/content/owner-labels.ts`: consent purposes, AI and trends labels, activity log intro, error texts and "Keep in care circle". Nishita still approves the final text.
- Also made `NOT_FOUND` show the same text as `ACCESS_DENIED`. Prettier, ESLint and the 107 existing tests pass. Kiro added no new tests.
- The review also asked for a second future-date error text. That string is not in this PR, so it was not changed.
