### 2026-11-29 · Suchith · Intake: the owner saves straight to the profile
- Vibe coding on top of the 2.4 spec, on purpose: the team decided in a call that the owner, who writes the answers, should not have to review them again. Kiro read `confirm_intake_fields()` and `submit_intake()` first and found the change needs no database change.
- `POST /api/intake/submit` now confirms the owner's own drafts in the same request. It skips this when a family caregiver saved a waiting section, so answers the owner has not seen are still reviewed. The routine stays a draft.
- Kiro checked the database side in a transaction that rolled back, as the owner of a second circle: the drafts carry the owner's id, confirming them marks the section reviewed, and nothing was left behind. The screens were not run in a browser.
- This differs from R15.2 ("the owner reviews it before it becomes active"). It is flagged in `tasks.md` for Yash and Nishita, and the spec was not changed.
