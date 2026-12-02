### 2026-12-01 · Yash · Task 1.11 join info points, taken over from Suchith
- Vibe-coded without a spec change, because R2.10, R17.5 and the kept texts (decision record on #51) already described it. Kiro found that nobody had started it, read `InfoPoint`, the invite page and the approved texts, and built a `JoinInfoPoints` list plus a 5-test unit test.
- Playwright MCP checked the signed-in invite page at 360 px and found the layout jumped when a panel opened. Kiro changed the rows to a right-aligned column and rechecked.
- The first browser run showed a different app on the same port, started from another worktree. Kiro found it with `lsof`, left it alone and used port 3101. It also noticed the local database already held demo data from another session before it blamed its own environment.
- The signed-out state was not screenshotted, because the shared browser held a signed-in session. It was checked from the page output and the unit test only.
