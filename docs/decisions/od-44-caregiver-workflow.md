# OD-44: How the caregivers' work fits together (Nishita's workflow model)

**Status:** Decided by Nishita and Yash on 2026-11-28. Nishita explained the model to Yash, and they answered the follow-up questions together. Spec changes: `requirements.md` (R1.6 matrix, R2.4, R4.1, R4.2, R5, R8.13, R15.8, R15.9, R16, new R19 and R20, journeys J1 and J3), `design.md` and `tasks.md`.

## Nishita's explanation (as given to Yash)

The app is meant to reduce the workload of caregivers, not add to it.

1. The app is an assistive tool. The roles are owner (primary caregiver), family member or other caregiver, and professional helper.
2. The owner makes the first account. It includes the person's profile, the list of caregivers and the intake form, in onboarding. Then the owner sends joining links to the other caregivers.
3. When the other caregivers join, their onboarding only covers their role and how to use the app. Once setup is complete, their details go to the owner.
4. The owner creates a schedule once at the beginning, with tasks and caregiver access. Edits can be made at any time, but need the owner's review and approval unless the owner makes them. All of this is needed the first time. Later, the AI part of the app helps create it from live data.
5. On a normal day, the owner sees the whole schedule and every task, and has access to everything. Other caregivers see the schedule, including the time blocks of other people's shifts, in the Schedule tab. The only block they can open is their own, which leads to the tasks for that shift.
6. In the shift, each task has options for how it went, and the caregiver can log incidents and add notes. The incident counter lets them log an incident now and fill in the details later during the shift. At the end of the shift, the handoff page shows the shift details straight away: timestamps, the caregiver's name and the tasks completed. To complete the handoff, the caregiver signs the shift and decides whether the incomplete tasks are added to the next caregiver's schedule. They can leave notes for the next caregiver in a notes box.
7. The next caregiver sees these notes and plans their tasks around them. What each caregiver can see depends on what is relevant to their task and on the level of access the owner gives them.
8. Near the end of the shift, the caregiver can see how much time is left and who is next, so they can prepare the person for the handoff if the owner set that as a task.
9. Trends, tasks and the schedule are mainly for the owner. The owner chooses whether other caregivers can see them.

## Answers to the follow-up questions (2026-11-28)

| Question | Answer |
|---|---|
| What is "signing"? | The caregiver's initials. |
| What does the owner approve when someone joins? | Nothing. The person accepts the invite link and is in the circle at once. What goes to the owner is each caregiver's availability, which they enter themselves. The owner uses it to make the schedule. |
| Are the access settings one set of switches per person? Is "relevant to the task" option A (owner's switches only) or B (also limited by task)? | One set per person. Option A. |
| Is "time left and who is next" (R16, P1 until now) in the Dec 1 demo? | Yes. |
| Which points are in the Dec 1 demo? | All of them. |

## What this replaces

- **OD-27 (2026-11-21), automatic carry-forward.** The caregiver now chooses per unfinished task. OD-27's rules become the pre-selected choices, so most handoffs need no change. The medication rule stays: nothing carries forward as "give later" (S-4).
- **OD-28, the no-owner-sign-up part.** The owner signs up. Members still join only through invite links, and no email is sent. OD-28's concern about real health details on a public demo stays open: whether owner sign-up is switched on in the public demo is decided before task 6.5.
- **The permission matrix (1.6).** Family caregivers no longer create shifts. Plan edits, trends and other shifts' tasks depend on the owner's switches (R20). The plan part matches OD-42 (#79, owner creates tasks, others suggest unless allowed).
- **R5.5 and R5.6 (the six handoff sections and "Nothing to report?").** These are replaced by the shift summary, the per-task choice, one note and initials.
- **R16 priority.** It moves from P1 to P0, and the owner (not the caregiver) adds the prepare task.

## Still for Nishita to confirm

These are proposals in the spec. Nothing below ships until Nishita approves it.

1. **Default access per role (R20.2).** Family caregiver: "Can verify medication" on, the others off, and every handoff part shown. Professional helper: all switches off, so they see only what every next caregiver always sees: the note, the tasks added to their shift, and any incident that showed the urgent safety notice.
2. **Pre-selected carry-forward choices (R5.8).** "Add" for postponed, not attempted and needs follow-up. "Don't add" for declined, offered and not recorded.
3. **Wording.** "Add to the next shift", "Don't add", "offer again", "Your shift", the initials prompt, the time-left line ("left in this shift", S-13), and the limits field's request not to enter health details.

## Build order if Dec 1 runs short (proposed, not decided)

1. The handoff (R5.4 to R5.8).
2. The Schedule tab, with only your own shift clickable (R19).
3. Time left and who is next (R16.7).
4. Availability in joiner onboarding (R15.9).
5. Access settings, including trends (R20, R8.13).
6. Owner sign-up and setup (R15.8). The demo can start from the seeded owner.
