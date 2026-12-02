### 2026-11-28 · Yash · Fixes after the independent review of #83
- Kiro fixed the two High and four Medium findings from the `semantic_reviewer` run: the device draft is keyed by person and cleared at sign-out, a helper who loses the submit race gets a message, long notes are no longer cut, the unique-violation mapping applies to the submit route only, the not-a-member screen uses `ShiftNotice`, and the care-plan line shows under "What did not go as planned".
- Typecheck, lint, format, wording scan, log check and 231 unit tests pass. The app was not run, and no new tests were written, so the fixes are checked by reading and typechecking only.
- Not done: focus and announcements (M5), time on proposed notes (M6) and the Low items. They are listed on the PR.
