### 2026-11-26 · Yash · InfoPoint was stranded on a side branch
- While reviewing #51, Kiro found that Suchith's `InfoPoint` (task 0.7) had been merged into `task-0.6` in #20, and that branch never reached `main`. The join info icons from #51 need it.
- Kiro opened #52, which merges `task-0.6` into a fresh branch from `main`, so Suchith's commits and authorship are kept. The only conflicts were in the package files, and it kept both sets of test tools.
- Suchith's Kiro review found that the component does not return focus to the button after a tap outside, which the design requires. 0.7 is unticked until he fixes it or accepts the difference.
