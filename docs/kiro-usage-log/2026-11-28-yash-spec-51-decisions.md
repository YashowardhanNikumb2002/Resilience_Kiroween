### 2026-11-28 · Yash · Spec update for the #51 decisions
- Kiro turned the #51 decision record into spec rows: R1.2 revised and R1.9 to R1.11 (two-stage onboarding), R2.10 (join info points), R5.16 to R5.18 (thought for today, P0) and R17.6 (the mascot, P1, first to cut), plus tasks 1.11 and 3.13 and the mascot on the not-started list.
- It chose the no-repeat approach for the thought (a per-device deck in `localStorage`, no table) and recorded why in the design, and checked that the onboarding text fits R1.5's five minutes (about 940 words).
- It left task 1.7 alone, because Suchith's #73 already rewrites it, and flagged a mismatch it found on the way: R17.5 says an info point opens on hover or focus, but task 0.7 and `InfoPoint` open only on tap, Enter or Space.
