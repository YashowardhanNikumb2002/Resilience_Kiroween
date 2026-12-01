# Interim defaults for tasks 7.10, 7.11 and 7.12 (decided by Yash, Nishita still to review)

Decided by **Yash alone** on 2026-12-01, so the build is not blocked. **Nishita has not reviewed these yet.** She still reviews every item below. If she says Change, the default is replaced and any screen that used it is updated. Nothing here is Nishita's approved wording.

Why: tasks 7.10 and 7.11 were due Nov 30 and 7.12 is due Dec 1. Each has a safe default that Kiro and the spec already propose, so work on the Log a moment, handoff and access screens (#131, #137, #138) can go on.

## What Yash decided

| Task | Interim default | Source of the default |
|---|---|---|
| 7.10 Log a moment buttons shown first | The **default eight** (the tags with `on_default_bar` in `behavior_tags`, at least 3 positive). The tip-to-button mapping stays as proposed in `design.md`, Log a moment. | R15 step 14, `design.md` Log a moment |
| 7.11 Onboarding chunks | The **five-chunk split** 2.1 to 2.5 for "Notice context" and "Coordinate care": 2.1 three parts (before, what happened, after); 2.2 the four checks; 2.3 the Ruth and Hal example; 2.4 tasks and support level; 2.5 handoffs, the bar and "In danger or badly hurt? Call 911 now." Content unchanged. | `blockers-answers-2026-11-28.md`, item 1 |
| 7.12 Default access per role (R20.2) | **Family caregiver:** "Can verify medication" on, the other switches off, every handoff part shown. **Professional helper:** all switches off. | `od-44-caregiver-workflow.md`, "Still for Nishita to confirm", item 1 |
| 7.12 Pre-selected carry choices (R5.8) | "Add" for postponed, not attempted and needs follow-up. "Don't add" for declined, offered and not recorded. | same file, item 2 |

## What Nishita still reviews

- All four rows above. She replies Keep or Change on the pull request, or on the screenshots Yash attaches. The owner can change every default per member or per task, so a Change does not break existing data.
- The 7.12 screenshots (#131, #138). She also says where a screen adds work for caregivers.
- The wording of every screen that uses these defaults stays marked as draft until she approves it. This record does not approve any wording.

## What this does not decide

- Tags shown for the demo persona, the tip texts, and the four Log a moment tip drafts (task 7.9). Those stay with her.
- The owner-labels wording in #131.
