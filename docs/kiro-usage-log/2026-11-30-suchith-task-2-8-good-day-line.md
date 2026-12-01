### 2026-11-30 · suchith · Task 2.8: the good day line moves into the shared texts
- Used Kiro to read task 2.8, R4.16 and the code. Kiro found the line already on screen as a draft copy in `TASK_LABELS`, so the task became a move into `STANDARD_TEXTS`, with both screens (Today, Tasks) reading it from there. This was a small change done directly, with no spec change.
- Kiro ran lint, typecheck, `texts:report` (0 copies outside the constants file), the wording scan and the 244 unit tests. It did not open the screens in a browser and added no tests.
- Kiro could not find Nishita's approval of the line in the decision records, so the entry is marked approved on the word of R4.16 and the task. Kiro stacked the branch on #115 (2.7) at the user's request.
- Later (2026-12-01, review on #120): Kiro rebased the branch onto `main` with only the 2.8 commit, and marked the line draft instead of approved, because no decision record has the wording.
