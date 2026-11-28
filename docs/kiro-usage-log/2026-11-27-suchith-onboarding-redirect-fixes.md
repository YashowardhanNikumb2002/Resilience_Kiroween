### 2026-11-27 · Suchith · Onboarding redirect fixes, checked with a throwaway account
- When Suchith asked what exists for task 1.7, Kiro read the onboarding code and found that finishing the last part still went to `/` (the old placeholder page). Kiro had missed it when adding `HOME_PATH` earlier the same day.
- Suchith found a second bug by hand: an account with all four parts done jumped from part 1 straight to Today. Kiro changed the step button so only the last part goes on to Today.
- Kiro checked both paths in Playwright MCP with a throwaway local account, so no demo password was typed. With every part done, part 1 → 2 → 3 → 4 → Today. With nothing done, the same order, then Today. Kiro then deleted the account.
