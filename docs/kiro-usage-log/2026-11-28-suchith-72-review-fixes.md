### 2026-11-28 · suchith · Review fixes on #72 (restyle)
- Used Kiro to apply Yash's review on #72: removed the unused `cn` package, moved `shadcn` to `devDependencies`, gave `InfoPoint` a `quiet` variant so `CircleBadge` no longer styles its inner markup, and moved the dialog's "Close" text into `ui-labels.ts`.
- Checked with lint, typecheck, Prettier, the wording scan, the build and the 196 existing tests. Kiro did not look at the header in a browser, and added no tests.
- Left the per-page circle-name query as it is (Yash marked it non-blocking).
