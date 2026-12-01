### 2026-11-29 · suchith · Two routine bugs found by checking the data behind a screen
- While fixing "Save routine goes nowhere" in the intake, Kiro read the database after a save and saw the extra details were gone. The editor had never sent them, so every save cleared them. Kiro fixed it.
- The same query showed 14 switched-on tasks inside switched-off routines. Those tasks had been showing on Tasks. Kiro now filters them out on the screens and wrote up the database fix in `tasks.md` for Yash.
- Kiro moved the intake's routine editor to its own page with no bottom navigation, and checked in the browser that Save returns to the review with the details kept.
- Note added 2026-12-01 (review on #115): of these three, only the first (the editor sending the details) is in #115. The filter for tasks in switched-off routines reached `main` with #88, and the intake routine page is in #113.
