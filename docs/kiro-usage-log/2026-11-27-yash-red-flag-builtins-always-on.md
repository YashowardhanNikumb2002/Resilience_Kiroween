### 2026-11-27 · Yash · Red flags: built-in rules always apply
- Suchith's review of #63 found that a single approved keyword rule switched off every built-in phrase, so "she took too many pills" showed no urgent notice once Nishita's first rule was imported. Kiro changed the engine so built-in rules and signals always apply and approved rules only add to them.
- It added Suchith's missed phrases ("we cannot find Henry", "he choked", "banged her head", "dizzy", "keeps wandering", "pills twice", "the front door was open") and an exception list per category, so "fell asleep" is no longer a fall but "fell asleep, then fell" still is.
- Putting the old "skip the built-ins" condition back failed the new test, so the test protects the fix.
