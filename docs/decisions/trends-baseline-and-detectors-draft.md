# Trends: earlier-history baseline and code-found patterns (draft requirement changes)

**Status:** draft proposal, not approved. It changes nothing in `requirements.md` yet. If the team accepts it, the criteria below become R8.29 to R8.40 (P1, after J1 works) and the open items go to Yash and Nishita. Wording in quotes is a draft for Nishita.

## Why

- Today the Trends screen analyzes only the selected period (7, 14 or 30 days). A period holds few rows per group, so a small group can look like a pattern by chance.
- The person's earlier recorded days give a baseline: what is normal for this person. A pattern is worth showing when this period differs from that baseline, not only because it appears.
- R8.22 to R8.27 let the AI propose patterns and the server verify them. This draft adds a second source of candidate patterns: code (statistics) over the whole record. The AI still only words what it is given.

## How it relates to existing criteria

- It adds to R8.11 (period against the previous period). It does not replace it.
- It reuses R8.2 (links to entries), R8.9 (not enough data), R8.18 (wording limits), R8.20 (what may be sent), R8.23 (at least 3 entries), R8.27 (section fit, at most 2 per section) and R4.9 (support level per task only).
- The AI call is unchanged: OD-43 provider, opt-in R2.6, all or nothing R8.19.

## Proposed acceptance criteria

29. THE SYSTEM SHALL build, on the server, one table of features from the circle's structured entries, one row per task per day. Columns: task, date, weekday, part of the day (the routine's time groups, R8.17), task status, support level, "What got in the way" choice, moment tags, whether a hard moment was recorded earlier the same day, and the id of the source entry. The table SHALL hold no free text, no name and no recorder (R8.20, R8.25).
30. WHERE the circle has at least a minimum number of recorded days before the selected period (14 days, open item 1; decided by Suchith 2026-12-03, Yash to confirm), THE SYSTEM SHALL compare the period against a baseline made of the circle's earlier recorded days (up to the 90 days before the period starts, not all earlier days; decided by Suchith 2026-12-03, Yash to confirm). WHERE it has fewer, THE SYSTEM SHALL use the period alone, as today (R8.9).
31. THE SYSTEM SHALL find candidate patterns in code, not by the AI, with these detectors: (a) a part of the day that differs from the baseline, and tasks that came after a hard moment earlier the same day, compared with the other tasks of the same part of the day in the period (so it cannot mirror a pattern of that part of the day), (b) a change in level over time, (c) an unusual day or week, (d) "when A was recorded, B was often recorded after", compared inside one part of the day so it cannot mirror a pattern of that part of the day. Each result SHALL carry exact counts and the ids of its entries.
32. THE SYSTEM SHALL keep a candidate only WHEN (a) at least 3 entries support it (OI-8), (b) its difference from the comparison group is at least 10 percentage points (R8.11), and (c) it passes the Benjamini-Hochberg method at a 5% false discovery rate across every comparison made in the run (decided by Suchith 2026-12-03, Yash to confirm).
33. A change in level (criterion 31b) SHALL be shown only WHEN it began inside the selected period or within one period length before it. An older change SHALL NOT be reported as news.
34. THE SYSTEM SHALL rank the kept candidates by how large the difference is and pass at most 2 per section to the wording step (R8.27). It SHALL never rank the person, and SHALL use support level per task only (R8.5, R4.9).
35. THE AI SHALL receive only the kept patterns, as structured facts with their counts. It SHALL NOT receive the baseline rows or the whole table. THE AI SHALL NOT change a count, a date or a group. THE counts shown to the caregiver SHALL come from code.
36. THE wording of each pattern SHALL say what was recorded together and SHALL compare against earlier days in plain words (for example "Afternoons had more tasks not done than the earlier weeks recorded"). It SHALL NOT state a cause, condition, diagnosis or stage, and SHALL pass the same checks as R8.18 and R8.24. Each pattern SHALL be labeled **Pattern noticed** and link to its entries (R8.2).
37. WHERE a pattern shows more support used or more tasks not done, R8.12 applies: neutral wording, at most one Suggestion with an approved source or the caregivers' own recorded pattern, the care-team prompt, and the escalation notice first WHERE a red-flag rule matches (R7.9).
38. THE SYSTEM SHALL NOT, in this build, use clustering of days, driver analysis, or an AI that queries the data in a loop. Day types need neutral names that Nishita approves, and the loop needs its own spec (limits on calls, queryable fields, consent checks).
39. (Decided by Suchith 2026-12-03, Yash confirms.) THE SYSTEM SHALL run code-found patterns and the AI-proposed patterns of R8.22 to R8.26 together. In each section, code-found patterns SHALL take the slots first, and AI-proposed patterns SHALL fill the slots that are left, up to the limit of 2 per section (R8.27). WHERE an AI-proposed pattern describes the same group and direction as a code-found one, THE SYSTEM SHALL show only the code-found one. Every AI-proposed pattern SHALL still pass the checks of R8.23 to R8.27 unchanged.
40. (Proposal 2026-12-03, Yash and Nishita approve.) THE SYSTEM SHALL place each code-found pattern in one section only, by direction: more tasks not done than before in "What might need a change", and fewer tasks not done than before in "What went well". "Times of day" SHALL keep its own counts (R8.17). Each section SHALL keep at most 2 patterns, largest difference first (R8.27), so a positive pattern cannot push out one about a real change. WHERE the period-against-earlier-days comparison and the change-point detector report the same part of the day in the same direction, THE SYSTEM SHALL show the one with the larger difference. A pattern about a hard moment earlier the same day SHALL never be merged with a part-of-the-day pattern.

## Open items

1. ~~Minimum earlier recorded days~~ Decided by Suchith on 2026-12-03: 14. The baseline grows on its own up to the 90-day cap, so starting at 14 loses nothing. A thin baseline shows fewer patterns, not false ones (minimum rows per group and the significance check still apply). Yash confirms.
2. ~~Baseline length~~ Decided by Suchith on 2026-12-03: up to 90 days, not all earlier days. Yash confirms. Reason: a baseline of the recent past stays close to the current routine and care, and a fixed cap keeps the read size and time bounded.
3. ~~Minimum difference and correction~~ Decided by Suchith on 2026-12-03: keep 10 percentage points (the R8.11 rule), and use the Benjamini-Hochberg method at a 5% false discovery rate across every comparison in a run. Yash confirms. A sample run on the demo data is still needed to see whether anything passes.
4. ~~Replace or run beside~~ Decided by Suchith on 2026-12-03: run beside, code-found patterns first, with every AI-proposed pattern still passing R8.23 to R8.27 and the limit of 2 per section kept. This narrows OD-46 option A (R8.22 to R8.26) and does not remove it. Suchith and Yash confirm, because it changes a decision of 2026-12-02. See criterion 39.
5. The wording in criteria 36 and 37, and the sentence "compared with the earlier weeks recorded". Nishita.
6. Time-of-day group boundaries (already open under OD-46). Nishita.

## What this does not change

- No new data leaves the app. The history stays in the database, and only the top patterns go to the provider (R8.20).
- No extra AI cost. The detectors run in code, and the AI call carries the same few facts.
- OD-46 option B (sending notes) stays open and is not needed.

## Decisions recorded 2026-12-03 (Suchith, Yash confirms)

- Keep the 10-point rule and Benjamini-Hochberg at 5% (open item 3).
- Keep the change-point detector cautious in the first version. A pattern shown wrongly costs more than a small change that goes unreported, and the rule-based "What might need a change" items always show (R8.16). Revisit after a run on real entries: lower the minimum segment days or relax the correction, and use the generated-history tests to check the false alarm rate.
- All rates were measured on generated history only, so every threshold is provisional.

## Decisions recorded 2026-12-03, wording step (Suchith, Yash and Nishita confirm)

- If the AI sentence for a code-found pattern fails a check, only that pattern is dropped. The four sections do not fall back to fixed sentences. This is an exception to R8.19 for these patterns, because their numbers are exact and one lost sentence is a small loss.
- With AI off, nothing shows for code-found patterns. A fixed sentence needs Nishita's wording first.
