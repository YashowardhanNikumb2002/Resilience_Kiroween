### 2026-12-01 · Suchith · Review fixes for #113 split out of a mixed working tree

- Kiro read Yash's reviews on #113, #114 and #115 and summarized the open blockers per pull request.
- The fixes for all three had been made together in one working tree on another branch. Kiro sorted them by pull request, applied the #113 part to its worktree with a three-way merge, and removed the `details` lines that belong to #115 (types, the intake summary and the `submit_intake()` migration).
- Kiro checked the timestamps of every open pull request's migrations before renaming, and found that `20261201030000` and `20261201031000` were already used by #1.13, so the #113 migrations moved to `2026120107xxxx`.
- Kiro first made the "What's happening?" button show on the setup screens, following Yash's review. The team then decided not to show it there, so Kiro took that change out again and updated R15.7 to match.
