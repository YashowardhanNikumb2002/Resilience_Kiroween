### 2026-11-28 · Yash · Fixed library keyword groups that matched single words
- Kiro found, while spot-checking the matcher, that a keyword group is a list of alternatives, so `["not","now"]` matched any text with "not" or "now". Two approved cards had this: "A declined task" and "Wants to go out".
- Kiro changed the groups to phrases ("not now", "go out", "go home" and their "going" forms) and checked ten sample sentences. Sentences with only "not" or "now" now match no card.
- Keywords are matching settings, not approved wording. The card texts are unchanged. No new tests.
