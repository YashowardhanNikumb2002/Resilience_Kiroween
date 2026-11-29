### 2026-11-29 · suchith · "What got in the way?" labels approved in #93
- Used Kiro to put Nishita's approved wording for the "What got in the way?" choices into `LABELS.notDoneChoice` in `standard-texts.ts` (five labels change, the database values stay) and to regenerate `docs/review/standard-texts-review.md` with `npm run texts:report -- --write`.
- The regenerated review file also picked up other texts that were added after it was last written, so its diff is larger than this change.
- Kiro ran lint, typecheck, the wording scan, `texts:report` and the unit tests. It did not look at the entry sheet or the follow-up cards in a browser, so how the longer labels wrap at 360 px is unchecked. Kiro added no tests.
