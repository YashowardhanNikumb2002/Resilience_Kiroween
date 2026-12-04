### 2026-11-28 · Yash · Task 4.4: guidance screens
- Kiro built the "What's happening?" button, the `/guidance` picker and free-text form, and a response view that draws the 4.3 engine's items in order, with the urgent notice first and the disclaimer every time.
- The guidance-sources guard flagged the screen's call to its own route. Kiro narrowed the guard to allow only a literal `/api/` path, and added tests showing that wider addresses are still flagged. It did not move the call out of the guarded folder to get past the guard.
- Playwright MCP ran the flow at 360 px on the local seed. J2's own sentence matched no approved keyword, and no option had a profile template. So J2 is blocked on library content, not on the screen, and the task status says so.
- The Playwright browser hung twice; closing it and opening a fresh one fixed it. The repository folder had been switched to `main` during the run, so the first try loaded the wrong code. Kiro now checks the branch before testing in a browser.
- Not merged: #89 was closed on 2026-12-02, because OD-44 merged task 4.4 into task 3.3 (Log a moment, #137). This entry was copied to `main` from the closed branch.
