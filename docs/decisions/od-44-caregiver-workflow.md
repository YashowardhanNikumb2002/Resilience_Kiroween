# OD-44: How the caregivers' work fits together (Nishita's workflow model)

**Status:** Decided by Nishita and Yash on 2026-11-28, with a second session on 2026-11-29 (below). Nishita explained the model to Yash, and they answered the follow-up questions together. Spec changes: `requirements.md` (R1.6 matrix, R2.4, R4.1, R4.2, R5, R8.13, R15.8, R15.9, R16, new R19 and R20, journeys J1 and J3), `design.md` and `tasks.md`.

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

## Confirmed by Nishita

These were proposals in the spec. Nishita approved items 1 and 2 on 2026-11-30 (#130, `docs/decisions/blockers-pack-2-answers-2026-11-30.md`). The wording in item 3 is in her wording records of 2026-11-29 and 2026-11-30.

1. **Default access per role (R20.2). Approved 2026-11-30.** Family caregiver: "Can verify medication" on, the others off, and every handoff part shown. Professional helper: all switches off, so they see only what every next caregiver always sees: the note, the tasks added to their shift, and any incident that showed the urgent safety notice.
2. **Pre-selected carry-forward choices (R5.8). Approved 2026-11-30.** She added one short line under each status; the words are in her record. "Add" for postponed, not attempted and needs follow-up. "Don't add" for declined, offered and not recorded.
3. **Wording.** "Add to the next shift", "Don't add", "offer again", "Your shift", the initials prompt, the time-left line ("left in this shift", S-13), and the limits field's request not to enter health details.

## Second session (2026-11-29, Nishita and Yash)

They went through the conflicts with Nishita's answers file (#102) one at a time, and Nishita reworked "What's happening?".

| # | Topic | Decision |
|---|---|---|
| 1 | The demo handoff (Ruth to Noah) | **A.** Keep the story and reshape it into the new handoff. Coverage, the good moment, completed care and the bath-time incident come from the records. The walk is "Add to the next shift", the bath is "Don't add", "Add to profile" stays, and the initials are "RB". The note is approved as drafted: "Restless around 4:30, settled after tea and a song. It's cooler after 7, so a short walk then if he's up for it. Offer the bath again tomorrow before tea, with the TV off. Please check his hearing aid batteries." |
| 2 | The "Handoff" tour card | **B, as drafted:** "At the end of a shift, the handoff shows what you recorded. Choose which unfinished tasks go to the next caregiver, add a note if you like, and sign with your initials." It replaces the line in #97. |
| 3 | Timing | **A.** The rest of the old P0 stays due Nov 30, and the OD-44 work is due Dec 1. Yash takes some screens off Suchith: Log a moment (3.3), the handoff (3.10), time left (3.12), availability (1.12) and access (1.14). Suchith reviews them. Yash also does the database first for 3.11 and 1.13, plus the seed and screenshots. Suchith keeps 2.3, 2.4, 2.5, 5.2 and 1.7 (by Nov 30) and the screens of 3.11 and 1.13 (by Dec 1). Log a moment is due Nov 30, because it replaces old P0 screens. Nishita's part is tasks 7.9 to 7.12. |
| 4 | How Nishita reviews | Settled. She approves by seeing results (OD-37). Kiro prepares one click-to-select page with Keep, Change and Drop (task 7.9). |
| 5 | Old pull requests | Closed or merged after #102. #57 was closed without merging, and its usage-log entry was kept on main through #102. #58, #79 and #98 show as merged because #102 contained their commits. |

**"What's happening?" becomes "Log a moment"** (Nishita's words: it works like the ABC data collection of behavior incidents in the tool she used before, and tips are her add-on for this app):

- **Name:** "Log a moment". It is a text button with no icon, floating above the navigation bar on every screen.
- **No separate behavior bar.** Its buttons move inside Log a moment. The lookup table and the rule of at least 3 positive buttons still apply, and the owner's bar settings become "the buttons shown first".
- **The record and the tips are one feature on one screen, shown at the same time.** Nothing is an extra step.
- **No "What happened?" wording.** The line at the top is: "Save a hard moment or a good one. You can add more later." (option B)
- **The safety notice is always shown** at the top, in the palette's cream and orange-brown. On a red flag it turns to the palette's urgent red, pulses twice slowly (about one second) and stays red. This is an exception to the no-flashing rule (R17.2), and it is skipped when the phone asks for reduced motion. In the red state it also shows the word "Urgent" with a warning icon, so color is not the only sign.
- **"Is anyone in danger?" stays.** A yes marks the record so it always reaches the next caregiver.
- **Not to be named in the app:** the tool that inspired it is a third-party trademark and is never shown in the UI or the demo.

**Still open from this session**

1. **Summaries:** which ones should use Log a moment data? Today the record reaches the handoff summary and progress. The weekly AI summary is a stretch item.
2. **Profile:** data from Log a moment can reach the live profile only as a suggestion the owner confirms (R3.7, P1). Is it wanted for Dec 1?
3. **Good moments:** they show "What helped?" instead of tips. This is how the spec works today, and Nishita did not ask to change it.
4. **Tips per button:** the proposed mapping from moment buttons to library cards is in the design, Log a moment section. Nishita sees it in task 7.10.
5. **Wording:** the "A hard moment?" tour card wording, now for Log a moment.
6. **Suchith** has not seen the work split yet.

## Build order if Dec 1 runs short (proposed, not decided)

1. The handoff (R5.4 to R5.8).
2. The Schedule tab, with only your own shift clickable (R19).
3. Time left and who is next (R16.7).
4. Availability in joiner onboarding (R15.9).
5. Access settings, including trends (R20, R8.13).
6. Owner sign-up and setup (R15.8). The demo can start from the seeded owner.
