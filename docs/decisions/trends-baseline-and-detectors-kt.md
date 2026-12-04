# Knowledge transfer: Trends baseline and code-found patterns (for Yash)

**From:** Suchith (with Kiro), 2026-12-03. **To:** Yash, who owns this work from here.
**Status:** exploration on branch `explore/trends-code-patterns` (stacked on #15, which is stacked on #11 and #10), P1. Nothing here is approved or merged. It is wired into `loadProgress` behind the flag `AI_CODE_PATTERNS_ENABLED`, which is off by default, so nothing changes on the screen until someone turns it on. Do not turn it on before J1 works end to end.

## The idea in one paragraph

Insights come from layers, not from an AI reading every row. Code shapes the data into a table, runs statistics to find patterns, then ranks and filters them. The AI only puts the few kept patterns into plain words, and the existing validator checks that wording. We compare the selected period (7, 14 or 30 days) against the person's earlier recorded days, so a pattern means "different from this person's normal", and small periods are less likely to show noise as a pattern.

| Layer | Job | Done by | Status |
|---|---|---|---|
| 1 | Shape the data into one row per task per day | Code | Built (`buildFeatureRows`) |
| 2 | Find patterns | Code, statistics | Built: group-and-compare (including a comparison inside each part of the day after a hard moment), change over time, unusual day |
| 3 | Rank and filter | Code | Built: minimum entries, minimum size, Benjamini-Hochberg, section rule, at most 2 per section |
| 4 | Word the top patterns | OpenAI `gpt-6-luna` through the existing adapter, then the validator | Built (prompt v11, `checkPatternText`). Needs a model call to run end to end, which has not been done |

## What exists now (all uncommitted)

| File | What it is |
|---|---|
| `docs/decisions/trends-baseline-and-detectors-draft.md` | Draft requirements R8.29 to R8.40 and six open items. Not merged into `requirements.md`. |
| `src/server/trends/detect.ts` | `buildFeatureRows(facts)`, `compareToBaseline(period, baseline, options)`, `DEFAULT_DETECT_OPTIONS`, `twoProportionPValue`. Pure functions, no AI, no database. |
| `src/server/trends/change-point.ts`, `change-point.test.ts` | `findChangePoints` (change in level) and `capPerSection` (at most N per section, generic). Not wired in. |
| `src/server/trends/code-patterns.ts`, `code-patterns.test.ts` | Builds the patterns for the AI (ids, allowed numbers, basis lines). Edits in `prompt.ts` (v11), `request.ts`, `validate.ts`, `week-summary.ts`. |
| `src/server/trends/pattern-section.ts`, `pattern-section.test.ts` | `sectionOfPattern` (rise to needsChange, fall to wentWell) and `mergeCodeFoundPatterns` (dedupe the same part of the day and direction, cap 2 per section). Draft criterion 40. No wording. |
| `src/server/trends/detect.fixtures.ts`, `detect.test.ts` | Seeded fictional history and the rate tests. |
| `src/server/trends/baseline.ts`, `baseline.test.ts` | `loadBaselineFacts`, `findBaselinePatterns` and `findCodePatterns` (all three detectors, earlier days read once). Reads as the caller. |
| `src/server/trends/unusual-day.ts`, `unusual-day.test.ts` | `findUnusualDays`. |
| `src/server/trends/code-found.ts` | The flag `codePatternsEnabled` and `loadCodeFoundPatterns` (detectors, merge, cap). A failure is an empty list. Called from `progress.ts`. |
| `docs/kiro-usage-log/2026-12-03-suchith-trends-baseline-detectors-draft.md` | Usage-log entry. Add your own entry for your part. |
| `.kiro/specs/trends-ai-theme-analysis/requirements.md` | A separate, earlier draft about themes in note text (embeddings and clustering). It needs OD-46 option B, which is still open. It is not part of this work. |

Checked: eslint, `tsc` (no errors in `src/server`) and 289 tests in `src/server` pass, and `npm run check` was run (result in the pull request). Not checked: a run against a real database (the demo seed has one recorded day). A live model check was done (see "Live check" below).

## How `detect.ts` works

1. `buildFeatureRows(facts)` reads `WeekFacts` (from `facts.ts`) and returns one row per task per day: task key, day, weekday, part of the day, completed, not done, "a hard moment earlier that day", and the entry ids. "Earlier" means the hard moment is in an earlier part of the day than the task's part (morning, afternoon, evening). A task with no part of the day never gets the flag.
2. `compareToBaseline(period, baseline)` takes two row lists. For each group (morning, afternoon, evening, hard moment earlier) it compares the share of rows not done in the period with the share in the baseline. It keeps a result only if all of these hold:
   - at least 3 not-done entries in the period (OI-8)
   - at least 10 rows in the baseline group
   - a difference of at least 10 percentage points (the R8.11 rule)
   - a two-proportion z-test p-value that passes Benjamini-Hochberg at a 5% false discovery rate across all 4 groups compared (a group with too little data counts as a comparison with p = 1, and the size filter runs after this step)
3. The result lists the exact counts, the percentages, the difference, the p-value and the ids of the not-done entries. Results are sorted by size of difference.

The thresholds are in `DEFAULT_DETECT_OPTIONS` and are proposals only.

## What is not done (your list)

1. **Baseline plumbing: done and wired, behind the flag.** `progress.ts` calls `loadCodeFoundPatterns` only when the circle's AI opt-in and AI are on and `AI_CODE_PATTERNS_ENABLED` is `true`, then passes the result to `weekSummarySections` as `codeFound`. It adds two paged reads of the earlier days (task entries and moments, 1000 rows per page) on every visit that reaches it, also when the AI summary comes from the cache, because the cache key includes the patterns. Caching the detector result, as `trend_summaries` does for the AI text, is the next step if the read time matters. A failed read gives an empty list and logs the code `code_patterns_failed`. Still to do: run it against a database with history, and check the read time and that a family caregiver with "Can see trends" gets the same rows (it reads as the caller).
2. **Detectors: three built.** Group-and-compare, change over time and unusual day (`unusual-day.ts`: exact binomial test of the day's not-done count at the usual share, also checked against how much the daily share really moves, then Benjamini-Hochberg across the days of the period). Over 1000 seeded runs: no unusual day planted, 1.9% report anything; one day with 80% not done found in 93.9%; a day with 50% not done found in 32.6% (it is cautious); a day with nothing left undone against a steady 50% found in 83.7%. The draft's fourth detector, "when A was recorded, B often followed", is covered by the comparison inside each part of the day after a hard moment (`hardEarlierInBand`), so no separate one was built. A first version of the unusual-day test used a normal approximation and reported 10.7% false alarms on no-pattern history, because small daily counts have a heavier tail than the normal curve. Change-point results over 1000 seeded runs: no change planted, 0.8% report anything; evenings 15% to 60% not done from day 95 found with the start day within 4 days in 95%; a change that began 10 days before the period found in 95.5%; a change 50 days before the period reported in 1.3% (older than one period length, so not reported); a weak change (15% to 30% over 9 days) found in 12.6%. It is cautious: it allows for every split day it could have chosen, so small or short changes are missed.
3. **Ranking, cap and section rule: built as a proposal (criterion 40), needs approval.** A rise in not done goes to "What might need a change", a fall to "What went well", at most 2 each. Check with Nishita that a fall in "not done" reads as "went well" and that the part-of-day patterns do not also belong in "Times of day". Known gap: feature rows include medication and clinician-recommended tasks, so they count toward a part-of-day pattern. No suggestion is attached to a pattern, but R8.16 says those tasks get no Suggestion, so confirm that is enough.
4. **AI wording step: built, not wired into the page.** Prompt v11 adds `code_found_patterns` to the request and `pattern_texts` to the answer. `code-patterns.ts` builds the patterns (ids p1, p2, ..., only entries that are in the period's facts, the allowed numbers, and plain basis lines). `validate.ts` has `checkPatternText`: id must be one code sent and used once, same text rules as an inference, only that pattern's numbers, a hedge word, its part of the day named, no wording that says the opposite direction. A failing text drops only that pattern and never makes the screen fall back (decided with Suchith 2026-12-03, an exception to R8.19 for Yash and Nishita to confirm). With AI off nothing shows for these patterns. Code-found texts show before AI-proposed ones under the same section, at most 2 together. `weekSummarySections` takes an optional `codeFound` list, default none, so nothing changes until `progress.ts` passes patterns in (needs `findBaselinePatterns`, `findChangePoints`, `mergeCodeFoundPatterns`). Prompt v11 changes the cache key, so stored summaries regenerate once. `safety-reviewer` found no violations in the new rule and the basis lines. Not done: removing an AI-proposed pattern that repeats a code-found one (criterion 39), the repair call for pattern texts (a failed text is dropped, not repaired), and drop codes in the log for pattern texts (`droppedPatternTexts` is on the validation result but `drops.ts` does not log it yet). Not checked: that the page labels these as Pattern noticed (it reuses the inference display). The basis line for a change shows a raw date (YYYY-MM-DD) and says "not done", which Nishita should word.
5. **Plain-language wording** that compares with earlier days, for example "compared with the earlier weeks recorded". This is Nishita's to approve.
6. **A fixed-sentence version** for when AI is off, so the screen still works (R8.19).
7. **Tests and sample run: built, thresholds not final.** `src/server/trends/detect.fixtures.ts` generates fictional history (seeded, so it repeats) and `detect.test.ts` counts rates over 1000 seeds (10 tasks, 90 baseline days, 14 period days, 15% not done). Measured: no pattern planted, 4.2% of runs reported something (test limit 6%). Afternoon tasks not done 55% of the time in the period: found in 99.8% of runs. A hard-moment pattern planted (not done 60% after a hard moment, hard moments on 40% of days): found in 93.7%. **Fixed 2026-12-03:** "a hard moment earlier" first mirrored a planted afternoon pattern in 43% of runs, because it shared rows with the afternoon and evening. It is now compared inside each part of the day (dimension `hardEarlierInBand`: tasks after a hard moment against the other tasks of the same part of the day, in the period), and it mirrored in 2.2% of runs. The real demo seed cannot be used (one recorded day).

## Decisions you need to make (open items in the draft)

1. ~~Minimum earlier recorded days~~ Decided by Suchith on 2026-12-03: 14 (`BASELINE_MIN_RECORDED_DAYS`). Yash confirms.
2. ~~Baseline length~~ Decided by Suchith on 2026-12-03: up to 90 days (`BASELINE_MAX_DAYS`), not all earlier days. Yash confirms.
3. ~~Minimum difference and correction~~ Decided by Suchith on 2026-12-03: 10 points, and Benjamini-Hochberg at 5% across every comparison in a run (`benjaminiHochberg` in `detect.ts`). The change-point detector stays cautious in the first version (revisit after a run on real entries). Yash confirms. Still to do: a sample run on the demo data.
4. ~~Replace or run beside~~ Decided by Suchith on 2026-12-03: run beside, code-found patterns first (draft criterion 39). It narrows OD-46 option A and does not remove it. Yash confirms. Watch: both kinds carry the same Pattern noticed label, so check real output for AI-proposed patterns that look as sure as code-found ones but rest on weaker evidence.
5. With Nishita: the wording of criteria 36 and 37 and the part-of-day boundaries.

## Rules that apply (do not skip)

- **Product safety:** no diagnosis, stage, cause or score. Say "observed together", never "caused by". Support level stays per task and is never added up. A red-flag match shows the escalation notice first. A change of plan is a Suggestion the owner confirms.
- **Labels:** every pattern is **Pattern noticed** and links to its entries (R8.2).
- **Data sent to the provider:** structured entries only, no free text, no names, no recorder (R8.20, R8.25). The AI opt-in (R2.6) and `AI_TRENDS_ENABLED` flag apply. Do not log patient free text.
- **Not used in this build:** clustering of days, driver analysis, and an AI that queries data in a loop (draft criterion 38). Each needs its own spec first.
- **Process:** branch and pull request, `npm run check` before opening it, Suchith reviews your pull request. Nishita approves wording by seeing it (screenshots or a preview). Add a usage-log entry in the same pull request. Edits to `requirements.md` for R8 need her wording sign-off.

## Decisions already made (do not reopen)

- Provider is OpenAI, model `gpt-6-luna`, backup Claude Haiku 5.5 (OD-43, reconfirmed 2026-12-01). Kiro itself cannot be the app's runtime AI.
- Tableau Pulse was considered and rejected: separate paid license, data leaves our consent controls, and we could not control its wording. We copy its method (rank by how notable, pass only the top few) in our own code.
- Analyzing only the selected window is weaker than using earlier history as a baseline. The window stays what the caregiver sees. The earlier history is only for comparison.

## Where to start

Read `docs/decisions/trends-baseline-and-detectors-draft.md`, then `src/server/trends/detect.ts` (about 190 lines), then `facts.ts` (`WeekFacts` and `buildWeekFacts`) and `select.ts`. Item 1 in the list above is the first thing to build. Ask Suchith about anything in the OD-46 history.


## Also done in this pass

- **Repeats removed (criterion 39):** an AI-proposed pattern is left out when a code-found pattern in the same section is about the same part of the day and the AI claim is about exactly that one part (`aboutBands` in `validate.ts`). Weekday-only and unusual-day AI patterns are not compared.
- **Drop codes:** a dropped pattern text is logged as `aiItem: pattern` with the codes `unknown_pattern`, `not_about_pattern`, `wrong_direction` or the usual text-rule codes. Codes and section only, never text.
- **Pre-existing flaky test, not caused by this work:** `validate.property.test.ts`, "any fault is caught: ...", fails on a random seed about 1 run in 6 to 10. Seed 1323377994 fails the same way on the original `validate.ts`, so this work did not cause it. Counterexample: a task with no part of the day, three carried-over items and a `duplicate_item` fault. It can fail `npm run check` at random. Someone should look at it.
- **History seed for a database run: not done.** It would write fake entries into the demo circle, which Nishita's persona pack feeds, so ask her first. A script that adds history only to a local database, and never to the demo host, would avoid that.

## Live check (2026-12-03, Suchith's OpenAI key, generated fictional facts only)

Four runs through the real model (`gpt-6-luna`, about 8,000 tokens in and 1,500 out per call, a fraction of a cent each). What they found:

- **Ranking was wrong, now fixed.** Two unusual days (83 and 43 points) pushed a broad afternoon pattern out of the cap, because one day has few rows and so a large difference in points. Patterns are now kept by strength of evidence (smallest p-value), then size (`mergeCodeFoundPatterns`, with a regression test).
- **The model broke two rules in its first pattern sentences:** no hedge word, and two numbers in one sentence ("59% ... compared with 23%"). Both are caught by `checkPatternText`. Fixes: the prompt now says to always use may, might, seems or seen together and that "7 of 10" counts as two numbers, with two example sentences; and a failed pattern sentence now gets one repair attempt (`pattern_text` in `repair.ts`), also when the four sections passed.
- **An example sentence of mine was itself invalid** ("about half of them": the validator bans "them"). Caught by running the examples through the validator before relying on them.
- **With no recorded moments in the facts, the whole screen failed every time** (the model wrote "steadier" and "less settled", which need a recorded tag), so no patterns showed. That is the existing all-or-nothing rule, not this work. Real entries have tags.
- **With moments recorded, 3 of 3 runs showed the AI screen after one repair call, with both code-found patterns shown** (an afternoon change and an unusual Monday), before the AI's own pattern, as designed. The summary failed its first check in all 3 runs ("better" or a similar ranking word), and the repair fixed it. That costs a second call on every uncached visit. It is a prompt problem for the summary section, not for patterns.
- **Not checked:** a different model, real caregiver entries, and the display of these patterns in #15's `PatternList`.
