### 2026-12-02 · Yash · Task 0.17: gradient contrast test and font licenses

- Kiro extended `src/styles/tokens.test.ts` to check `ink`, `muted`, `primary`, `border` and the focus ring on the lavender stops of the page gradient. The test reads the stops from `globals.css` and reproduces `color-mix(in oklch, ...)` in code.
- Kiro used Playwright MCP to render both stops in Chromium (`#DFDDEA` at 18%, `#F1F0F6` at 8%) and confirm the test computes the same colors.
- The test found one real gap: `border` on the 18% stop is 2.96 to 1, under the 3 to 1 minimum. Kiro did not change the colors. It marked the pair as a known failure and proposed `border` `#837A91` or a 16% top stop for the team to choose.
- Kiro used web fetch to read the `OFL.txt` files for Figtree and Fraunces in the official google/fonts repository, then recorded both fonts (SIL Open Font License 1.1, with links and no copied license text) in `docs/legal/notices.md`.
