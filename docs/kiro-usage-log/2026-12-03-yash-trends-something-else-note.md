### 2026-12-03 · yash · "Something else" now shows the caregiver's own note

- Nishita said "something else" is what the caregiver entered, so more detail should come from the caregiver's own record, and she did not need to write wording. Kiro found that the task sheet note is stored in `context_note`, and the Trends screen now reads it and shows it under "Something else" on a card (who wrote it, which day), and under each entry in "See the entries".
- The note is a screen-only value: it is not in the facts and is not sent to the AI (a grep of `src/server/trends` and `src/server/guidance` found no other use). Rows and notes are read as the signed-in person, so row-level security decides what comes back. No notes are logged.
- Checked live on the local database after adding fictional notes to two "Something else" entries. A card with no note still says only "Something else". No new tests were added (not asked).
