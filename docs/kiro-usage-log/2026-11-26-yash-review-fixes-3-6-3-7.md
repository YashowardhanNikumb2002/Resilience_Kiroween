### 2026-11-26 · Yash · Review fixes for 3.6 and 3.7 (Suchith's reviews)
- Suchith's Kiro review of #50 found an access hole that our seven planted faults had missed: a helper could write a handoff for a shift they were not on and read its ABC summaries back. Kiro confirmed it in the code before changing anything, then limited handoff writing to people on the shift, owners and family caregivers.
- Planting the bug back failed the new test. The lesson: planted faults only test the rules we thought of, and an independent review found the one we didn't.
- On #47, a new test for declined follow-ups found a second bug: an entry with no shift dropped out of the start panel's follow-ups, because a NULL comparison removed it. Kiro fixed it in both 3.6 and 3.7.
- Kiro also limited draft history to the author, widened the medication-word check, stopped a re-carried task from being listed twice, and added a start window to `start_shift`. 370 database tests pass.
