### 2026-12-02 · Yash · Merged ten PRs after a local dry run

- Yash chose to merge his ten open PRs without Suchith's Approve (an exception to OD-37). Each PR got a note saying so, plus a note for Nishita where her files changed. Before merging, Kiro checked that no two PRs redefined the same database function, and that the migrations sort in merge order.
- Kiro merged all ten branches together in a local branch and ran `npm run check`, 10 pgTAP tests and 821 security-rule tests on a fresh local database. All passed. The dry run found one conflict GitHub had not shown yet: #139's Schedule tab and #141's Trends rename on neighbouring lines. Kiro pushed the same resolution to #141 and fixed the "five tabs" text in `design.md` and `BottomNav` (there are six now).
- After the merges, `main` was identical to the tested tree and its CI passed.
- What did not work: a zsh word-splitting slip made the merge script stop before the first merge, because the checks compared one long string. Using separate variables fixed it. Nothing was merged in a wrong state.
