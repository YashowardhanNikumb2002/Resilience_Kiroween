### 2026-11-28 · Yash · Task 2.6 phase 2 security-rule tests (gap analysis)

- Kiro, run as a sub-agent in its own worktree, compared the phase 2 migrations (plan and tasks, task entry, intake, clinician recommendations) with the existing tests in `supabase/rls` and listed what the four areas of task 2.6 still lacked.
- It added `supabase/rls/phase2-checks.test.ts` (15 tests): the CHECK rules run with triggers off, the medication verify grant, and recommendation links. No migration or app code changed.
- Each new test was shown to fail: 33 small mutations of the test inputs and assertions were applied one at a time, and every one made the file fail. No fault was planted in the shared database, so this checks the tests, not the migrations.
- It found that the `clinician_recommendations_decided` CHECK accepts a decided item that has `decided_by` but no `decided_at` (or the reverse). The function always sets both, so the test does not assert it. Reported to Yash, not fixed.
