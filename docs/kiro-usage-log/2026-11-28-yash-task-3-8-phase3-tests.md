### 2026-11-28 · Yash · Phase 3 security-rule tests (task 3.8)
- Asked a Kiro sub-agent (working in its own git worktree) to compare the existing tests in `supabase/rls` with the phase 3 tables and functions and list what was missing. It found gaps in who may close a carried-over item, addenda, "I've read this", profile-note decisions and the bar cards with a real card.
- It added `supabase/rls/phase3-security.test.ts` (30 tests, five personas through the real API) with its own fixtures. No migrations or app code changed, and no property tests were written (task 3.9).
- Each test was checked by changing one assertion at a time and re-running: every change made its test fail, then the file was restored. No fault was planted in the database, because the local stack is shared.
- The new tests found no bug. Not used: property-based tests, hooks, steering changes.
