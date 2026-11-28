### 2026-11-28 · suchith · Small open items on #72 (safety page, not-found, design notes)
- Used Kiro to fix four small items from the #72 description: the safety page Back link now returns to the page the person came from (falls back to Today), the safety page has no bottom navigation, the not-found button reads "Go to Today" for a signed-in person, and `design.md` lists the real type sizes and the five tabs.
- Kiro checked the built app with a signed-out request (`/safety` returns 200 with a Back link to Today and no navigation). It did not try the signed-in cases or the history-back click in a browser, and added no tests.
- Left alone: the onboarding step back link (task 1.7 on #73 deletes that page), the input style (needs a decision), and the circle-name query on every page.
