# Who can create and change tasks in the plan

**Decision by Nishita, 2026-11-27.** Proposed number OD-41 (Yash assigns). Yash puts it into `requirements.md`, `design.md` and `tasks.md`.

## Nishita's words

> The owner can primarily make tasks initially, but later on as the app learns from all the inputs, the app suggests tasks, which the primary caregiver/owner can approve or change. As for the other users, they can suggest changes, but they cannot make changes unless given authorization by owner.

## What this means

| Who | Create, edit or remove tasks in the plan | Suggest a change | Record a task during a shift (status, support level, notes) |
|---|---|---|---|
| Owner | Yes | n/a | Yes (no change) |
| App (P1 suggestions, R15.3) | No. It only proposes tasks. The owner approves or changes each one, and the approval goes in the audit log | Yes | n/a |
| Family caregiver | **Only if the owner has given them permission** | Yes | Yes (no change) |
| Professional helper | **Only if the owner has given them permission** | Yes | Yes, own entries (no change) |

- **"Make tasks"** means the routine and plan: `save_routine_template()` and `task_definitions`. It does **not** mean recording what happened during a shift. Everyone keeps recording through `save_task_entry()` as now.
- **Permission** is a per-member setting the owner turns on or off ("Can edit the plan"). It works like the existing "verify medication administration (if granted by owner)" in the permission matrix. Turning it on or off is audited.
- **A suggestion** from a caregiver is a proposal that the owner sees and approves, changes or declines. It never changes the plan by itself.
- The rules that already hold stay the same: no medication timing or doses in any suggestion, and suggested plans are proposals only (product-safety rules).

## What changes from today

1. **Permission matrix (requirements 1.6):**
   - "Daily plan template" for a family caregiver changes from "R, E" to "R, suggest; E if granted by owner".
   - The professional helper changes from "R" to the same.
2. **Database:** `save_routine_template()` (task 2.2, merged in #45) allows owner **or family caregiver** today. It should allow the owner, plus any member the owner has granted permission. Everyone else gets "access denied".
3. **OD-33 conflict, Yash to check with Nishita.** OD-33 lets a family caregiver approve a suggested plan when the owner is marked away or after 24 hours. Under this decision that should happen only if the owner has given that caregiver permission. Kiro's reading: the permission replaces the 24-hour fallback. Nishita has not confirmed this yet.
4. **New, small:** a place to hand in suggestions. A "Suggest a change" button on a task, saved as a proposal for the owner, could reuse the R3.7 profile-proposal pattern. P1 unless Yash says it is cheap.

## Not changed

Recording tasks, observations and handoffs. Invites (OD-28 and OD-40). Clinician-recommended items (R13), which already need confirmation.
