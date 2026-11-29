### 2026-11-28 · Yash · Two Kiro sessions in one folder
- Two Kiro chats worked in the same repository folder. While one was testing the #69 branch, the other applied Nishita's library approvals and committed and pushed them onto that branch, because it was the branch checked out.
- The first session noticed an unfamiliar commit before merging #69 and stopped. The second session then reverted it on #69, moved the approvals to their own pull request (#78), and continued in its own `git worktree`.
- Lesson: one folder per active session. A second session uses `git worktree add` (as the second one did after the clash), so a branch switch or commit in one cannot land in the other.
