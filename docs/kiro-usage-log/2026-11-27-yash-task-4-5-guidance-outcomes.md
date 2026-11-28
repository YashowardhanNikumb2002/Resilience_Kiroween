### 2026-11-27 · Yash · Task 4.5: linking a tried tip to an observation
- Kiro built `link_guidance_tip()` for "I tried this". It checked the engine on #63 first, so the database reads the tip from the response the caregiver actually saw (`output_snapshot`) instead of trusting the screen.
- It noticed that the 4.2 import replaces card options when content changes, so a foreign key to the option would break old links or block imports. The function copies the tip text and source onto the observation, and the personal line from the profile is never copied (tested).
- The design says nothing may count how often a tip "worked". Kiro turned that into a test: no view in the database may read the tip link. A second test checks the four new draft texts for causal words.
- All 12 tests passed on the first run, so it planted two faults (any response in the circle accepted, any option id accepted). Each failed a test.
