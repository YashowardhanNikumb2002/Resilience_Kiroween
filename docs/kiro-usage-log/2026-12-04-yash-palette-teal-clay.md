### 2026-12-04 · yash · Palette: teal accent and clay-orange alerts

- Yash chose teal for the accent and clay orange for every red alert, from four options Kiro rendered on the real Trends page with contrast and color-vision checks (Machado simulation, CIE Lab distance). Kiro found the whole palette lives in two token files, so the change is small: `globals.css` and `tokens.ts`, plus a new `accentfill` token for chart graphics.
- Kiro updated the spec rows that named the colors (R14.6, R17.3, R17.4, the design appendix) and wrote the decision record. R17.4 said "Red SHALL be reserved for urgent safety notices"; it now says clay orange for urgent notices and alerts and forbids red.
- A first set of screenshots still showed the old colors: the running dev server was serving a stale cached stylesheet after a branch switch. Kiro found it by fetching the served CSS, cleared the (git-ignored) dev cache and restarted, then took the screenshots again. Worth knowing for the next palette check.
- No new tests were added (not asked). The existing token test passes with the new values.
