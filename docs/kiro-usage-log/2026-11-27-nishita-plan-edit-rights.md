### 2026-11-27 · Nishita · Who can create and change tasks
- Nishita gave a rule in plain words: the owner makes tasks, the app later suggests tasks for the owner to approve, and others only suggest unless the owner gives permission. Kiro wrote it up in `docs/decisions/plan-edit-rights.md` and did not edit the specs, which Yash owns.
- Kiro checked the merged code first. It found that `save_routine_template()` still lets any family caregiver edit the plan, and that OD-33's 24-hour fallback conflicts with the new rule. Both are flagged for Yash, and the OD-33 question is flagged for Nishita.
