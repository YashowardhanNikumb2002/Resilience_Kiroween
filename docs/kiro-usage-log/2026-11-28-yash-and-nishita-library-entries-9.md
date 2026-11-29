### 2026-11-28 · Yash and Nishita · Library grows to 9 entries
- Kiro added the two sources and two cards Nishita approved in #93 (sundowning and repetition) to `content/library/library.json`, using her exact wording.
- Kiro found that the database enum `scenario_key` had no value for cards outside the two picker scenarios. It added `other_situation` (migration, file check and engine type) so the new cards match typed text only.
- Kiro spot-checked the matcher on six sample sentences. It also found that keyword groups such as `["not","now"]` mean "not" or "now", so any text with "not" matches "A declined task". This is an existing issue, reported and not changed here.
- `npm run library:check`, `tsc` and 165 tests passed. No new tests.
