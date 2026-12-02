### 2026-11-29 · suchith · Owner-only decisions on care-team items, checked in the browser
- Asked Kiro for the owner's own care-team items to skip confirm and decline, and for only the owner to decide on family caregivers' items. Kiro asked which of two meanings was intended before it built anything.
- Kiro wrote one migration that changes only the role check in `decide_clinician_recommendation()`, updated three database test files to match (281 tests pass), and made the owner's add form confirm the item in the same request.
- A browser run with Playwright as Ruth and then Maria found a real bug: the route's answer overwrote its own `status: "ok"` field, so a saved item showed "We could not save that." Kiro fixed it and reran the check.
- The change goes against R13.3 as written. It is recorded in `tasks.md` for Yash and Nishita to confirm.
