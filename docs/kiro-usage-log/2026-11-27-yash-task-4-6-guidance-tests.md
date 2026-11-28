### 2026-11-27 · Yash · Task 4.6: guidance tests found a missed red flag
- Kiro wrote the 4.6 tests against the real local stack and the route: approved sources only, the urgent notice first, one provenance row per request, and no patient text in the logs.
- The first run found a real safety gap in #63: "He walked out the front door and we cannot find him" showed no urgent notice, because the built-in list had "can't find him" but not "cannot find him" or "them". Kiro fixed it on #63 with a test, and listed the new phrases for Nishita.
- The log test passed even with a planted `console.log` of the request body, because Vitest captures the console separately from `process.stdout`. Kiro made the test watch both, and the planted leak then failed four tests.
- Two more planted faults (options with unreadable sources shown, a response not recorded) each failed several tests.
