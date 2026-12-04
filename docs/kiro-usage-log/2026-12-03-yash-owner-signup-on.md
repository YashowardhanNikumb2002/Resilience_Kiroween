### 2026-12-03 · yash · Owner sign-up switched on, replacing the stale #7 and #9
- Asked Kiro to turn on owner sign-up in the hosted database. Kiro checked the repo process first: hosted changes go in by hand after a merge, no project was linked in the session, so it wrote a migration instead of changing the database.
- Kiro found #7 (the same switch, closed and in conflict) and #9 (an old OD-40 proposal, closed and in conflict). It moved #7's test change and R2.4 wording into one new migration with a later timestamp, because the old timestamp would have been refused by `db push` after later migrations. #9 was not merged.
- Kiro did not run the database tests and did not apply anything to the hosted project.
