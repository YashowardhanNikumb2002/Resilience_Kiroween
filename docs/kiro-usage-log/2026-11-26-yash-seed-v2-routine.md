### 2026-11-26 · Yash · Seed v2, part 1: the daily routine
- Kiro added Hal's daily routine to the demo seed: 11 placeholder tasks built from his profile's daily rhythm. Suchith's Today and Tasks screens (2.3) now have real rows on Friday, instead of waiting for the rest of seed v2 on Sunday. Suchith asked for this in his review of the J1 plan.
- It extended `reset_demo()` with one new step rather than writing rows from the script, so the reset stays one transaction and refuses a bad seed without leaving half a demo.
- The reset test now checks the routine in order, that the only medication task is a reminder with no dose or amount in its name, the `routine_template_saved` audit entry, and that a professional helper reads every task. 222 database tests pass.
