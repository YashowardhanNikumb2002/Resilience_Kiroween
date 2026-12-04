### 2026-12-03 · yash · Nishita's live feedback on the Trends screen (round 3)

- Nishita gave five points while looking at the live screen: the summary header, "throughout the day", context for "steady", context for "something else", and the Friday wording. Kiro applied four (prompt v19) and held "something else" because she gave no wording and the records often hold nothing more; the options are in `docs/decisions/trends-wording-answers-2026-12-03.md`.
- A new check rejects "steady", "steadier" or "settled" in a sentence that does not say in terms of what (tasks, moments, routines). Existing test sentences were updated for it. Live runs showed the AI following it and, once the Friday rule was a check, always using her wording.
- A live run showed the meal sentence on the walk card, so code now writes that sentence for a meal or rest. Kiro measured the property test Suchith flagged as flaky: it fails on the base branch too (3 of 12 runs), and on this branch 1 of 12.
- No new tests were added (not asked).
