### 2026-11-27 · Yash · A property test found a bug in its own test
- CI failed on #8, a docs-only PR. Property 9 (no profile text reaches the audit log) had found a counterexample after 38 random cases: the same field key and the same text, saved under a different group.
- Kiro reran it locally with the printed seed (`FC_SEED=-327617719`) and got the same failure on `main`, so the cause was not #8. The app was right: moving a field to another group is a change and writes one audit entry. The test compared only the text, so it expected none.
- The fix counts a group change as a change. The failing seed and three random runs pass. It is a reminder that a property test checks the test's own model too.
