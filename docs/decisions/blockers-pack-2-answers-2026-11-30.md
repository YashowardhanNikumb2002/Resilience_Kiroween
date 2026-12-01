# Nishita's answers to blockers pack 2 (2026-11-30)

**Status:** Nishita answered the click-to-select page on 2026-11-30 (evening). It closes the open items of tasks 7.9 to 7.12 in `nishita-to-do.md`. "Approved" means she chose Keep or wrote the wording herself, and her words are used as she wrote them. **Open** rows say who decides next.

## Approved

**Shift and handoff lines (7.9, section A of `wording-review-answers-2026-11-29.md`)**

| Where | Text |
|---|---|
| Link on the Shift screen | End of shift: review and sign the handoff |
| Button on a carried-over task you finished | Mark as done |
| Button on a carried-over task you will not do | Not doing this task |
| Heading above carried-over tasks | Carried over (unchanged) |
| Reason box after that button | Why is this task not being done? (a few words) |
| Confirm button | Save |
| Cancel button | Cancel |
| Handoff already submitted (both places) | A handoff for this shift was already submitted. You can add your notes to it as an extra note. |

**Checks of her wording (7.9, section B)**
- Under a carried-over task: "Carried over from {name}, {when}". With no name known: "Carried over {when}".
- Limits box label: "Limits (for example, no overnights)".
- Tour card: "For a hard moment, it shows ideas from approved sources to help you log."
- After an aide adds a profile note: "Sent to the owner for approval."
- Grammar: "You are not part of a care circle. Please reach out to the owner for access." / "Nothing changes until the owner approves it." / "Sent to the owner for approval."
- Add to profile help, two versions:
  - Aide: "...it will be sent to the owner for approval."
  - Owner or family caregiver: "...it is added to the profile right away."
  - Both keep: "Medication information belongs in Care instructions, entered from the care team."

**Tip texts in Log a moment (7.9, section C)**
- `tipTriedButton`: "I tried this". **Approved.**
- `recordWhatHappenedButton`: **dropped.** Remove it.
- `afterTipPrompt`: **dropped.** "Did it help?" covers it. Remove it.

**Today and Tasks (2.3)**
- Count line, Nishita's wording: "{done} of {total} tasks recorded today. This is a counter, not a grade."
- "Reasons:" with the colon.
- Session-ended message: "Your session ended. Sign in again. Your answers are kept."

**Log a moment buttons shown first (7.10)**
- The default eight, used when the owner has not chosen:
  - Hard moments: Agitation · Repeated questions · Wandering or exit-seeking · Distress during hygiene · Sleep or late-day changes
  - Good moments: Successful reassurance · Enjoyable activity · Felt close
- Under "More": Communication frustration, Medication declined, Changes around meals or preferred activities, Shared a laugh. The intake can still change the buttons from the lookup table.
- Tips per button (`match_tags`):
  - `distress_during_hygiene` shows "A declined task"
  - `wandering_or_exit_seeking` shows "Wants to go out"
  - `repeated_questions` shows "Asks the same question again"
  - `sleep_or_late_day_changes` shows "Restless late in the day"
  - The other buttons show the four checks and the safety information.

**Onboarding chunks (7.11).** Notice context and Coordinate care are shown as 5 short pop-up screens, "2.1 of 2.5" to "2.5 of 2.5", with Back and Next. The content is the approved text in `blockers-answers-2026-11-28.md`.
- 2.1, Nishita's wording: "Write what you saw in your words using (before, what happened, after) format." The three parts follow.
- 2.3, the example with Ruth and Hal at bath time: **approved.**
- 2.5, handoffs, Log a moment, and "In danger or badly hurt? Call 911 now.": **approved.**
- 2.2 and 2.4: **open**, see below.

**Access and carry-over (7.12, `od-44-caregiver-workflow.md`)**
- Family caregiver default: "Can verify medication" on, the other switches off, all handoff parts shown. **Approved.**
- Aide default: all switches off. They see the note, the tasks added to their shift, and any incident that showed the urgent safety notice. **Approved.**
- Pre-selected at handoff: "Add to the next shift" for postponed, not attempted and needs follow-up. "Don't add" for declined, offered and not recorded. **Approved.**
- **Added by Nishita:** each status shows a short explanation under it. The wording is open, see below.

**Which data feeds what (Nishita's note)**
- **Approved.** Log a moment data feeds the handoff summary, the progress screen and the weekly AI summary (when it is built).
- **Approved, Nishita's note:** "Data from Tasks and other user activity also feeds into handoff summary, progress screen, weekly AI summary and Profile suggestions." The summaries and suggestions use everything caregivers record, not only Log a moment.
- **Approved.** Profile suggestions from Log a moment and the other records wait until after Dec 1 (P1, R3.7).

## Open

1. **"You tried:" (`tipTriedLine`).** Nishita asked what it is. Kiro explained in chat: when a caregiver taps "I tried this" on a tip, the saved moment later shows which tip they tried, for example "You tried: Offer a real choice: now or in 15 minutes." Nishita picks the wording or keeps it. Until then it stays a draft.
2. **2.2, "means" in the clinician line.** Nishita says "means" is not the right word in "A new or sudden change means contacting the person's clinician." This line is the shared constant `fourChecksClinicianStep`, approved on 2026-11-25 and shown everywhere the four checks appear. The same idea is in the "Understand change" section. Kiro's options:
   - (a) "A new or sudden change? Contact the person's clinician."
   - (b) "If a change is new or sudden, contact the person's clinician."

   Nishita picks one, for every place it appears.
3. **2.4, "Support level is not for grading".** Nishita's wording for chunk 2.4. "Support level is not a grade" also appears in the "Today" tour card and the Coordinate care text. **Nishita decides** whether her new wording replaces it everywhere, or only in 2.4.
4. **Status explanations at handoff.** Kiro's proposals, one line under each status:
   - Postponed: "Moved to later."
   - Not attempted: "Not tried this shift."
   - Needs follow-up: "Started, but something still needs doing."
   - Declined: "They said no this time."
   - Offered: "Offered, and they did not take it up."
   - Not recorded: "Nothing was saved for this task."

   Nishita approves or changes them.
