### 2026-11-27 · Suchith · InfoPoint: focus returns to the button after a tap outside
- A Kiro sub-agent review of #52 found the gap (focus lost after a tap on page text) and drafted a patch. Kiro applied it on the #52 branch.
- The first version of the patch checked focus when the finger lifted and the new test still failed. A touch moves focus after that point, with the mouse events the browser sends next. The check now runs one tick later. Without that fix, the test fails.
- Two new tests (17 pass in total): focus returns to the info button after a tap on page text, and focus stays on a text field that was tapped. The screen-reader check (open item 2) is not done.
