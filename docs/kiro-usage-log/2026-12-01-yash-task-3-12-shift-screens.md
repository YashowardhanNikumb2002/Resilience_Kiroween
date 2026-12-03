### 2026-12-01 · Yash · Task 3.12: time left, who is next and the preparation task on the shift screen
- Kiro built the 3.12 screens stacked on #133. They are one self-contained section on `/shift` with its own loader, labels and route, so the shift page changed by one line and the conflict with #83 and #138 stays small.
- The browser check at 360 px, with a test shift ending in five minutes, showed that "Done" looked failed although the database had saved it. The route spread the row's own `status` ("done") over `status: "ok"`. Kiro nested the row under its own key and checked again: every change saved, with one audit entry each.
- Not done: the owner's switch in the schedule editor and the prepare task in the handoff. Both wait for other open pull requests to merge.
