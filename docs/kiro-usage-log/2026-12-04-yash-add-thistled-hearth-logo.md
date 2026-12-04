### 2026-12-04 · Yash · Thistled Hearth logo added to the app
- Yash put the approved logo file in the repo. Kiro resized it with `sips` into a header image, a browser icon (`src/app/icon.png`), an Apple touch icon and the favicon, and shows the logo next to the wordmark in the header.
- Kiro checked the header at 360 px in a browser with the Playwright MCP server. The logo and the two-word name fit on one line. The first check showed an unstyled page because the temporary worktree used a symlinked `node_modules`. A cloned `node_modules` fixed it.
- Not done: there is no web manifest in the app yet, so there is no installable-app icon to set. Kiro did not add one because no task asks for it.
