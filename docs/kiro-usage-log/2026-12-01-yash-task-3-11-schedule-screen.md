### 2026-12-01 · Yash · Task 3.11: the Schedule screen
- Kiro built the Schedule tab on `main`, on top of the merged database half: a week view, a shift page, a new-shift page, the owner's editor with availability and limits, and suggestions. It wrote the pre-selection rule as a pure function with 6 unit tests.
- One of those unit tests caught a wrong rule. The 11:00 to 19:00 shift pre-selected the morning medication reminder, so Kiro changed the rule to judge the part of the day by the middle of the shift.
- The guidance guard flagged the new `/api/schedule/suggestions` routes, because it treats any "suggestions" path as guidance code. Kiro renamed them to `/api/schedule/requests` instead of loosening the guard.
- Kiro walked the done-when at 360 px with the Playwright MCP server on the local stack, as Noah and as Maria, and checked the shift, its version and the audit entries in the database.
