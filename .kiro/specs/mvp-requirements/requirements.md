# Requirements Document

## Introduction

**Thistled Hearth: MVP Requirements Specification.** Section numbers 1 to 11 below are kept from the reviewed draft. Requirement N under "Requirements" is the item cited elsewhere as RN (for example, Requirement 4 is R4). "Section 2 Terminology" is now the Glossary. The user stories of Requirements 11 and 12 were added for format only, because the draft had none. The team should confirm their wording.

| | |
|---|---|
| **Status** | DRAFT. Most decisions are made. Open: the evidence for the four checks (OD-21) (section 10). Awaiting final team sign-off and Nishita's content reviews. No design or implementation has started. |
| **Authoritative source** | `Project_Resilience_Expanded_RD_Case_Study_v2.docx` (branch `docs`, SHA-1 `b8b5ace6f510385a94d0d772dfb087f214bfd904`). Section references below use that document's numbering ("RD §n"). |
| **Source document** | The R&D case study is Nishita's own document. She revised it after the open-decision review. Each revision is listed in `docs/kiro-usage-log.md`. This spec derives from it. Where the document is silent, the item is listed as an Open Decision (section 10), not invented. |
| **Owners** | Product: Nishita Amle. Backend/AI: Yash. Frontend: Suchith. |
| **Approval needed from** | Nishita (psychological framing, caregiver language, guidance content, progress indicators). Yash and Suchith (feasibility). |

Requirement style: user stories with acceptance criteria in EARS form ("WHEN … THE SYSTEM SHALL …"). Each criterion is written so it can become a test. Priorities follow RD §15.1: **P0** core demo, **P1** differentiator, **P2** prototype/roadmap.

---

## 1. Product scope and user roles

### 1.1 Mission
A mobile-friendly, psychology-informed web platform built for family caregivers. It is designed to help them feel prepared and less alone while protecting the dignity, autonomy, preferences and continuity of care of a person living with Alzheimer's disease, with room for comfort and good moments. We have not tested whether it improves quality of life (RD Executive Summary, §2; decision OD-38).

**Design rule (Nishita, OD-44):** the app is meant to take work off caregivers, not add to it. A screen shows what the records already say, and asks a caregiver only for what nobody else can know.

### 1.2 What this product is not (binding boundaries; RD §16)
- Not a diagnostic tool, clinical protocol, monitoring service or emergency-response system.
- Not a source of medical advice. It never decides, changes on its own or infers medication, dose, diagnosis or care orders. It shows a clinician-entered item only after a caregiver confirms it (R13).
- Not validated for clinical outcomes. Outcomes are described as observed trends only (RD §3 Evidence Boundary).
- CentralReach is a workflow inspiration only (RD Appendix A). The clinical foundation is person-centered dementia care, not ABA alone.

### 1.3 In scope for the hackathon MVP
Caregiver onboarding · owner setup with a shift schedule and per-caregiver access (OD-44) · fictional patient profile · daily tasks with status and support level · Log a moment (ABC observations with approved tips beside them, OD-44) · cited contextual guidance · shifts and handoffs that carry unfinished work and new information forward · basic patient-centered progress overview · synthetic data only.

### 1.4 Out of scope for the MVP (see section 6)
Live forum, live wearable or HealthKit data, document text extraction, provider portals, notifications, real patient data, any clinical validation claim.

### 1.5 User roles (RD §17.2)

| Role | MVP status | Description |
|---|---|---|
| **Person receiving care** | Subject of the record. No own login in MVP (see OD-3). | Their preferences, strengths, assent and "what makes a good day" are first-class data. |
| **Family caregiver** | P0 | Unpaid relative. Primary first user (see OD-1). |
| **Care-circle owner** | P0 | A family caregiver who creates the circle (OD-44). Sets up the person's profile, the intake and the schedule, invites members, sets roles and each member's access (R20), and controls consent. |
| **Professional helper** | P0 (limited) | Paid aide or nurse invited into the circle with narrower permissions. |
| **Primary care physician (clinician)** | P0 as a labeled source only. P1 own invited login (OD-1) | In P0 a caregiver enters the clinician's recommendation, labeled with name and date (R13). In P1 the clinician proposes items from their own account and sees only what the owner shares. The demo uses a fictional clinician. |
| **Moderator** | P2 | Reviews forum content. Not built in MVP. |
| **Administrative staff** | P2 | Maintains the knowledge library. In MVP this is a named reviewer (Nishita) editing seed content. |

### 1.6 Permission matrix (decided in OD-1)
R = view, C = create, E = edit, A = approve/confirm, — = none.

| Capability | Owner | Family caregiver | Professional helper |
|---|---|---|---|
| Invite/remove members, set roles, manage consent | A | — | — |
| Patient profile | R, E, A | R, E (changes versioned) | R (limited fields) |
| Intake (R15, OD-46) | R, C, E, A | — | — |
| Clinician instruction fields (medication schedule references, appointments) | R, E, A | R | R |
| Verify medication administration | C | C (if the owner allows, on by default, R20) | C (if the owner allows, R20) |
| Daily plan template | R, E, A | R; E if the owner allows (R20); otherwise suggest a change (R19.6) | R (tasks of own shifts); E if the owner allows (R20); otherwise suggest a change |
| Task entries | R, C, E | R, C, E | R, C, E (own entries) |
| ABC observations | R, C, E | R, C, E | R, C, E (own entries) |
| Shifts and schedule (R19) | R, C, E | R (all shifts as time blocks; open own shifts; other shifts' tasks if the owner allows, R20); suggest a change | Same as family caregiver |
| Handoffs | R, C, mark read, close carried-over items | R, C, mark read, close carried-over items | R, C, mark read, close items from own shifts |
| Guidance flow | Use | Use | Use |
| Progress overview | R | R if the owner allows (R20) | R summary only, if the owner allows (R20) |
| Accept profile/routine suggestions | A | — | — |
| Clinician-recommended items (R13) | R, C, A | R, C (not medication references) | R (confirmed items only) |
| Audit log | R | — | — |
| Set each member's access (R20) | E | — | — |

---

## Glossary

Formerly section 2, Terminology (one term per concept).

| Term | Meaning |
|---|---|
| **Care circle** | The set of invited people authorized to see one person's record. |
| **Task status** | What happened to a task: completed, offered, declined, postponed, not attempted, needs follow-up (RD §6.1). |
| **Support level** | How much help the person needed when they took part: independent, verbal cue or reassurance, visual cue or setup, partial physical assistance, full assistance (RD §6.2). Independent of task status. It is not a grade. It records how much help a task needed, so caregivers can set realistic expectations and, later, plan tasks that fit the person and the caregiver (Nishita, 2026-11-25). |
| **Four checks** | Four short prompts for finding possible causes of a behavior: their body, what they may need, their surroundings, how the moment was going. Guesses to test, not findings. |
| **Log a moment** | The one button, shown as text above the navigation bar on every screen, that saves a hard moment or a good one, with approved tips beside it on the same screen (R14). It replaces the behavior bar and the "What's happening?" flow (OD-44). |
| **Schedule** | The owner's plan of shifts: who works when, and which tasks belong to each shift (R19). Other caregivers see every shift as a time block and open only their own. |
| **Access settings** | The owner's switches for each member (R20): what they may edit and see beyond their own shifts. |
| **Recorded fact** | Something a named person entered, with source and timestamp. |
| **Pattern noticed** | A software-detected theme across recorded facts. Always shows the underlying entries. Never a diagnosis. |
| **Suggestion** | An option offered to the caregiver. It has a source and an uncertainty statement. It is decision support, not an order. |
| **Clinician instruction** | Information the care team entered from an authorized clinician. Owned by humans, separate from suggestions. |
| **Approved source** | A knowledge-library entry reviewed and marked approved, with source, review date, applicability and limitations. |

Every item shown in the UI SHALL carry one of three visible labels: **Recorded**, **Pattern noticed**, or **Suggestion**.

---

## Requirements

Formerly section 3, user stories and acceptance criteria.

### Requirement 1: Caregiver onboarding (P0) · RD §4, 4.1, 4.2

**User Story:** As a caregiver new to dementia care, I want a short plain-language orientation before I record anything, so that I can respond calmly and record facts without blame.

#### Acceptance Criteria
1. WHEN a user with a caregiver role (owner, family caregiver or professional helper) first enters a care circle, THE SYSTEM SHALL require the orientation to be completed before the first task, ABC or handoff entry. THE user SHALL be able to reopen it at any time. A clinician account (R13.9) sees a short orientation to the app instead.
2. THE orientation SHALL have two stages, each holding two of the four parts in this order (RD §4.2; revised on #51, 2026-11-26). Stage 1, "Your role", holds one short paragraph (R1.9), then Understand change and Support a choice. Stage 2, "How to use Resilience", holds Notice context and Coordinate care, then the tour (R1.10).
3. THE orientation SHALL include one short scenario with a sample ABC observation, one respectful response, an example handoff, and guidance on when to seek professional help.
4. THE orientation SHALL teach the four checks (their body, what they may need, their surroundings, how the moment was going) as an aid for looking for possible causes. THE SYSTEM SHALL state beside them that they are guesses to test and not findings, and that a sudden change needs medical attention (RD §4.1).
5. THE orientation SHALL be completable in about five minutes (target: reading time of 5 minutes or less at 200 words per minute, including the scenario).
6. THE SYSTEM SHALL save progress per user and let the user reopen any part from the main navigation at any time.
7. THE orientation text SHALL NOT diagnose, prescribe, or promise outcomes, and SHALL display the standard guidance disclaimer (section 8.1).
8. THE SYSTEM SHALL record completion with a timestamp per user.
9. Stage 1 SHALL open with one paragraph of at most 80 words saying the app is made to share the load, so the caregiver feels steadier and has more room for time with the person they care for. THE wording is Nishita's (approved 2026-11-26, #51).
10. Stage 2 SHALL tour the Today screen, Log a moment (OD-44, replacing the behavior bar), the handoff and the info points as annotated cards (pictures and words only, so nothing in the tour saves a record), and a caregiver SHALL be able to replay it from the menu.
11. EACH stage SHALL show "Step 1 of 2" or "Step 2 of 2".

### Requirement 2: Accounts, roles, consent and audit (P0) · RD §16, 17.2

**User Story:** As the care-circle owner, I want to control who sees the person's information, so that their privacy and the family's trust are protected.

#### Acceptance Criteria
1. THE SYSTEM SHALL require sign-in before any patient data is displayed.
2. THE SYSTEM SHALL deny access to every patient record by default, and grant it only to members of that person's care circle in a role that permits the action (matrix 1.6).
3. WHEN a user requests a record outside their circle or role, THE SYSTEM SHALL return no record content and show a plain-language "you don't have access" message.
4. WHEN the owner invites a member, THE SYSTEM SHALL require a role selection, SHALL create a one-time invite link that expires, and SHALL record who invited whom and when. THE SYSTEM SHALL NOT send email in this build, and the demo circle SHALL be created in seed data. The owner creates the first account and the care circle through owner sign-up (OD-40, approved by Nishita on 2026-11-27, and OD-44; this replaces that part of OD-28). Members join only through invite links, and are in the circle at once with the role in the invite (R15.9). OD-28's concern still holds: on the public demo a stranger could type real health details. Whether owner sign-up is switched on in the public demo is decided before task 6.5. The demo can always start from the seeded owner. **Decided 2026-12-03 by Yash: switched on** for the public demo. This reverses the 2026-12-02 decision to keep it off. Nishita to confirm OD-28's concern (a stranger could type real health details). The sign-up page says to use made-up names and details only. Migration `20261203200000_owner_signup_on.sql` turns on the database switch, and `OWNER_SIGNUP_ENABLED=true` turns on the page. Abuse limits beyond Supabase's built-in rate limits (bot protection, email confirmation) are still open. Record: `docs/decisions/owner-signup-public-demo-2026-12-02.md`.
5. WHEN the owner removes a member, THE SYSTEM SHALL end that member's access immediately, and SHALL keep the member's earlier entries attributed to them.
6. THE SYSTEM SHALL store a consent record per care circle containing: who gave consent, whether it is the person or a legal decision-maker, the person's assent status when feasible, the date, and the permitted uses: care coordination, personalized guidance inside the app, and, as a separate opt-in, AI assistance and de-identified trends.
7. WHERE the separate AI opt-in is not recorded, THE SYSTEM SHALL provide guidance from the knowledge library and approved cards only, and SHALL NOT send any patient record or the caregiver's typed question to any outside service (OD-29).
8. THE SYSTEM SHALL write an audit entry for: sign-in, invite/remove, role change, consent change, profile edit, clinician-instruction edit, verified medication administration, handoff submit and read, guidance request, and acceptance or rejection of any suggestion.
9. THE owner SHALL be able to view the audit log. Entries SHALL show actor, action, record, and time, and SHALL NOT be editable through the application.
10. THE accept-invitation screen SHALL show info points (R17.5) beside "care circle", "Your role", what the person writes, and the invite link, both when the person is signed out (the create or sign-in form) and when they are signed in (the join screen). THE "Your role" info point SHALL explain roles in general, because the screen does not reveal the role an invite grants (`invite_is_open` returns only true or false). THE circle name in the app header SHALL show the "care circle" info point, so a person knows what joining means (#51, 2026-11-26). THE texts SHALL live in `src/content` and are the ones Nishita kept on #51. They explain; they are not a legal agreement.

### Requirement 3: Individualized patient profile (P0) · RD §5, 5.1

**User Story:** As a caregiver, I want a profile that describes the person as an individual, so that anyone caring for them starts from who they are and not from a list of problems.

#### Acceptance Criteria
1. THE profile SHALL hold these groups: Identity and connection (preferred name, relationships, languages, routines, interests, meaningful roles); Daily support (wake/sleep, meals, mobility, communication, hearing/vision needs, enjoyed activities); Known context (past distress situations, possible unmet needs, helpful strategies, dislikes); Strengths and goals (choices they can still make, enjoyed tasks, meaningful measures of a good day); Care instructions (see criterion 5).
2. THE profile SHALL show the preferred name first and SHALL NOT display a risk score.
3. WHEN any profile field is created or changed, THE SYSTEM SHALL store the author, timestamp and source type (person, caregiver, shift record, clinician summary), and SHALL keep the previous value viewable.
4. THE SYSTEM SHALL provide a free-text "what matters to me / how I like to be spoken to" field, written from the person's perspective where they or the family can supply it.
5. THE profile SHALL keep **Care instructions** (medication schedule references, appointments, dietary considerations, care contacts) in a visibly separate section labelled "Entered from clinician or care team", and the SYSTEM SHALL prevent any AI or suggestion feature from writing to it.
6. THE MVP profile SHALL be pre-filled with a fictional person (section 4.4 of this spec) and SHALL display a "Fictional demo data" banner on every screen that shows patient information.
7. (P1) WHEN the SYSTEM detects a pattern that could justify a profile or routine note, THE SYSTEM SHALL create a **proposal** shown as "Pattern noticed", linked to the underlying entries. The proposal SHALL change nothing until an authorized member accepts it, and the accepted change SHALL record the proposal and the confirming person.
8. THE SYSTEM SHALL NEVER change a diagnosis, medication schedule, or safety threshold automatically.

### Requirement 4: Daily care plan and tasks (P0) · RD §6, 6.1, 6.2

**User Story:** As a caregiver, I want an editable day plan where I record both what happened and how much support was needed, so that I preserve the person's choice and the next caregiver sees the real picture.

#### Acceptance Criteria
1. THE SYSTEM SHALL provide an editable routine template whose tasks are grouped into Morning, Afternoon, Evening, or a named shift. THE owner edits it. Another member edits it only when the owner has switched on "Can edit the plan" for them (R20). Otherwise they suggest a change for the owner (R19.6) (OD-44).
2. WHEN a user opens today's plan, THE SYSTEM SHALL show each task with due time (if any), assigned caregiver (if any) and current status. THE owner sees every task. Another caregiver sees the tasks of their own shifts, and other shifts' tasks only when the owner allows it (R20) (OD-44).
3. THE SYSTEM SHALL record **task status** from exactly: completed, offered, declined, postponed, not attempted, needs follow-up.
4. THE SYSTEM SHALL record **support level** from exactly: independent, verbal cue or reassurance, visual cue or setup, partial physical assistance, full assistance (see OD-6 on the four-level variant).
5. Status and support level SHALL be stored in separate fields. A change to one SHALL NOT change the other.
6. WHEN the status is declined, not attempted, postponed or offered, THE SYSTEM SHALL NOT offer a support level, because the person did not take part. A support level MAY be recorded only when the status is completed or needs follow-up (OD-30).
7. WHEN the status is completed or needs follow-up, THE SYSTEM SHALL ask for a support level, and SHALL allow "not recorded" so the caregiver is not blocked. Pattern cards and support-level history SHALL use only completed tasks, so a partly done task never skews a trend.
8. THE SYSTEM SHALL let the caregiver add optional duration, comfort or preference note, a factual reason for non-completion, context, a link to an ABC observation, and a follow-up flag. Caregiver and timestamp SHALL be captured automatically.
9. THE SYSTEM SHALL NOT compute or display a disease stage or an overall independence score.
10. THE SYSTEM SHALL use neutral wording. Labels such as "noncompliant", "refused" (as a character judgement) or "failed" SHALL NOT appear in system-provided labels.
11. WHEN a user edits or deletes a task entry, THE SYSTEM SHALL keep the earlier version in history with editor and time.
12. WHEN a medication-related task is recorded, THE SYSTEM SHALL provide three distinct entry types: **scheduled reminder**, **observation about willingness**, and **administration verified by an authorized caregiver**. Only the third SHALL count as administered. Dismissing a reminder SHALL NOT mark a dose as taken.
13. IF a caregiver indicates a possible missed, uncertain or double dose, THEN THE SYSTEM SHALL show "Follow your care plan or contact the prescriber or pharmacist" with the care contacts from the profile, and SHALL NOT advise what to do about the dose.
14. WHEN a task is changed in the routine template, THE SYSTEM SHALL require an explicit save by an authorized user, and SHALL log the change.
15. WHEN a task is saved as declined, postponed, not attempted or needs follow-up, THE SYSTEM SHALL ask the optional question "What got in the way?" with short choices (for example tired, in pain, not interested, confused by the steps, too noisy, other) and a note. THE answer SHALL be stored with the task entry. (P1) A repeated answer MAY create a proposal under R3.7, which waits for confirmation.
16. THE day screen SHALL show the line "A day with fewer tasks done can still be a good day." (wording approved by Nishita).
17. (P1) THE routine template MAY hold "moments", plan items such as listening to old songs together, that carry no status, no support level and no carry-forward.
18. (Proposed 2026-11-29. Approved for the build by Yash on 2026-12-03, with option A (every member sees the details, professional helpers included). Nishita approves the wording: Keep or Change on #3; see also #115.) A task MAY have optional extra details, up to 2000 characters, set in the routine editor or the intake's first routine, or copied from a confirmed clinician-recommended item (R13.4). THE extra details SHALL show with the task to every member of the care circle, professional helpers included, like the task name, because they are instructions for doing the task (chosen by Suchith on 2026-12-01, confirmed by Yash on 2026-12-03; Nishita to confirm). THE SYSTEM SHALL refuse medication information, a diagnosis or a stage in them for every writer (S-4).
19. (Proposed 2026-12-03 by Suchith, task 2.13; number 18 is the extra details proposed in #3; for Nishita and the team to approve. It would change R4.1 and R20.1 as decided in OD-42.) A member the owner switched "Can edit the plan" on for SHALL NOT edit the routine directly. They MAY ask to add one task at a time. THE request SHALL change nothing until the owner decides it. THE owner SHALL see waiting requests in More, MAY change the task before adding it, and SHALL either add it to the routine or not add it, with one explicit press. Each request and each decision SHALL be audited, without the task name. Only adding a task can be requested.

### Requirement 5: Shifts, handoffs and carrying work forward (P0) · RD §7, 7.1, 7.2

**User Story:** As a caregiver ending a shift, I want a structured handoff that carries unfinished work and new information to whoever works next, so that missed tasks get finished and nothing important depends on memory or a text message.

#### Acceptance Criteria
1. THE owner SHALL create and edit shifts with date, start, end, one or more assigned members and the tasks of that shift, using each caregiver's availability (R15.9). Other members SHALL see upcoming coverage in the Schedule (R19) (OD-44).
2. WHEN a caregiver starts a shift, THE SYSTEM SHALL show first: the latest handoff, important changes, tasks carried over from the prior shift (R5.8), pending follow-ups, and relevant profile notes.
3. WHILE a shift is in progress, THE SYSTEM SHALL let the caregiver check off tasks, add brief observation notes, and start an ABC/incident entry.
4. WHEN a caregiver opens the handoff, THE SYSTEM SHALL show the shift summary straight away, built from the shift's records, with nothing to retype: the caregiver's name, when the shift started and ended, each task with its status, support level, who recorded it and when, good moments (R5.15), and incidents logged, including those still "to finish" (R14.10). THE summary is Recorded data and is not edited in the handoff. A wrong entry is corrected in the entry itself (R4.11) (OD-44).
5. THE handoff SHALL contain: the shift summary (criterion 4) with who works next; a choice for each unfinished task (criterion 8); one optional note to the next caregiver; and the caregiver's initials as their signature (OD-44).
6. THE caregiver SHALL sign the handoff by typing their initials. THE SYSTEM SHALL block submission until the initials are entered and every unfinished task has a choice, and SHALL record the initials, the signed-in account and the time. THE initials are a confirmation step and SHALL NOT have to match the profile name. THE SYSTEM SHALL NOT ask for any other confirmation (OD-44).
7. THE submitted handoff SHALL display, for each task, its status and support level.
8. FOR each unfinished task of the shift (postponed, not attempted, needs follow-up, declined, offered, or not recorded), THE caregiver SHALL choose "Add to the next shift" or "Don't add" (OD-44, replacing the automatic rule in OD-27). THE choice SHALL be pre-selected so most handoffs need no change: "Add" for postponed, not attempted and needs follow-up, and "Don't add" for declined, offered and not recorded. A declined task that is added shows as "offer again" with the recorded reason, so it is never treated as a failure. WHEN a handoff is submitted, each added task SHALL appear in the next shift's task list and under "Carried over" on its start screen, until someone completes or closes it, with who and when. Adding a task this way is not a plan edit and needs no owner approval. A medication-related item SHALL NOT carry forward as "give later". If added, it shows as a check only with "Follow your care plan or contact the prescriber or pharmacist" (R4.13, S-4). Notification delivery is out of scope (section 6), so carried-over items SHALL be visible at next sign-in and on the shift-start screen.
9. THE SYSTEM SHALL offer an "I've read this" tap to any caregiver who starts the next shift. It SHALL record who and when, SHALL NOT block any other action, and SHALL NOT require a specific person or viewing a list first. (OD-27)
10. WHILE carried-over items stay open, THE SYSTEM SHALL show them on the shift screen and on the owner's overview. WHEN a caregiver completes or closes an item, THE SYSTEM SHALL record who and when. Any caregiver who completes an item MAY close it. The owner MAY close any item with a short reason. A professional helper MAY close only items from shifts they were assigned to.
11. A submitted handoff SHALL NOT be silently editable. A correction SHALL create a visible addendum with author and time.
12. THE next caregiver SHALL always see the note written for them, the tasks added to their shift, and any incident from the shift that showed the urgent safety notice (time, tags, what happened). THE other parts of a handoff (the task summary, good moments and incident details) SHALL be shown to a member only as far as the owner allows (R20) (OD-44).
13. THE SYSTEM SHALL keep drafts and not lose them if the user navigates away or the connection drops (see E-4).
14. WHEN a caregiver ticks "add to profile" on a handoff note, THE SYSTEM SHALL save it as a profile note and show it to the next caregiver at shift start. IF the caregiver is an owner or family caregiver, THEN THE SYSTEM SHALL save it directly as a versioned, audited profile note with source "handoff". IF the caregiver is a professional helper, THEN THE SYSTEM SHALL create a proposal that an owner or family caregiver confirms with one tap. THE SYSTEM SHALL NOT change clinician instructions, medication schedule references or safety thresholds this way (R3.8, S-6). (P1) Profile suggestions from repeated patterns follow R3.7. (OD-27)
15. THE shift-start screen and the submitted handoff SHALL list "Good moments today" (good moments from the prior shift, R14.11) before the carried-over items. IF there are none, THE SYSTEM SHALL omit the heading and SHALL NOT show an empty list.
16. WHEN a caregiver starts a shift, THE SYSTEM SHALL show one "Thought for today" below what R5.2 requires to show first, and never above an escalation notice. THE caregiver SHALL be able to dismiss it for that shift; the dismissal is stored on the device, so another device shows it again. THE thought is fixed approved text, not a Recorded, Pattern noticed or Suggestion item, and carries none of those labels. (P0, decided by Yash on Nishita's request, #51.)
17. THE thought SHALL come from a fixed bank approved by Nishita, and SHALL NOT use patient data, counts or streaks. ONLY approved lines SHALL ship.
18. A thought SHALL NOT repeat for a caregiver on the same device until every line in the bank has been shown there.

### Requirement 6: ABC observation tracking (P0) · RD §8.1, 8.3

**User Story:** As a caregiver, I want to log what happened in a few short, non-judgmental fields, so that I record facts rather than labels and the care team can see patterns later.

#### Acceptance Criteria
1. THE SYSTEM SHALL provide an ABC form with fields: Before (antecedent), What happened (behavior), After (consequence), Things I checked (the four checks in criterion 9), Outcome (more comfortable / still distressed / declined help / needs follow-up).
2. THE form SHALL require only "What happened". Other fields SHALL be optional, so a caregiver in a hurry can save in under one minute (target).
3. THE form SHALL show plain-language prompts and examples, such as "Said 'not now', pushed the towel away", beside each field.
4. THE SYSTEM SHALL provide behavior tags (agitation, repeated questions, wandering/exit-seeking, distress during hygiene, sleep or late-day changes, communication frustration, medication declined, changes around meals or preferred activities) and SHALL also provide positive and neutral tags (successful reassurance, enjoyable activity).
5. THE SYSTEM SHALL present tags as descriptors with the text "Tags organize notes. They are not diagnoses."
6. WHEN the entered text contains judgmental labels from a maintained list (for example "noncompliant", "stubborn", "manipulative"), THE SYSTEM SHALL show a gentle prompt to describe what was seen or heard. The user SHALL be able to save anyway.
7. THE SYSTEM SHALL NOT assign a behavioral "function" or a medical cause to an observation automatically.
8. THE SYSTEM SHALL let the caregiver link an ABC record to a task, a shift and a handoff, and SHALL show the link in both directions.
9. THE SYSTEM SHALL offer the four checks (their body, what they may need, their surroundings, how the moment was going), each as a short list of tappable items plus an "other" note, all optional. THE screen heading SHALL be "Things to check" and saved checks SHALL be labelled "Things I checked" (both approved by Nishita on 2026-11-25). A short helper line under the heading SHALL read "Ideas that could help. Tick any that fit, or add your own." (Nishita's wording, lightly edited, 2026-11-25). The word "ideas" carries the caution that these are not answers. R6.7 still applies: the system never names a cause, and the fixed clinician reminder from OD-21 always shows with the checks.
10. WHEN a caregiver tags or describes a sudden change, a fall, new confusion, possible medication issue, or unsafe exit, THE SYSTEM SHALL show the escalation notice (S-3) before or beside the save confirmation.
11. THE SYSTEM SHALL record author, time and shift automatically. Edits SHALL keep history.
12. THE ABC record SHALL be made in Log a moment (R14). THE screen keeps the plain prompts of criterion 3 and SHALL NOT show the words "What happened". The "What happened" field of criteria 1 and 2 is filled by the moment button tapped or the words typed, and a tap alone is enough to save (R14.3). Any on-screen label for that box needs Nishita's approval (OD-44).

### Requirement 7: Source-grounded contextual guidance (P0 core and AI card matching / P1 AI) · RD §8.2, 9, 9.1, 9.2, 14

**User Story:** As a caregiver in a difficult moment, I want short, respectful options with sources and honest uncertainty, so that I can choose my response and am not told what to do.

#### Acceptance Criteria
1. THE SYSTEM SHALL show guidance as tips inside Log a moment (R14), on the same screen as the record and at the same time. Tips SHALL be matched from the moment button the caregiver taps and any words they type. There is no separate "What's happening?" flow or scenario-card picker (OD-44).
2. THE response SHALL contain: a short plain-language explanation; at most three low-risk options; for each option, its source, the source's review date, and how it relates to the person's recorded preferences; an uncertainty statement; and when to seek professional help.
3. THE SYSTEM SHALL draw guidance only from entries with status **approved** in the knowledge library. Each entry SHALL store: title, publisher, URL or citation, publication or review date, applicability, limitations, reviewer, approval date, version.
4. IF no approved entry matches, THEN THE SYSTEM SHALL say so and show general safety and escalation information. It SHALL NOT produce an ungrounded answer.
5. THE SYSTEM SHALL exclude forum posts and any user-generated content from the retrieval set.
6. THE SYSTEM SHALL NOT diagnose a cause, prescribe a behavioral treatment plan, change or comment on medication doses, interpret a side effect from data, or promise that a response will work.
7. THE SYSTEM SHALL NOT suggest deception or coercion (for example inventing a false reason). Suggestions SHALL favor truthful validation, real choice and explanation (RD §14 Ethical Refinement).
8. THE SYSTEM SHALL let guidance cards use only profile fields that are confirmed and marked usable for guidance, and SHALL show which ones in a "Context used" list the caregiver can open. Draft intake fields SHALL NOT be used. WHERE no field is marked usable, THE SYSTEM SHALL say "General guidance only". AI use needs the separate opt-in in R2.6 (OD-29).
9. WHEN the caregiver's text or recent records indicate red flags (sudden change from baseline, repeatedly unresolved tasks, escalating support needs, concerning symptoms, safety risk), THE SYSTEM SHALL show the escalation notice first, above any suggestion.
10. THE SYSTEM SHALL display the disclaimer in section 8.1 on every guidance response.
11. WHEN the caregiver tries a tip, THE tip and the outcome the caregiver chooses SHALL be saved on the same Log a moment record (R14.8). THE SYSTEM SHALL NOT state or imply that the tip caused the outcome.
12. THE SYSTEM SHALL log each guidance request: time, user, question, sources used, patient records used, output shown, and uncertainty statement (provenance, RD §16).
13. IF the AI service is unavailable or times out, THEN THE SYSTEM SHALL fall back to pre-written scenario cards from the approved library, and say that live guidance is unavailable.
14. THE MVP library SHALL contain a small controlled set (proposed: 8 to 15 entries) covering at minimum the two MVP scenarios (OD-2). Nishita SHALL approve each entry before it is marked approved.
15. Guidance SHALL NEVER alter the plan, profile or clinician instructions. Any resulting change SHALL follow R3.7.
16. (P0, behind a feature flag, off by default) WHERE the circle's AI opt-in (R2.6) is on and the flag is on, WHEN no approved card matches the words the caregiver typed in Log a moment (R14, OD-44) by keyword or by the moment button they tapped, THE SYSTEM SHALL ask the AI service to pick the closest approved scenario card. THE request SHALL hold only the typed text and a list of approved card ids with their titles. THE service SHALL return one card id from that list or "none". THE SYSTEM SHALL reject any other output and SHALL NOT show any text the model wrote. THE caregiver SHALL see that card's approved wording, labeled **Suggestion** and "closest saved guidance" (wording is a draft until Nishita approves it), with the disclaimer (R7.10). (OD-43)
17. THE red-flag rules (R7.9) SHALL run on the typed text before and without the AI service, and the escalation notice SHALL show first whatever the AI service returns. THE SYSTEM SHALL NOT send profile fields, names, records or any other circle data in the AI request. WHEN the opt-in is off, THE SYSTEM SHALL send nothing (R2.7). IF the AI service errors, times out or returns "none" or an unknown id, THEN THE SYSTEM SHALL show the existing no-match response (R7.4, R7.13). (OD-43)
18. THE SYSTEM SHALL log each AI card-match request in the guidance provenance row (R7.12) with the model id and the chosen card id, and SHALL NOT write the typed text to server logs or error reports. (OD-43)

### Requirement 8: Patient-centered progress overview (P0 basic and AI week summary / P1 patterns) · RD §6.2, 13

**User Story:** As a caregiver or owner, I want to see how care is going in terms that matter to the person, so that "progress" means comfort, participation and continuity, not only completed checkboxes.

#### Acceptance Criteria
1. THE overview SHALL show, for a selectable period (default 7 days): support-level history per task; status counts; positive and comfort observations (calm moments, enjoyable activities, successful reassurance); handoff continuity (submitted, read, carried-over items closed; a closed follow-up counts as a closed carried-over item).
2. EVERY figure SHALL link to the underlying entries, showing who recorded each.
3. THE overview SHALL label each element **Recorded** or **Pattern noticed**.
4. THE overview SHALL NOT show incident count or checklist completion as the sole headline measure.
5. THE overview SHALL NOT show a disease-progression score, stage, or "decline" ranking. A higher support level SHALL be presented as context with neutral wording.
6. THE overview SHALL state "Trends are based on what caregivers recorded. They do not diagnose or explain why something changed." (approved by Nishita on 2026-11-25)
7. WHERE entries come from different caregivers, THE overview SHALL make the recorder visible, so a single observer's view is not presented as consensus.
8. (P1) WHEN the same task needs a higher support level on at least 3 of the last 5 recorded days (default; configurable), THE SYSTEM SHALL show a "Pattern noticed" card listing those entries, a suggestion to discuss with the care team if appropriate, and a dismiss action.
9. THE SYSTEM SHALL handle a period with little data by showing "Not enough entries to show a trend" and SHALL NOT interpolate.
10. THE caregiver check-in is specified in R18 (P0 if time allows after J1 works (Yash, 2026-11-25), otherwise P1). It is shown only to that caregiver.
11. (P1) THE overview SHALL describe each area (comfort, relationships, meals, how tasks were done, participation, continuity) against the previous period of the same length, using linked recorded entries, with the neutral labels "More independence this week", "About the same as last week" and "More support used this week". A change of less than 10 percentage points SHALL read "About the same". "Comfort" SHALL use comfort taps and outcomes. "How tasks were done" SHALL use the support level of each task, shown per task, and SHALL NOT be added into one overall number (R4.9). THE overview SHALL NOT call a change an improvement or decline of the disease, and criteria 5 and 6 still apply.
12. WHEN an area shows more support used, THE SYSTEM SHALL state it neutrally and factually, MAY add one gentle Suggestion with its approved source or the caregiver's own recorded pattern (for example "mornings have gone more independently"), and SHALL offer "Consider mentioning this to the care team if it continues". WHEN no approved source matches, THE SYSTEM SHALL show only the neutral observation and the care-team prompt. Positive wording SHALL NOT hide or soften a real change. WHERE a red-flag rule (R7.9) applies, THE SYSTEM SHALL show the escalation notice above everything (OD-32).

13. THE overview is for the owner. Another member SHALL see it only when the owner has switched on "Can see trends" for them (R20). A professional helper then sees the summary only (OD-44).
14. (OD-46, proposed 2026-12-01, Nishita approves) WHEN the circle's AI opt-in is on (R2.6) and AI is switched on, THE overview SHALL open with a short summary of the period, written by AI from the recorded entries, in plain words: how the period went for the person, the help that was needed, good moments, hard moments, and whether a hard moment was recorded as calmer after a tip. It SHALL be labeled **Pattern noticed**, carry the label "This is suggestive and AI generated, not medical advice", and link to the entries it used (criterion 2).
15. (OD-46) THE overview SHALL then show "What went well" in plain words: tasks completed; tasks offered and declined, presented as the person's own choices; hard moments recorded as calmer after a tip, worded as seen together (for example "recorded as calmer afterwards"), never as the tip having worked or caused it (R7.11); good moments; and parts of the day that went smoothly.
16. (OD-46) THE overview SHALL then show "What might need a change": a task not done on at least 3 days in the period, or a carried-over item still open at the end of the period, with the "What got in the way" choices recorded for it. It MAY add one **Suggestion** from an approved source or the caregivers' own recorded pattern for changing how or when the task is done. A Suggestion SHALL open the routine for the owner to edit, and nothing SHALL change until the owner saves (S-6). A clinician-recommended task (R13) or a medication task SHALL get no Suggestion, only "Consider mentioning this to the care team if it continues". THE overview SHALL always show every rule-selected item, in AI text or in fixed text, so a real change is never hidden (criterion 12; Suchith, 2026-12-02).
17. (OD-46) THE overview SHALL then show good moments, hard moments and tasks not done by time of day, grouped by the routine's time groups (morning, afternoon, evening). It SHALL state what was recorded together and SHALL NOT name a cause or a condition (for example "sundowning"). Shape or text SHALL show each kind, not color alone.
18. (OD-46) THE AI text SHALL NOT state a diagnosis, stage, cause, condition name, medication advice or outcome promise; SHALL NOT judge the person or a caregiver; SHALL NOT report support levels as a count across tasks or combine them into one number (R4.9); and SHALL pass the wording checks before it is shown. Text that fails a check SHALL NOT be shown.
19. (OD-46, all or nothing, Suchith, 2026-12-02) WHEN the AI opt-in and AI are on, THE overview SHALL show AI text in all four sections ("The week in short", "What went well", "What might need a change" and "Times of day"), and SHALL NOT mix AI text and fixed sentences on one screen. WHEN the AI output fails a check, THE SYSTEM MAY make one more call that asks the model to rewrite only the parts that failed, naming only the rules they broke, with no data beyond the original request. IF the second output still fails a check, the AI call fails or times out, or AI or the opt-in is off, THEN THE overview SHALL show the same four sections built from fixed sentences, without the AI label, so the screen works without AI. Criterion 9 still applies to each section.
20. (OD-46) THE SYSTEM SHALL send the AI provider only structured entries the viewer may already read: task statuses, support level per task, carried-over state, "What got in the way" choices, moment tags, times and outcomes, and the titles and ids of approved library entries. It SHALL NOT send free-text notes, anyone's name, who recorded an entry, or caregiver check-ins (R18). Whether notes may be sent is open in OD-46 (option B).
21. (OD-46) A professional helper SHALL NOT see the AI summary or its sections (criterion 13). WHERE a red-flag rule (R7.9) matched an entry in the period, the escalation notice SHALL show above the summary (criterion 12).
22. (OD-46, option A, Suchith, 2026-12-02, draft for Nishita) WHEN the circle's AI opt-in is on (R2.6) and AI is switched on, THE SYSTEM SHALL let the AI find patterns in the period's entries without a fixed list of pattern types, and SHALL show each pattern as an inference in plain words of what it may mean for the person (for example "Afternoons may be a tiring time for {person}"), labeled **Pattern noticed**, linked to its entries (criterion 2), and shown in the section it belongs to: "The week in short", "What went well", "What might need a change" or "Times of day" (criterion 27).
23. (OD-46, draft for Nishita) FOR every inference, THE AI SHALL return a structured claim of the pattern over the fields it was sent (for example time of day, task, what happened, the "What got in the way" choice, moment type, outcome, a tip tried, and what happened earlier the same day) and the ids of the entries behind it. THE SYSTEM SHALL show the inference only WHEN the claim matches those entries in the data and at least 3 entries support it (the OI-8 minimum). IF the claim does not match the entries or fewer than 3 entries support it, THEN THE SYSTEM SHALL drop the inference and SHALL show nothing in its place.
24. (OD-46, draft for Nishita) AN inference SHALL use hedged words ("may", "seen together"), SHALL NOT state a cause, condition, diagnosis, stage or medication advice (criterion 18), and SHALL describe the person's state only with words caregivers recorded (for example "tired" only when "Tired" was chosen). A plain-language word that means the same as a recorded choice or tag MAY be used only when it is on a fixed list approved by Nishita (draft, Suchith, 2026-12-02: "Tired" may read as "tired" or "worn out"; "Did not want to right now" as "not in the mood" or "did not feel like it"). THE AI text SHALL use no other state word and never a condition word.
25. (OD-46, draft for Nishita) THE SYSTEM SHALL NOT send the AI who recorded an entry, so no inference compares or names caregivers (criterion 20).
26. (OD-46, draft for Nishita) A change of plan SHALL stay a **Suggestion** in "What might need a change" (criterion 16). An inference SHALL NOT tell a caregiver what to do.
27. (OD-46, Suchith, 2026-12-02, draft for Nishita) FOR every inference, THE AI SHALL name the section it belongs to, and THE SYSTEM SHALL show the inference there only WHEN its claim fits that section: "What went well" only for tasks that went ahead, the person's own choices, good moments or calmer moments; "What might need a change" only for tasks that did not happen or were put off; "Times of day" only for claims about time of day. THE SYSTEM SHALL show at most 2 inferences per section, so a positive pattern cannot push out one about a real change (criterion 12). IF an inference does not fit its section, THEN THE SYSTEM SHALL drop it.
28. (OD-46, Suchith, 2026-12-02, draft for Nishita) THE AI text SHALL read like a caring colleague describing the week: warm, plain, short sentences that use the person's preferred name, at about an 8th-grade reading level or lower. THE AI text SHALL NOT quote form labels (for example "Tired was chosen"), list data or use task status words, and SHALL NOT judge the person or a caregiver. WHERE the person's profile states pronouns, THE AI text MAY use those pronouns; otherwise THE AI text SHALL use the preferred name.

### Requirement 9: Doctor-visit documentation (P1, manual only) · RD §5.2, 10

**User Story:** As a caregiver, I want to record what the doctor said and the follow-ups, so that instructions are not lost between visits and shifts.

#### Acceptance Criteria
1. THE SYSTEM SHALL let an authorized member record visit date, provider, a manually typed summary, and a list of follow-up items, with an optional demo attachment (fictional).
2. THE SYSTEM SHALL mark each visit record "Entered by caregiver, awaiting confirmation" until an authorized member confirms it.
3. WHEN a visit record is confirmed, THE SYSTEM SHALL list its follow-ups in the profile Care instructions section with source "Visit on <date>".
4. THE SYSTEM SHALL NOT edit medication entries from an uploaded or typed visit summary. A mention of a medication change SHALL create a prompt: "Please update the medication reference with the care team's verified instruction."
5. THE MVP SHALL NOT include automatic text extraction (future, RD §10).
6. THE SYSTEM SHALL show the full visit record (summary and follow-ups) only to the owner and family caregivers. A professional helper SHALL see only the open follow-up items (what and when). THE SYSTEM SHALL exclude visit records from the forum and from external services (OD-31).
7. Visit follow-ups that are open SHALL appear in the shift-start screen and in handoffs.

### Requirement 10: Community forum preview (P2) · RD §12, 12.1, 12.2

**User Story:** As a caregiver, I want to see where peer experience will live, so that I understand the future product without being exposed to unmoderated content.

#### Acceptance Criteria
1. THE MVP SHALL show a read-only sample forum with a small set of seeded, moderator-reviewed posts, labelled "Sample community preview".
2. THE preview SHALL show categories (daily routines, communication, caregiver well-being, handoff tips, accessibility, "what helped us"), a "personal experience, not professional advice" label, and the reminder to remove identifying details.
3. THE MVP SHALL NOT allow posting, replying or reactions.
4. THE forum SHALL be visually and technically separate from the private care record. THE SYSTEM SHALL NOT auto-post from any profile.
5. Forum content SHALL be excluded from guidance retrieval and from any model training.

### Requirement 11: Wearable preview (Roadmap, not in this build) · RD §11, 11.1, 11.2
**Status:** Moved to the roadmap on 2026-11-20 (OD-12). The criteria below are kept for the future.

**User Story:** As a caregiver, I want to see labelled sample wearable data, so that I understand what a future device connection could show without any live data.

#### Acceptance Criteria
1. THE MVP SHALL show fictional sample sleep/activity charts labelled "Sample data, not from a real device".
2. THE wording SHALL be "observed together" and SHALL NOT use "caused by", "because" or medical interpretation.
3. THE MVP SHALL NOT connect to HealthKit or any live device (RD §11.2).
4. THE preview SHALL include a note on future opt-in, revocable, minimum-collection consent.

### Requirement 12: Demo data and environment (P0) · RD §16

**User Story:** As a team member, I want only fictional data in a resettable demo, so that no real patient data is exposed.

#### Acceptance Criteria
1. THE SYSTEM SHALL contain only fictional people, caregivers, providers and documents in all environments used for the hackathon.
2. THE repository SHALL NOT contain real patient data, credentials or API keys. THE team SHALL use environment variables or a secrets manager.
3. THE team SHALL provide a repeatable way to reset the demo to its starting state (seed data for the "Stroll & Purpose" scenario).
4. THE demo SHALL display a persistent "Fictional demo data. Not medical advice." indicator.

---

### Requirement 13: Clinician-recommended plan items (P0 caregiver entry / P1 clinician login) · RD §5.3, 6
**User Story:** As a family caregiver, I want to add plan items my loved one's doctor recommended, labeled with who recommended them, so that the plan reflects medical advice I can trust and the next caregiver sees where each item came from.
#### Acceptance Criteria
1. THE SYSTEM SHALL let an owner or family caregiver create a clinician-recommended item of one kind: activity, exercise, routine change, respite session, or medication schedule reference. In P0 the four non-medication kinds are entered by caregivers. Caregiver entry of a medication schedule reference is P1. In P0 the demo shows one seeded, read-only reference in Care instructions (OD-35).
2. EACH item SHALL store the recommending clinician's name (fictional in the demo), the recommendation date, the person who entered it, and a status of proposed, confirmed or declined.
3. A proposed item SHALL NOT appear in the active daily plan. WHEN an authorized person confirms it, THE SYSTEM SHALL write an audit entry. Only the owner SHALL confirm or decline an item, for every kind (decided by Yash on 2026-11-30, review on #114). A family caregiver MAY add an item, which waits for the owner. WHEN the owner adds an item, "Add to the plan" SHALL add it and confirm it in one press.
4. WHEN an activity, exercise, routine change or respite item is confirmed, THE SYSTEM SHALL create a plan task labeled "Recommended by <clinician>, <date>".
5. WHEN a medication schedule reference is confirmed (entry is P1; P0 shows a seeded reference), THE SYSTEM SHALL show it only in the Care instructions section as "Entered from clinician or care team", and SHALL NOT create dose logic, timing advice or missed-dose advice (R4.13, S-4).
6. THE SYSTEM SHALL mark clinician-recommended items with a text label that differs from caregiver-made and AI-suggested items. Color alone SHALL NOT carry the difference.
7. THE SYSTEM SHALL NOT let any AI or suggestion feature create, edit or confirm a clinician-recommended item.
8. A declined item SHALL stay viewable in history with who declined it and when.
9. (P1) WHEN a clinician with an invited account proposes an item, THE SYSTEM SHALL create it as proposed with that clinician as author. THE clinician SHALL see only the items and visit notes they authored, plus anything the owner chooses to share. A clinician SHALL NOT confirm their own proposal, edit the profile, or change a medication reference. Everything they add waits for the owner to confirm (R13.3). The demo SHALL use a fictional clinician account. Real clinic use needs legal review first (OD-31).

### Requirement 14: Log a moment and in-the-moment support (P0; reworked by OD-44, 2026-11-29) · RD §4.1, 8.4
**User Story:** As a caregiver in a hard moment, I want one tap to log what is happening and see calm, sourced options, so that I can respond well now and finish the record later.
#### Acceptance Criteria
1. THE SYSTEM SHALL show a "Log a moment" button, as text with no icon and at least 44 by 44 px, floating above the navigation bar on every screen after sign-in. There SHALL be no separate row of behavior buttons. THE Log a moment screen SHALL hold up to eight moment buttons with text labels and tap targets of at least 44 by 44 px, including at least three positive buttons. The default set has five concern buttons and three positive ones (OD-44).
2. THE owner SHALL be able to choose which moment buttons Log a moment shows first for a person. THE SYSTEM SHALL log the change. Every tag stays available to pick (criterion 16).
3. WHEN a caregiver taps a moment button or saves a few typed words, THE SYSTEM SHALL save an ABC observation at once with time, caregiver, shift, the tag and the current task (if any), and SHALL show approved tips beside it on the same screen.
4. CLOSING Log a moment SHALL keep the saved observation. An observation without details SHALL be marked "to finish".
5. LOG a moment SHALL show everything on one screen, in this order from the top: the safety notice (criterion 6), the short line in criterion 19, "Is anyone in danger?" for a hard moment, the moment buttons and a box for a few words, the tips beside them (criterion 7) with the guidance disclaimer (R7.10), and the optional details: before, after, the four checks (R6.9), "I tried this" and "Did it help?".
6. THE safety notice (S-3, both lines) SHALL always show at the top of Log a moment, above any tip, in the palette's pale teal. IF the caregiver answers yes to "Is anyone in danger?", or any red flag in R7.9 applies, THEN THE notice SHALL turn to the palette's urgent clay orange, SHALL show the word "Urgent" with a warning icon, SHALL pulse twice slowly (about one second in all, never repeated), and SHALL stay orange. WHERE the device asks for reduced motion, THE notice SHALL turn orange without pulsing. A yes to "Is anyone in danger?" SHALL mark the observation as one that showed the urgent notice (R5.12, R7.9). "Showed the urgent notice" means the orange state only; the teal state does not count (OD-44, palette change 2026-12-04).
7. THE tips SHALL come only from approved library entries (R7.3) with their source, review date and an uncertainty statement. IF no approved entry matches, THEN THE SYSTEM SHALL say so and show general safety information (R7.4). Tips SHALL NOT suggest restraint, arguing, deception or coercion (R7.7).
8. WHEN the caregiver taps "I tried this", THE SYSTEM SHALL link the tip to the observation. THE SYSTEM SHALL NOT state or imply that the tip caused the outcome (R7.11).
9. WHEN the caregiver opens a saved observation to finish it, THE SYSTEM SHALL pre-fill time, task, tag, ticked checks, tip tried and outcome. THE caregiver SHALL be able to edit all of it.
10. THE shift-end panel and the handoff SHALL list observations marked "to finish". THE SYSTEM SHALL NOT block handoff submission because of them.
11. WHEN a caregiver taps a positive button, THE SYSTEM SHALL save the moment as a "Good moment" and offer an optional text note ("What helped?"), without "Is anyone in danger?" or tips. THE safety notice stays at the top (R14.6). THE SYSTEM SHALL list good moments in a simple Good moments list. Photos are out of scope in P0.
12. THE SYSTEM SHALL NOT assign a cause or behavioral function to a behavior (R6.7).
13. (P1) THE SYSTEM SHALL offer an optional start and stop timer to record how long an episode lasted.
14. THE SYSTEM SHALL include the choice of the moment buttons shown first as a step of the intake (R15.1), pre-selected with the default eight, and the owner MAY change it later in settings. (OD-35, OD-44)
15. WHEN the owner answers the "stressful situations" checklist in the intake, THE SYSTEM SHALL pre-select the matching moment buttons using a visible lookup table written by Nishita, and SHALL label each pre-selected tag a Suggestion with the reason (for example "Suggested because you told us bath time is hard"). THE SYSTEM SHALL always keep at least three positive tags, SHALL NOT predict behaviors, a course or a stage from the person's profile or condition, and the owner MAY change every selection. Suggestions reflect only what the caregiver reported. (OD-35)
16. WHEN a tag has been logged at least 4 times in 7 days and is not among the buttons shown first, THE SYSTEM SHALL show the owner a "Pattern noticed" card offering to show it first. WHEN a button shown first has not been logged in 30 days, THE SYSTEM SHALL offer to move it back to the full list. THE SYSTEM SHALL NOT change the buttons shown first without the owner's confirmation, SHALL audit each confirmation, SHALL use neutral wording ("hasn't been logged in 30 days", never that the person improved), and SHALL keep all past observations and the full tag list in the ABC form. The numbers 4, 7 and 30 are proposals Nishita may change. (OD-35)
17. THE "Did it help?" step SHALL offer calmer, about the same, more upset and not sure. LOG a moment SHALL show the line "Not every idea works. That does not mean you did something wrong." (wording approved by Nishita).
18. THE default tags SHALL include at least five concern tags and three positive tags, including "shared a laugh" and "felt close" (labels are Nishita's, OI-13).
19. LOG a moment SHALL show the line "Save a hard moment or a good one. You can add more later." at the top, below the safety notice (wording approved by Nishita, 2026-11-29).
20. THE tips and the record SHALL be one feature on one screen, shown at the same time. A positive button shows the "What helped?" note of criterion 11 instead of tips (OD-44).

### Requirement 15: Intake and suggested routine (P0 intake and editable routine / P1 suggestions) · RD §5, 6.1
**User Story:** As an owner, I want to answer a short intake once and get a first routine to edit, so that I start from the person's real preferences and later receive suggestions that fit the person and my own availability.
#### Acceptance Criteria
1. THE SYSTEM SHALL provide an intake form at circle setup covering: identity and connection, daily support, hearing and vision, known stressful situations (a checklist of common situations plus free text, used to suggest which Log a moment buttons show first under R14.15), strengths and goals, and care instructions as entered from the care team. Each caregiver gives their own availability and limits (criterion 9). THE form SHALL autosave and allow finishing later.
2. WHEN the intake is saved, THE SYSTEM SHALL pre-fill the profile (R3) and an editable routine template (R4.1). THE owner SHALL review it before it becomes active. Details the owner enters SHALL be confirmed by the owner's own save, because the owner wrote them (only the owner fills in the intake, criterion 10, OD-46). THE routine SHALL stay switched off until the owner turns it on (review on #113).
3. (P1) THE SYSTEM SHALL offer a suggested day or week plan built from the live profile, recorded tasks with their support levels, behaviors, clinician-recommended items (R13) and approved guidance, fitted to the person's needs and the caregivers' availability.
4. (P1) THE owner SHALL be able to edit a suggested plan and approve it for a day or a week. Another member MAY edit or approve it only when the owner has switched on "Can edit the plan" for them (R20); otherwise they suggest edits. This replaces the away and 24-hour fallback of OD-33 (OD-42, confirmed by Nishita on 2026-11-28). Nothing SHALL enter the active plan before approval. THE approval SHALL be audited and SHALL show who approved and when, and the owner MAY edit the plan afterward.
5. THE suggested plan SHALL be labelled "Suggestion" with its sources and an uncertainty statement. It SHALL NOT include medication doses or timing advice (S-4) and SHALL NOT be presented as a behavior-intervention plan or a clinical order.
6. THE SYSTEM SHALL NOT change the plan on its own (R3.8).
7. (Intake in two steps) THE intake SHALL have two steps. **Essentials** (identity and connection, daily support, hearing and vision, known stressful situations) and **Later** (strengths and goals, care instructions). Until the owner sends Essentials, Today SHALL stay closed for the owner and the intake SHALL be shown instead. The safety page and sign-out SHALL stay reachable from every setup screen. The "What's happening?" button SHALL NOT show on the setup screens (team decision, 2026-12-01). Joining caregivers SHALL never be held at the intake. THE owner SHALL send the four Essentials sections together, and a section SHALL count as filled in when it has an answer or "Nothing to add here" is ticked (review on #113). THE app SHALL be usable once Essentials is submitted. THE SYSTEM SHALL remind the owner to finish Later and SHALL NOT block any task, ABC or handoff entry because Later is open.

8. THE owner's first-time setup SHALL run in this order: owner sign-up and the care circle (R2.4); the person's profile and intake Essentials (criterion 7); the list of caregivers, with an invite link for each (R2.4); then the schedule and each caregiver's access (R19, R20). THE owner SHALL be able to stop and come back at any step, and SHALL be able to make the schedule before everyone has joined. (P1) Later, plan suggestions (criterion 3) help build the schedule from live data (OD-44).
9. WHEN an invited caregiver accepts the invite, THE SYSTEM SHALL add them to the circle at once with the role in the invite. Their onboarding SHALL hold only their role and how to use the app (R1), then their own availability and limits. THEY SHALL be able to skip availability and add it later, and SHALL edit only their own. THE owner SHALL see every caregiver's availability when making the schedule. THE limits field SHALL ask people not to enter health details (OD-44).
10. ONLY the owner SHALL fill in, send and read the intake. THE SYSTEM SHALL refuse a family caregiver and a professional helper at every layer, including the database (OD-46).
11. THE Later step SHALL show only after the owner has sent Essentials. Until then, the intake SHALL show only the Essentials sections, and a Later section SHALL NOT open (Yash, 2026-12-02).

### Requirement 16: Handoff preparation and next-caregiver card (P0, OD-44) · RD §7.1
**User Story:** As a caregiver ending a shift, I want a reminder to prepare the person for who comes next, so that the change is gentler for someone who may be anxious or may not recognize people.
#### Acceptance Criteria
1. THE owner SHALL be able to add the optional task "Prepare for the next caregiver" to a shift in the schedule. A caregiver MAY suggest it (R19.6) (OD-44).
2. WHEN that task exists, THE SYSTEM SHALL highlight it in the last 10 minutes of the shift. THE caregiver or owner SHALL be able to change the lead time for a shift. THE reminder SHALL appear inside the app only (notifications are out of scope, section 1.4).
3. THE reminder SHALL show the next caregiver's preferred name and relationship to the person, and SHALL open a "Who is with me next" card.
4. THE card SHALL show the next caregiver's preferred name, relationship, and a short friendly line the caregiver can edit. Photos in the demo SHALL be fictional placeholders (P-1).
5. THE caregiver SHALL be able to mark the task done or "not needed today". THE handoff SHALL show which.
6. THE SYSTEM SHALL NOT claim that the preparation reduces anxiety. The idea is a hypothesis (RD §7.1).

7. WHILE a shift is in progress, THE shift screen SHALL show how much time is left in the shift and who works next, from the schedule, and SHALL highlight it from the lead time in criterion 2. THE wording SHALL speak of time left in this shift only (S-13) (OD-44).

### Requirement 17: Night view, color and info points (P0 tokens, day palette and info points; night view conditional) · RD §15.2
**User Story:** As a caregiver working a night shift, I want a dimmer view with the same layout and a calm look, so that the screen is easy on my eyes and I can still find everything.
#### Acceptance Criteria
1. THE SYSTEM SHALL provide, at the Dec 1 checkpoint if the screens are stable and otherwise in P1 (OD-35), a night view with the same layout as the day view. IT SHALL follow the phone's dark setting by default. A manual switch on the shift screen SHALL override it, and the choice SHALL be remembered.
2. THE night view SHALL avoid pure white and pure black. Body text SHALL keep a contrast ratio of at least 4.5 to 1, and large text and controls at least 3 to 1 (WCAG 2.2 AA). THE views SHALL NOT use flashing or large animated areas. THE one exception is the two slow pulses of the urgent notice in Log a moment (R14.6), which stay under three flashes per second (WCAG 2.3.1) and are skipped when the device asks for reduced motion (OD-44).
3. THE palette SHALL be the Soft lavender palette (OD-24, option D), with a teal accent in place of the yellowish brown and clay orange in place of red (2026-12-04). Its color values are in the design appendix.
4. COLOR SHALL NOT be the only carrier of meaning. Task status, support level, tag polarity and urgency SHALL also use a text label or icon. Clay orange SHALL be reserved for urgent safety notices and alerts such as form errors. Red SHALL NOT be used.
5. THE SYSTEM SHALL show an info point (an "i" button) beside each main feature. IT SHALL open a short plain-language explanation on tap, or on Enter or Space when the button has keyboard focus, SHALL stay open until dismissed (including with the Escape key), and SHALL NOT open on hover or on focus alone. (Proposed by Yash on #74 to match the built `InfoPoint`; Nishita approves.)
6. (P1, first to cut) THE SYSTEM MAY show the mascot, a still pumpkin designed by Nishita and made with Google Imagen 3 in Gemini from her own specification (#51; its terms are checked under HC-9 before it ships), beside text the app says to the caregiver: the thought for today, trend and progress notes, info points, onboarding text, tips, the four checks, empty states, and the top of the "Support for you" card away from the crisis numbers. IT SHALL NOT appear on any screen while the urgent notice is showing, on the "Is anyone in danger?" step, beside crisis numbers, or on any screen shown to the person. IT SHALL be still, never react to data, be decorative only (hidden from screen readers, never the only carrier of meaning), and a "Show the mascot" switch in the menu SHALL hide it everywhere.

### Requirement 18: Caregiver check-in and "Support for you" (P0 if time allows after J1 works (Yash, 2026-11-25), otherwise P1) · RD §13
**User Story:** As a caregiver, I want a private moment at the end of a shift to notice how I am doing and find support, so that I do not carry it alone.
#### Acceptance Criteria
1. THE SYSTEM SHALL offer, at the end of a shift, an optional check-in with two questions: "How prepared do you feel today?" (Not yet, A little, Mostly, Very) and "How stretched do you feel?" (Not much, Some, A lot, Too much). THE caregiver SHALL be able to skip it.
2. THE answers SHALL be readable only by the caregiver who gave them. No other role, including the owner, SHALL read them. THE SYSTEM SHALL NOT compute a score, label a person "burned out", show the answers in the handoff, progress or exports, or pass them to any guidance or AI feature.
3. THE SYSTEM SHALL NOT claim that the check-in measures or reduces burnout.
4. A "Support for you" card SHALL appear after the check-in and in the menu. It SHALL read "You are doing something hard.", list the Alzheimer's Association 24/7 Helpline (800.272.3900), and say "If you are in crisis, call or text 988." WHEN the caregiver answers "Too much", THE SYSTEM SHALL show the card straight away.
5. THE wording of the check-in and the card SHALL be reviewed by a clinician and approved by Nishita before use. Sources: alz.org (helpline) and 988lifeline.org. Nishita approves both as library entries (OD-9) before use. They are not approved yet.

### Requirement 19: Schedule (P0, OD-44)
**User Story:** As the owner, I want to set up shifts and their tasks once and change them when I need to, so that every caregiver knows when they work and what their shift holds, without asking me.
#### Acceptance Criteria
1. THE SYSTEM SHALL provide a Schedule tab that shows shifts as time blocks by day, each with the caregiver's name and the start and end time.
2. THE owner SHALL see every shift and open any of them, with its tasks.
3. ANOTHER caregiver SHALL see every shift's time block, and SHALL be able to open only their own shifts, which lead to that shift's tasks. Other blocks SHALL NOT open and SHALL show no tasks or notes, unless the owner has switched on "Can see other shifts' tasks" for them (R20).
4. THE caregiver's own shifts SHALL be marked with a text label ("Your shift"), not by color alone (R17.4).
5. WHEN the owner creates or edits a shift, THE SYSTEM SHALL show each caregiver's availability and limits (R15.9) and SHALL pre-select the tasks whose time falls in the shift. THE owner MAY change the selection.
6. ANOTHER member SHALL be able to suggest a change to a shift or a task with a short note to the owner. THE suggestion SHALL change nothing until the owner makes the change. THE owner's own edits SHALL apply at once. Each change SHALL be audited.
7. (P1) THE SYSTEM MAY suggest a schedule from live data (R15.3). A suggestion follows R15.5 and R15.6.

### Requirement 20: Access settings per member (P0, OD-44)
**User Story:** As the owner, I want to decide for each caregiver what they can edit and see, so that everyone has what their work needs and the person's privacy is protected.
#### Acceptance Criteria
1. FOR each member other than the owner, THE owner SHALL be able to switch on or off: "Can edit the plan", "Can see trends", "Can see other shifts' tasks", "Can verify medication", and which other parts of a handoff they see (the task summary, good moments, incident details; R5.12).
2. EACH role SHALL start with defaults, so the owner only changes what differs. Defaults (approved by Nishita on 2026-11-30, #130): for a family caregiver, "Can verify medication" on and the others off, with every handoff part shown; for a professional helper, all switches off, so they see only what R5.12 always shows.
3. THE owner SHALL set access during the first-time setup (R15.8) and MAY change it at any time. A change SHALL take effect at once and SHALL be audited with who changed what and when.
4. THE SYSTEM SHALL enforce access in the database and deny by default (R2.2). Hiding a control on screen SHALL NOT be the only protection.
5. IN this build, access depends on the role and the owner's switches only. Limiting what a caregiver sees to the task they are doing is not in this build (OD-44, option A).

## 4. Functional summary and the fictional demo person

### 4.1 Functional requirements index

| ID | Capability | Priority |
|---|---|---|
| FR-1 | Onboarding orientation (R1) | P0 |
| FR-2 | Sign-in, care circle, roles, consent, audit (R2) | P0 |
| FR-3 | Living patient profile (R3) | P0 |
| FR-4 | Daily plan, task status and support level (R4) | P0 |
| FR-5 | Shifts, handoffs, carrying work forward (R5) | P0 |
| FR-6 | ABC observations (R6) | P0 |
| FR-7 | Cited guidance with escalation (R7) | P0 core, P1 AI/pattern |
| FR-8 | Patient-centered progress overview (R8) | P0 basic, P1 patterns |
| FR-9 | Doctor-visit documentation, manual (R9) | P1 |
| FR-10 | Forum preview (R10) | P2 |
| FR-11 | Wearable preview (R11) | Roadmap (not built) |
| FR-12 | Demo data and environment (R12) | P0 |
| FR-13 | Clinician-recommended plan items (R13) | P0 caregiver entry, P1 clinician login |
| FR-14 | Log a moment and in-the-moment support (R14) | P0 |
| FR-15 | Intake and suggested routine (R15) | P0 intake, P1 suggestions |
| FR-16 | Handoff preparation and next-caregiver card (R16) | P0 (OD-44) |
| FR-17 | Night view, color and info points (R17) | P0 |
| FR-18 | Caregiver check-in and Support for you (R18) | P0 if time allows after J1 works (Yash, 2026-11-25), otherwise P1 |
| FR-19 | Schedule (R19) | P0 (OD-44) |
| FR-20 | Access settings per member (R20) | P0 (OD-44) |

### 4.2 Core data entities (RD §17.2; schemas belong to the design phase)
Person profile · care circle and membership · consent record · care plan/routine template · task · task performance (status, support level) · shift · handoff, carried-over item and read receipt · ABC observation · doctor-visit record · knowledge source · guidance request/suggestion · review flag/proposal · audit entry · forum thread/post (preview) · wearable sample (preview).

### 4.3 Provenance rule (all entities)
Every record SHALL store author, timestamp and source type, and SHALL preserve edit history.

### 4.4 Fictional demo person (draft written by Kiro for Nishita to edit and approve, OD-7)
A fictional composite built from commonly reported caregiver challenges. It is not based on Nishita's family. All names are invented.

- **Person:** Harold "Hal" Brennan, 79, retired bus driver. Alzheimer's disease recorded by his clinician. He likes to be called Hal, dislikes being talked to like a child, and values doing "jobs" such as sorting coins, watering tomato plants and listening to old songs.
- **Caregivers:** Caregiver A is his daughter Maria (owner, family caregiver). Caregiver B is Denise, a part-time aide (professional helper). Dr. Patel is his primary care physician (fictional).
- **Everyday challenges the demo covers:** repeated questions; restlessness in the early evening; saying "not now" to bathing; wanting to walk to the bank at midday ("Stroll & Purpose"); hearing loss, with a hearing aid he often removes; poor sleep; sometimes declining lunch.
- **Routine:** wakes 7:00, breakfast, garden time, lunch at 12:00, rest, afternoon activity, dinner 5:30, bed 9:00.
- **Clinician-recommended items (R13):** a 15-minute afternoon walk and a respite session twice a month, labelled "Recommended by Dr. Patel". Medication is shown as a reference to the care team's list only. No doses appear in the demo.
- **Handoff:** Maria hands off to Denise using the "Who is with me next" card (R16).
Final names, routine and history are for Nishita to approve.

---

## 5. Core end-to-end user journeys

### J1. Golden path (RD §15, P0)
1. Caregiver A signs in, completes the orientation (R1).
2. Opens the fictional profile and reads preferences and hearing accommodations (R3).
3. Opens the Schedule, taps their own shift, starts it and sees the previous handoff (R19, R5.2).
4. Works the morning checklist. Marks a task **completed** with **verbal cue** (R4).
5. Has a difficult moment, taps Log a moment and picks a moment button. The record is saved at once (R14.3, R6).
6. Reads the approved tips beside the record, with sources and uncertainty, below the safety notice (R7, R14.6).
7. Taps "I tried this" and records how it went (R7.11, R14.17).
8. Sees the time left and who works next (R16.7). Ends the shift: reads the shift summary, keeps or changes the choice for each unfinished task, writes a note and signs with initials (R5.4 to R5.8).
9. Caregiver B signs in, sees profile context, the ABC record, support levels and the source, then sees the carried-over items (R5.8) and taps "I've read this" (R5.9).
10. The owner opens the progress overview (R8). A caregiver opens it only if the owner allows it (R8.13, R20).

### J2. "Stroll & Purpose" (RD §14)
Caregiver taps Log a moment and types "Wants to walk to the bank at noon." The system shows heat and hearing context from the profile, a validating phrase, a real choice (look at the checkbook now, or plan a cooler time), environment tips, and escalation information for safety. The caregiver records the result without blame and the postponed outing reaches the handoff. No invented excuse is suggested.

### J3. Handoff continuity
Caregiver A leaves a pending appointment note. Caregiver B sees it under "Carried over" at shift start, finishes or closes it with a note, and the owner sees which items are still open. Caregiver A keeps the pre-selected choices: the postponed walk is added to the next shift and the declined bath is not, so B sees the bath as declined in the handoff summary (R5.8). A tea-at-3 note ticked "add to profile" appears in the profile and on B's start screen.

### J4. Red flag and escalation
A caregiver describes a sudden change (for example new confusion or a fall). The system shows the escalation notice first, gives no explanation of cause, and offers a note for the handoff.

### J5. Unauthorized or failed access
A removed member or non-member tries to open a record. The system shows no content. A network failure during handoff keeps the draft and retries safely.

### J6. Future preview
The user opens the labelled forum preview, sees fictional content, and sees no posting.

### J7. In-the-moment behavior
Caregiver A taps Log a moment, then "Distressed during care". The safety notice is at the top in cream, and A answers no to "Is anyone in danger?". A ticks "tired" under their body and "noisy" under their surroundings, reads an approved tip with its source, taps "I tried this", and marks "calmer". A closes the screen. At shift end, A finishes the ABC record and the handoff lists it for Caregiver B.

---

## 6. MVP and future priorities

| Tier | Scope | Features |
|---|---|---|
| **P0 Core demo** | Must work end to end and persist | R1 onboarding · R2 access/consent/audit (essential subset) · R3 profile · R4 tasks · R5 shifts/handoff · R6 ABC · R7 guidance (scenario cards plus cited retrieval for the two MVP scenarios) · R8 basic overview · R8.14 to R8.28 AI week summary (behind the AI opt-in and flag, with a version without AI; OD-46) · R12 demo data · R13 clinician-recommended items (caregiver entry for four kinds, confirmed by the owner; the medication reference is seeded read-only) · R14 Log a moment (owner choice of the buttons shown first at intake, suggestions from the intake, live add and hide cards; OD-44) · R15 intake, editable routine, owner setup and caregiver availability · R16 handoff preparation, time left and next caregiver (OD-44) · R19 schedule · R20 access settings per member · R17 colour tokens, day palette and info points (the night view is switched on at a Dec 1 checkpoint if the screens are stable, otherwise P1) |
| **P1 Differentiator** | If time allows, in this order | R7 live AI guidance over the library · R8.8 pattern cards · R3.7 profile proposals · R9 manual visit summary · R8.10 caregiver self-report · R13.9 clinician login · R15.3 and R15.4 suggested plans · R13 caregiver entry of medication schedule references · R17 night view (if not switched on at the checkpoint) |
| **P2 Prototype** | Labelled preview | R10 forum preview (read-only, built last) |
| **Future** | Not in the hackathon | R11 wearable preview · Live forum with moderation · HealthKit/companion app · document extraction · provider portals · notifications · richer roles and audit exports · person-facing view · language options · clinician-reviewed strategies · validated evaluation pilot |

Note: the R&D document places guidance in P1 (RD §15.1). The team's brief lists it in the MVP. This spec keeps a P0 minimum (cited scenario cards) and makes live AI generation P1. Confirm in OD-4.

---

## 7. Non-functional requirements

| ID | Requirement | Target (assumption unless stated in RD) |
|---|---|---|
| NFR-1 Mobile | All P0 flows SHALL work at 360 px width in portrait with no horizontal scrolling. | Assumption |
| NFR-2 Usability | Primary actions SHALL be reachable by a one-handed thumb. Tap targets SHALL be at least 44×44 px. Plain language and minimal jargon (RD §2). | 44 px is an assumption |
| NFR-3 Reading level | System text SHALL aim for about 8th-grade reading level or lower. | Assumption |
| NFR-4 Performance | On a mid-range phone on 4G, main screens SHALL become usable within 3 s (95th percentile) and saves SHALL confirm within 2 s. | Assumption |
| NFR-5 Reliability | No accepted entry SHALL be lost. Drafts SHALL autosave. | |
| NFR-6 Security | Encrypted transport. Encryption at rest from the platform. Authorization enforced at the data layer, not only in the UI. Secrets outside the repo. | RD §16 |
| NFR-7 Privacy | Collect only needed data. Provide a way to delete all demo data. Export/deletion for real users is future. | RD §16 |
| NFR-8 Auditability | Actions in R2.8 SHALL be logged. | RD §16 |
| NFR-9 Provenance | Every guidance answer SHALL be traceable (R7.12). | RD §16 |
| NFR-10 Accessibility | See section 8.3. | |
| NFR-11 Maintainability | Requirements, design and tasks SHALL live in `.kiro/specs/`. Safety rules SHALL be encoded in steering files. | Team goal |
| NFR-12 Testability | Every acceptance criterion SHALL map to at least one automated or scripted manual test. | Team goal |
| NFR-13 Browser support | Current Safari on iOS and Chrome on Android, plus current desktop Chrome/Safari. | Assumption |

---

## 8. Safety, privacy, accessibility and error handling

### 8.1 Standard guidance disclaimer (approved by Nishita on 2026-11-25)
"This is general information only, not medical advice or diagnoses. You make the care decisions. In an emergency, call 911."

### 8.2 Safety requirements

| ID | Requirement | Source |
|---|---|---|
| S-1 Dignity | System copy SHALL use preferred names, avoid infantilizing language, and show the person's preferences wherever guidance or tasks appear. | RD §2, 16 |
| S-2 No diagnosis | The system SHALL never state or imply Alzheimer's staging, a diagnosis, or a cause of behavior. | RD §8.2, 16 |
| S-3 Escalation | The system SHALL provide an escalation notice for red flags, in two lines (approved by Nishita on 2026-11-25): "In danger or badly hurt? Call 911 now." and "Sudden change, a fall, new confusion, wandering off, or a medication worry? Call the person's clinician right away." (the second line as approved on 2026-11-28, OI-1). In Log a moment the notice is always shown and turns red when a red flag matches (R14.6, OD-44). Which red flag shows which line is set in the red-flag rules (design OI-1), which need clinician review. Until then, both lines show together. It SHALL be a prompt, not an automatic emergency call. | RD §9.2, 16 |
| S-4 Medication | Medication features are documentation and reminders only. The system SHALL NOT recommend doses, timing changes or actions for missed or doubled doses. It MAY show a clinician-entered medication reference after an owner confirms it (R13.5). | RD §7.2, 16 |
| S-5 Fact vs inference | UI SHALL label Recorded, Pattern noticed, Suggestion (section 2). | Brief; RD §5.1 |
| S-6 No silent change | The system SHALL NOT change care plans, profile or clinician instructions without a visible human confirmation recorded in the audit log. | RD §5, 5.1, 16 |
| S-7 Uncertainty | Every guidance response SHALL state limits of evidence when sources are limited or conflict. | RD §3, 9.2 |
| S-8 No deception | Guidance SHALL NOT recommend lying, coercion or punishment. | RD §14, 16 |
| S-9 No effectiveness claim | The UI and demo script SHALL NOT claim improved clinical outcomes. | RD §3, 16 |
| S-10 Source ownership | Clinician instructions SHALL stay separate from AI-generated ideas. | RD §16 |
| S-11 Cause and effect | Trends and device or activity comparisons SHALL use "observed together". | RD §11.1, 13 |
| S-12 Evidence review | Before any pilot, primary sources SHALL be verified and practitioner feedback obtained. This is a pre-pilot gate, not an MVP feature. | RD §3 |
| S-13 Time left | The system SHALL NOT predict how long someone has, say that someone is near the end, or name an end stage. Wording speaks of time together and good moments. Any end-of-life guidance SHALL come only from approved sources reviewed by a palliative care professional. | Nishita 2026-11-25 |

### 8.3 Accessibility requirements
- A-1: Meet WCAG 2.2 Level AA for all P0 screens (assumption; RD asks for "large tap targets, plain language").
- A-2: Full keyboard and screen-reader operation (labels, roles, focus order) on P0 flows.
- A-3: Text contrast at least 4.5:1. Information SHALL NOT rely on color alone (status, support level and labels use text or icons too).
- A-4: Text resizable to 200% without loss of function.
- A-5: Respect reduced-motion settings. No time-limited actions in guidance or handoff.
- A-6: Forms show visible labels, inline error text, and preserve entered data on error.
- A-7: Guidance flow usable under stress: one primary action per screen, short sentences, no jargon.

### 8.4 Privacy requirements
- P-1: Synthetic data only in development and demo (R12).
- P-2: Private care records SHALL never be shared with forum or external knowledge services. Only the minimum needed text SHALL go to an AI service, and only with consent (R2.6).
- P-3: Visit records, profile and handoffs SHALL be visible only to authorized circle members.
- P-4: Logs and error reports SHALL NOT contain patient free text.
- P-5: Forum reminders to remove identifying details (R10.2).
- P-6: Wearable collection (future) SHALL be opt-in, purpose-limited and revocable.

### 8.5 Error-handling requirements
- E-1: Errors SHALL use plain language, say what happened and what to do next, and not blame the user.
- E-2: Validation errors SHALL keep all entered data.
- E-3: Authorization failures SHALL reveal nothing about whether the record exists.
- E-4: WHEN the connection drops during a save, THE SYSTEM SHALL keep the draft locally, show "Not saved yet", and retry without creating duplicates.
- E-5: WHEN two users edit the same record, THE SYSTEM SHALL not silently overwrite. It SHALL show both versions or reject the later save with a clear message.
- E-6: WHEN the AI service or retrieval fails, THE SYSTEM SHALL use the fallback in R7.13.
- E-7: Safety content (escalation notice, disclaimer) SHALL render even when other parts fail.
- E-8: Unexpected errors SHALL show a reference ID and SHALL NOT expose stack traces.
- E-9: Expired sessions SHALL return the user to sign-in and restore the drafted entry afterwards.

---

## Hackathon Constraints (Kiroween 2026)

Source: official rules at https://kiroween.devpost.com/rules (fetched 2026-11-18). These are external constraints on how the project is built and submitted. They are not product features. Owners use the placeholders Team, Yash, Suchith, Nishita.

### Key dates (all Pacific Time)

| Event | Date and time | Note |
|---|---|---|
| Submission period | Oct 30, 2026 9:00 am to Dec 4, 2026 2:00 pm | No extensions, no late submissions |
| Kiro credit request form deadline | Dec 1, 2026 12:00 pm | 4,000 credits per eligible member. Unredeemed credits expire Dec 4 |
| Judging | Dec 16, 2026 to Jan 29, 2027 | |
| Winners announced | Around Feb 3, 2027 | |
| Working app must stay available free of charge | Until Jan 29, 2027 (judging ends) | See HC-4 |

### Hackathon requirements

Owner status: Yash confirmed HC-2, HC-3 and HC-4 on 2026-11-19. On the same date Yash confirmed all other owner assignments on behalf of the team. Suchith (GitHub `pinreddysu`) and Nishita should still acknowledge HC-5, HC-6 and HC-9 directly.

| ID | Requirement | Testable criterion | Owner |
|---|---|---|---|
| HC-1 | New work only. THE project SHALL be built after Oct 30, 2026, and the submission SHALL disclose pre-existing work (the R&D case study document, standard frameworks and templates). | The submission text has a "Pre-existing work" list naming the R&D case study and each framework or template used. The first commit date in the repo is after Oct 30, 2026. | Team |
| HC-2 | Public GitHub repo (not GitLab or Bitbucket) containing all source, assets and run instructions, with an OSI open-source license file detectable in the repo About section. | A signed-out visitor can open the repo, see the license in the About section, and follow the README to run the app. | Yash |
| HC-3 | THE `/.kiro` directory SHALL be committed at the repo root and SHALL NOT be listed in `.gitignore`. | `.kiro/` is visible in the public repo at root. `git check-ignore -q --no-index .kiro` exits with 1 (no ignore rule matches). Without `--no-index` git skips files that are already tracked and says nothing even when a rule exists. | Yash |
| HC-4 | Public URL to a working app. If the app is private, demo credentials and test instructions go in the submission form. The app SHALL be free and available until Jan 29, 2027, and run consistently as shown in the video. | A signed-out visitor (or a tester using the form credentials) completes journey J1 on the URL. The URL still responds on Jan 29, 2027. | Yash |
| HC-5 | Demo video under 3 minutes, public on YouTube, showing the project working end to end on the intended device (mobile web), with no third-party trademarks (including CentralReach) and no copyrighted music. | Video length is under 3:00. A signed-out viewer can play it. A frame-by-frame check finds no third-party logo or music. It shows mobile-width screens. | Suchith |
| HC-6 | Written description of features and functionality. | The submission form contains a description that covers each P0 feature in section 6. | Nishita |
| HC-7 | Kiro usage write-up covering: Kiro IDE, CLI, Web and Crew; custom agents; agent hooks; spec-driven development vs vibe coding; steering docs; MCP; property-based testing; Kiro powers. THE team SHALL keep a running "Kiro usage log" in the repo (docs or `.kiro`) from day one. | The log file exists with dated entries from the first working day. The write-up has one paragraph per listed topic, stating use or non-use. | Team |
| HC-8 | Category chosen and stated in the submission: Resurrection, Frankenstein, Skeleton Crew (needs two separate app folders), or Costume Contest (haunting, polished UI). Stage One is pass/fail on reasonable theme fit and reasonable use of required tools. Insufficient Kiro use can disqualify. | The submission names one category and explains the theme fit in at most one paragraph. See OD-17. | Team |
| HC-9 | Third-party content and APIs: THE team SHALL be authorized under their terms. Knowledge-library entries store links and paraphrased summaries, not copied publisher text. AI/model and data services used SHALL permit this use. | Each library entry holds a link and a paraphrase. A terms-of-use check is recorded for each source and each service. | Nishita |
| HC-10 | Eligibility: one appointed Representative submits for the team. The team has at most 3 members. Each member is of age of majority and not in a restricted jurisdiction. The public repo contains no real patient data and no secrets (reinforces R12 and RD §16). | The Representative is named in the submission. A secret scan and a data review of the repo pass before it goes public. | Team |
| HC-11 | Submission materials SHALL be in English. | Video narration or captions, description and write-up are in English. | Team |
| HC-12 | No modifications after the period ends, except permitted removal of infringing or personally identifiable content. THE team SHALL verify the fictional-data and no-PII rules before submission. | A pre-submission checklist run is recorded before Dec 4, 2026 2:00 pm PT, confirming R12 and P-1. | Team |

### Judging criteria (20% each)

| Criterion | Weight | How this spec supports it |
|---|---|---|
| Potential Impact | 20% | R1 to R8 and journeys J1 to J3 show reduced caregiver burden and preserved dignity. |
| Technological Implementation (depth and variety of Kiro use) | 20% | HC-7 write-up, steering files and specs in `.kiro/` (NFR-11), and test-linked acceptance criteria (NFR-12). |
| Design (complete, coherent, polished product) | 20% | NFR-1 and NFR-2 (mobile and tap targets), section 8.3 accessibility, and the safety rules in section 8.2. |
| Innovation/Idea | 20% | Support level separate from task status (R4.5), source-grounded guidance with uncertainty (R7), patient-centered progress (R8). |
| Presentation | 20% | Journey J1 is the basis of the video script (HC-5). Journey J2 is the pitch highlight. |

### Bonus prizes (optional, not requirements)

- Bonus Blog: a public third-party post about Kiro and the build, mentioning Kiroween 2026, published within the submission period.
- Social Blitz: a public post starting with #KiroweenHackathon26, with its link in the submission form.
- Best Demo.
- Best Student Project: not eligible. The rule requires every team member to be a current student, and the team members are recent graduates.
- Team plan (OD-26, 2026-11-20): Bonus Blog, Social Blitz, Best Demo and Best Startup. Best Startup needs a founder profile and a website. Confirm both before claiming it. Best Kiro Crew App is not pursued (decision 2026-11-30). Best Ghost of Kiroween Past does not apply: no teammate registered for Kiroween 2025; all three are first-time entrants (Yash, 2026-11-25).
- Best Startup: needs a founder profile and website.
- Best Ghost of Kiroween Past: not eligible, no teammate registered for Kiroween 2025; all three are first-time entrants (Yash, 2026-11-25).

### Impact on scope

From Nov 18, 2026 to the Dec 4 deadline, 16 days remain. The commitment is P0 plus a polished demo. P1 and P2 items are stretch goals. The demo video is built around journey J1.

---

## 9. Traceability: R&D document to MVP

Note: HC-1 to HC-12 (section "Hackathon Constraints (Kiroween 2026)") are external constraints from the hackathon rules. They do not come from the R&D document and have no RD row below.

| RD section | Content | Spec requirements | MVP status |
|---|---|---|---|
| Exec. Summary | Mission, dual-benefit outcomes, CentralReach as reference | 1.1, 1.2, S-1 | Framing |
| §1 Core problem | Fragmented info, infantilizing/overcorrecting | R3, R5, S-1 | In |
| §2 Principles | Collaborative, person first, understand before reacting, simple | S-1, NFR-2, A-7, R6 | In |
| §3, 3.1 Research rationale | Broad evidence base, evidence boundary | S-9, S-12, R7.3, R7.14 | In (as constraints) |
| §4 Onboarding | Short orientation | R1 | In (P0) |
| §4.1 Four checks (replace SEAT; evidence check open, OD-21) | Possible-cause prompts | R1.4, R6.9, R14 | In |
| §8.4 Behavior bar | One-tap logging and in-the-moment support, now Log a moment (OD-44) | R14 | In |
| §4.2 Five-minute intro | Two stages, four parts | R1.2, R1.5, R1.9 to R1.11 | In |
| §5 Patient profile | Living, dignity-first profile | R3 | In (P0); proposals P1 |
| §5.1 Continuous updates | Timeline, proposals for review | R3.3, R3.7, R8.8 | P1 |
| §5.2 Doctor-visit reports | Manual entry, confirm before accept | R9 | P1 (manual only) |
| §6, 6.1 Day plan | Editable routine, six statuses | R4.1–R4.3 | In |
| §6.2 Support levels | Five levels separate from status | R4.4–R4.9 | In |
| §7, 7.1 Shifts and handoffs | Schedule, start/during/end flow | R5.1–R5.3 | In |
| §7.2 Minimum handoff | Required fields, medication distinctions, carry-forward and read tap (changed by OD-27; RD §7.1 had required acknowledgment) | R5.5–R5.14, R4.12–R4.13 | In |
| §8.1 ABC | Plain-language ABC fields | R6.1–R6.4 | In |
| §8.2 Real-time guidance | Boundaries, decision support | R7, S-2, S-4, S-8 | In (P0 cards, P1 AI) |
| §8.3 Behavioral areas | Tags including positive/neutral | R6.4–R6.7 | In |
| §9, 9.1, 9.2 Knowledge and AI | Two streams, assistance loop, red flags, provenance | R7.2–R7.15, R2.6–R2.7 | In (small library) |
| §10 Visit reports and module table | Manual summary with demo attachment | R9 | P1 |
| §11, 11.1, 11.2 Wearables | Optional, "observed together", feasibility | R11, S-11, P-6 | P2 sample only |
| §12, 12.1, 12.2 Forum | Moderated, separate from AI | R10, P-5, R7.5 | P2 sample only |
| §13 Progress | Patient-centered indicators, no moral judgment | R8, S-5, S-11 | In (basic); patterns P1 |
| §14 Stroll & Purpose | Demo scenario, ethical refinement | J2, R7.7, 4.4, R12.3 | In |
| §15 Modules table | MVP vs future per module | Section 6 | Mapped |
| §15 Golden path | End-to-end demo | J1, J3 | In |
| §15.1 Tiers | P0/P1/P2 | Section 6 | Adopted |
| §16 Safety and privacy | Fictional data, consent, audit, medication, escalation, provenance | R2, R12, S-1 to S-12, P-1 to P-6, NFR-6 to NFR-9 | In (subset; see 10) |
| §17.1 Open decisions | Five product questions plus more | Section 10 | Open |
| §17.2 Roles, entities, acceptance | Roles, entities, five acceptance statements | 1.5, 4.2, R2, R4.5, R5.2, R7.2, R11.1 | In |
| Appendix A Provenance | Sources to verify | R7.14, S-12 | Gate |
| Appendix B Original notes | Not requirements | None. Ideas retained: BIP-like plans and revised routines (see OD-8), alcohol/medication concerns (R6 topics) | Reference only |
| §4.1 and §8.4 Behavior and four checks | See rows above | R6.9, R14 | In |
| §5 Initial intake and §6.1 Building the plan | Intake, suggested day or week plans, "What got in the way?" | R15, R4.15 | P0 intake, P1 suggestions |
| §5.3 Care-team recommended items | PCP-suggested plan items | R13 | P0 entry, P1 clinician login |
| §7.1 Preparing the person | Next-caregiver reminder and card | R16 | P0 (OD-44) |
| §15.2 Interface design | Night view, color, info points | R17 | In |

### 9.1 Traceability to the team's approved vision (brief)

| Vision item | Spec | MVP |
|---|---|---|
| 1 Onboarding and education | R1 | Yes |
| 2 Individual profile | R3 | Yes |
| 3 Tasks, sessions, support levels | R4 | Yes |
| 4 Shifts, handoffs, summaries, incident notes | R5, R6 | Yes |
| 5 ABC tracking | R6 | Yes |
| 6 Source-grounded AI guidance | R7 | Yes (cited cards P0; AI P1) |
| 7 Progress and reviewable suggestions | R8, R3.7 | Basic yes; suggestions P1 |
| 8 Doctor-visit documentation | R9 | P1 |
| 9 Forum | R10 | P2 preview |
| 10 Wearables | R11 | P2 preview |

### 9.2 Acceptance statements from RD §17.2, mapped

| RD acceptance statement | Criterion |
|---|---|
| Each person can view their authorized records | R2.2, R2.3 |
| A second caregiver can see the last shift's unfinished tasks | R5.2 |
| Support level and task status are independent | R4.5 |
| AI guidance identifies source and uncertainty | R7.2 |
| Simulated trends are labeled | R11.1, R12.4, R8.3 |

---

## 10. Decisions log and remaining gaps

Decided: OD-1 to OD-17, OD-19, OD-20 and OD-22 to OD-26 (OD-1 to OD-15 first on 2026-11-18, OD-16 and OD-17 on 2026-11-19, all reviewed by Nishita on 2026-11-20). Open: OD-21. OD-18 (license) is decided, action pending. The criteria in section 3 already reflect the decisions. Status values: **Decided**, **Decided, action pending**, **Open**.

| ID | Question | Decision | Status |
|---|---|---|---|
| OD-1 | First user | Family caregiver is primary. Professional helper joins with the limited permissions in 1.6. A primary care physician contributes plan items (activities, exercises, routine changes, respite, medication references). In the MVP the caregiver enters the item, labeled with who recommended it and when (R13). In P1 the clinician has their own invited login, shown in the demo with a fictional account. Confirmation by an authorized caregiver is always required. | Decided |
| OD-2 | Scenarios in depth | (a) Outing conflict "Stroll & Purpose". (b) A declined or missed routine task (for example bathing). A behavior or incident during a task is not a third scenario. It is a mechanism inside (b): the behavior bar, "right now" screen and ABC record (R14). | Decided |
| OD-3 | Person's own view | Caregiver-facing only, plus a "Who is with me next" card that a caregiver can show (R16). The person has no login. Agency is captured through preferences, assent and "what matters to me" (R3.4, R2.6). | Decided (2026-11-20) |
| OD-4 | Guidance approach | Cited scenario cards are P0. Live AI over the same approved library is P1, with cards as fallback (R7.13). Nishita's intent: a "Help now" answer that is better than a web search, drawn only from approved sources, informational only, with every action the caregiver's decision. The hackathon library is small and can grow. This differs from the R&D document's P1 placement of guidance, by team choice. | Decided |
| OD-5 | Progress indicators | The set in R8.1, read as trends over time from what caregivers already record (R8.11). Nishita approves final wording. Caregiver self-report stays optional P1 (R8.10). | Decided |
| OD-6 | Support levels | Five levels from RD §6.2 (R4.4). No support level for declined, not attempted or postponed tasks (R4.6). Those tasks ask "What got in the way?" instead (R4.15), to learn and to update the profile through a confirmed proposal. | Decided |
| OD-7 | Fictional demo data | Kiro drafts a fictional composite person (not Nishita's family) with commonly reported caregiver challenges (section 4.4). Nishita edits and approves. Yash converts it to seed data. | Decided, action pending (Nishita review of the draft) |
| OD-8 | ABC-based intervention plans | No behavior-intervention plans (BIP-like) from ABC data. ABC data feeds pattern cards and cited guidance. Separately, a suggested day or week routine is allowed (R15): built from the intake and live profile, edited and approved by the caregiver, not clinical. P0 intake pre-fills an editable routine. P1 adds adaptive suggestions. | Decided (2026-11-20; Nishita to confirm this reading) |
| OD-9 | Knowledge library sources and approver | Start from the NIA and Alzheimer's Association pages and add any credible source. Suchith's literature review checks sources (candidates in 10.1). Nishita approves each entry before it is marked approved. | Decided, action pending (Nishita review) |
| OD-10 | Doctor-visit documents | A typed summary or an attached note, with no automatic reading. In P1 the clinician's own account can type or attach notes (R13.9). An owner or family caregiver confirms before anything enters the live profile. | Decided |
| OD-11 | Forum | Labeled read-only preview with seeded posts (P2). Built last and cut if behind. Kept in the demo roadmap. | Decided |
| OD-12 | Wearables | Removed from this build and kept on the roadmap (R11). | Decided (2026-11-20) |
| OD-13 | Onboarding | Required: every caregiver completes the orientation once before first use. It stays available later. Info points explain features throughout (R17.5). Proposed, to confirm: seeded judge accounts start with it marked complete so testing is not blocked (HC-4). | Decided (2026-11-20) |
| OD-14 | Numeric targets | Accepted by Nishita on 2026-11-20: pattern card at 3 of the last 5 recorded days; library of 8 to 15 entries; about 8th-grade reading level; 44 px tap targets; WCAG 2.2 AA; usable in 3 s on a mid-range phone on 4G. | Decided (2026-11-20) |
| OD-15 | Regulatory scope | None for a synthetic-data demo. A legal and security review is required before any real-data use. Identifiable data is never public. Records stay in the care circle's account. Only de-identified trends, with explicit opt-in, may be used to improve the app (RD §16). | Decided |
| OD-16 | Tech stack | Next.js (App Router), TypeScript, Tailwind CSS, Supabase (Postgres, Auth, Row Level Security) and Vercel, with a scheduled keep-alive so the free Supabase project does not pause before Jan 29, 2027, and a check that the Vercel Hobby plan fits our entry. Decided by the team on 2026-11-19. **Hosting changed by OD-34 (2026-11-25): Netlify Personal and Supabase Pro.** See design.md. The team will also compare tools by benefit and by contribution to the judging criteria (`docs/strategy/judging-alignment.md`). | Decided |
| OD-17 | Hackathon category (HC-8) | Frankenstein, decided by the team on 2026-11-19 and confirmed by Nishita on 2026-11-20. It combines a person-centered care framework, a source-grounded retrieval library, and shift and handoff workflows. Nishita would build a second app (newborns and new mothers) only if time allows, which would mean Skeleton Crew. The category is reviewed at a checkpoint when P0 works end to end. Still to write: one honest paragraph on theme fit for Stage One (owner: Nishita with Yash). | Decided (theme-fit paragraph pending; checkpoint set) |
| OD-18 | Public repo and license (HC-2, HC-3, HC-10) | Decided 2026-11-29 by Yash and Nishita: code under `AGPL-3.0-only`, so a hosted modified copy must share its source. The hackathon rules require the repo to contain all source and assets the demo needs to run, with an open-source license file, so the library entries the demo uses are public under the same license. The larger reviewed library we may build later stays out of the public repo. Conditions before the repo goes public: team agreement with the relicense clause signed (task 7.7); Kiro/AWS terms on generated code read; dependency license scan; "Source code" link in the footer; publisher terms still apply to each library source. Public date and pre-publication checklist (no real data, no secrets, README with run instructions) stay open. Owner: team. | Decided, action pending |
| OD-19 | Publishing the R&D document (HC-1, HC-10) | Decided: keep the full case study private and publish a summary without family details. The summary only says the project stems from personal experience, and that family members are the reason and inspiration. Action: write the summary and move the full document out of the public repo before it becomes public. Owner: Nishita, with Kiro drafting. | Decided, action pending |
| OD-20 | Submission Representative and credits (HC-10) | Representative: Yash (chosen by Nishita). Yash accepted on 2026-11-21. Each member files the Kiro credit request by Dec 1 12:00 pm PT and confirms eligibility. On 2026-11-21 Yash confirmed that all three members have their credits. Still to confirm by each member: eligibility (age of majority, not in a restricted jurisdiction). | Decided (2026-11-21) |
| OD-21 | Evidence basis for the four checks | Four checks replace SEAT (decided). They rest on DICE and the Need-Driven Dementia-Compromised Behavior model. Nishita approves that foundation once Suchith confirms the supporting data (brief: `docs/research/literature-review-brief.md`). Also confirm that the DICE name and materials may be used (HC-9). Owner: Suchith, then Nishita. Update 2026-11-25: Nishita did not accept the conditions as written and is leading a second pass of the research, using all research the team has, not one review. First pass: `docs/research/four-checks-evidence-map.md`. Until she decides, the build keeps the cautious wording in the conditions. The wording lives in one file and can be loosened later. | Open |
| OD-22 | Preparing the person for the next caregiver | An optional task in the shift, highlighted in the last 10 minutes (adjustable), inside the app only, with a "Who is with me next" card (R16). P1. No study was found, so it is labelled a hypothesis. Moved to P0 by OD-44 (2026-11-28): the owner adds the task, and the shift screen also shows time left and who is next (R16.7). | Decided (2026-11-20) |
| OD-23 | Night view | Follows the phone's dark setting, with a manual switch on the shift screen that overrides it (R17.1). | Decided (2026-11-20) |
| OD-24 | Color direction | Decided: option D, Soft lavender, chosen by Nishita on 2026-11-20 from six mockups (`docs/review/palette-mockups.html`). Color values are in the design appendix. All text pairs pass WCAG AA. | Decided (2026-11-20) |
| OD-25 | Newborns and new mothers | A future direction in the case study (section 15.3). Code kept reusable. A second app only if time allows, decided at the OD-17 checkpoint. | Decided (2026-11-20) |
| OD-26 | Bonus prizes | Going for: Bonus Blog, Social Blitz, Best Demo, Best Startup. Not pursued: Best Kiro Crew App (decision 2026-11-30). Not eligible: Best Student Project, and Best Ghost of Kiroween Past (no teammate registered for Kiroween 2025; confirmed by Yash 2026-11-25). Condition: Best Startup needs a founder profile and website. Both must be true, not assumed. | Decided, action pending |
| OD-27 | Purpose of the handoff and acknowledgment | Decided by Nishita on 2026-11-21. The purpose of a handoff is that missed work is completed and new information reaches the next caregiver, not that a different person confirms it. (1a) Postponed, not attempted and needs-follow-up items carry forward as to-dos. Declined carries forward as information only. Medication items never carry forward as "give later". (1b) "Add to profile" on a handoff note: owner or family caregiver saves it directly, a helper's tick becomes a one-tap proposal, and pattern suggestions stay P1 (R3.7). (1c) A light "I've read this" tap by whoever starts the next shift, blocking nothing. Any caregiver who completes an item may close it, the owner may close any with a reason, a helper closes only items from their own shifts. Replaces the acknowledgment rule in RD §7.1 and old R5.8 to R5.10. | Decided (2026-11-21) |
| OD-28 | Care circles and invites (design OI-7) | Decided by Nishita on 2026-11-21. The demo circle is created in seed data. The owner invites others with a one-time link that expires. No email is sent and there is no open sign-up in this build. Reason: all data is fictional, and open sign-up would let strangers type real health details into a public demo. | Decided (2026-11-21) |
| OD-29 | Consent and personalized guidance (design OI-5) | Decided by Nishita on 2026-11-21 (option B+). Everyone in a care circle is approved by the owner, so guidance cards may use profile fields that are confirmed and marked usable for guidance. The setup consent lists the purposes: care coordination, personalized guidance in the app, and, as separate opt-ins, AI assistance and de-identified trends. Nothing leaves the app without the AI opt-in. HIPAA applies only to covered entities and their business associates, and the FTC Health Breach Notification Rule covers health apps that HIPAA does not. We never claim to be "HIPAA compliant". State laws and GDPR need an attorney before real use. | Decided (2026-11-21) |
| OD-30 | Support level on more statuses (design OI-17) | Decided by Nishita on 2026-11-21. A support level may be recorded on completed and needs-follow-up tasks (optional, "not recorded" allowed). Offered, declined, postponed and not attempted never carry one. "What got in the way?" also shows for needs-follow-up. Trends and pattern cards use only completed tasks. | Decided (2026-11-21) |
| OD-31 | Doctor visits and clinician accounts (design OI-18) | Decided by Nishita on 2026-11-21. Owners and family caregivers see the full visit record. A professional helper sees open follow-ups only. A clinician account (P1) sees only what the clinician wrote plus anything the owner shares, and can propose only. Everything waits for an owner or family caregiver to confirm. | Decided (2026-11-21) |
| OD-32 | Progress trends (design OI-19) | Decided by Nishita on 2026-11-21. Six areas: comfort (taps and outcomes), relationships, meals, how tasks were done (support level per task, never one overall number), participation, continuity. Neutral labels. Under 10 points reads "about the same". Tier P1. Wording stays kind but never hides a real change, and the escalation notice still comes first. | Decided (2026-11-21) |
| OD-33 | Who approves a suggested plan (design OI-20) | Decided by Nishita on 2026-11-21. Owner first. A family caregiver can approve after the owner marks herself away or after 24 hours without action. Helpers read and suggest edits only. | Decided (2026-11-21) |
| OD-34 | Hosting plan and cost (design risk R-2) | **Netlify Personal ($9 per month) and Supabase Pro ($25 per month)**, about $34 per month in total (about $11 each) until Jan 29, 2027, on Yash's account as Representative. Decided by Yash for the team on 2026-11-25 (Suchith and Nishita informed the same day). Reasons: the app must stay up through judging (HC-4). Netlify Free pauses every site when its 300 credits run out, with no way to buy more, and a production deploy costs 15 credits. Vercel Hobby is non-commercial only and can be disabled. Vercel Pro ($20) would also work, but Netlify supports our Next.js version (16) through its OpenNext adapter, checked 2026-11-25. Supabase Pro never pauses. | Decided (2026-11-25) |
| OD-35 | Scope for the build (design "scope decisions") | Decided 2026-11-23 in a walk-through of five cut options. (1) The full intake stays in P0 (Nishita confirmed). (2) The behavior bar stays in P0 with owner choice at intake, tag suggestions from the caregiver's own intake answers through a lookup table Nishita writes (no prediction from the profile or condition), and live add and hide cards that the owner confirms (Nishita confirmed). (3) R13: caregiver entry and confirm for four kinds in P0, the medication reference seeded read-only and its entry in P1 (approved by Nishita on 2026-11-25). (4) Night view: colour tokens on every screen from day one, the night values, switch and boot script added at a Dec 1 checkpoint if the screens are stable, otherwise P1 (approved by Nishita on 2026-11-25). (5) All four progress tiles and the polished helper view stay in P0 (confirmed at the keyboard; the fifth tile, "choices offered", was removed by Nishita on 2026-11-25). Fallback order if behind, agreed by Yash: night view, then the live bar cards, then the helper view polish, then R13 entry down to seed only. Never cut: security-rule tests, the escalation notice, the two OD-2 scenarios, seed and reset, scenario-card guidance. Design OI-14 is closed. | Decided; Cuts 3 and 4 approved by Nishita on 2026-11-25 |
| OD-36 | Repository layout | Decided by Yash on 2026-11-23 (recommendation accepted; Suchith and Nishita to confirm). One Next.js app organized by owner, not separate `frontend/` and `backend/` projects, because the design has no standalone backend server (the browser talks to Next.js, which talks to Supabase with the user's token). Screens in `src/app` and `src/components` (Suchith), server-only logic in `src/server` marked with `server-only` (Yash), `supabase/`, `scripts/` and `.github/` (Yash), `src/content`, `content/`, `seed/`, `docs/research/`, `docs/decisions/`, `requirements.md` and the two safety and wording steering files (Nishita; the same list as OD-37). `.github/CODEOWNERS` lists who reviews each area (superseded for review by OD-37: GitHub does not request reviews on our plan, so the author requests them by hand). A separate backend would need a second deployed host kept alive until Jan 29 (HC-4) and its own login handling. Tested: a Client Component that imports a `server-only` module fails the build. | Decided (2026-11-23) |
| OD-37 | Pull request review rule | Decided by Yash on 2026-11-23 (Suchith and Nishita to confirm). Every change goes through a pull request, with no direct pushes to `main`. Small changes are included: a typo, a one-line fix, a docs edit and a usage-log entry also get a pull request (Yash, same day). A pull request by Yash is approved by Suchith, and one by Suchith by Yash. Nishita's pull requests are approved by either developer (Yash's reading, to confirm). Nishita also approves product-owner files, whoever wrote the change: `src/content/`, `content/`, `seed/`, `docs/research/`, `docs/decisions/`, this requirements file and the two safety and wording steering files. Technical specs (design, tasks) and technical steering are developer reviews, which is a narrower list than OD-36 first gave her. A pull request with only coding changes never asks her (Yash, same day). When the only product-owner file change is technical, such as a command quoted in a requirement, the other developer may add the `coding-only` label to skip her. The author cannot label their own pull request, and wording, requirement criteria, the library and the persona are never coding-only. The author merges only after the approvals and green CI. Kiro never approves or merges without an explicit go-ahead from its user. GitHub cannot enforce this on a private free plan: branch protection and rulesets are refused (checked 2026-11-23), and code owners are not asked automatically. A workflow that asked for reviewers and showed a red Review rule check until the approvals existed was built, then dropped on 2026-11-24 after Yash and Suchith agreed (option B): the rule stays, the author requests the reviewers by hand, and nothing on GitHub turns red. Merge style (Yash, 2026-11-25, after Suchith's review of #8): merge with a merge commit, not a squash, so a pull request stacked on another keeps the same commits and needs fewer conflict fixes. Before deleting a merged branch, change the base of any pull request stacked on it to `main`, because GitHub closes a pull request whose base branch is deleted (this closed #15). Why: pull requests #2, #4 and #6 were merged with no review. | Decided (2026-11-23) Nishita approves product-owner changes by seeing the result (screenshots, a preview or a click-to-select form), not by reading diffs (Nishita, 2026-11-27). |
| OD-38 | Caregiver-first aim and quality of life | Decided by Nishita and Yash on 2026-11-25. The product is built for family caregivers first, and aims to improve daily life for both people or at least not harm it: comfort, relationships, less friction, understanding, good moments. We say "designed to help" and claim no tested outcome. Changes: more positive buttons and a Good moments list (R14), Good moments first in the handoff (R5.15), kind lines (R4.16, R14.17), intake in two steps (R15.7), caregiver check-in and Support for you card (R18), and a rule about words for the time left (S-13). The check-in is in P0 if time allows after J1 works (Yash, 2026-11-25, OD-35); otherwise P1. All OD-38 build tasks are assigned to Suchith (Yash, 2026-11-25); S-13 enforcement was done by Yash. See `docs/decisions/caregiver-first-and-quality-of-life.md`. Nishita prefers both the Support for you card and the check-in in the first build (2026-11-25). A clinician must review the wording, and Nishita must approve the helpline and 988 sources, first. | Decided |
| OD-39 | How invited members get an account | Decided by Yash on 2026-11-25 (option A). An account can be created only together with a valid invite code. The invite page offers "create account" and "sign in". Supabase sign-up stays on, but a Before User Created hook (a Postgres function) rejects any sign-up whose invite code is missing, used, cancelled or expired, so no account is created without one. The app never uses the service-role key for this. Email confirmation is off and no email is sent (OD-28). The seeded demo accounts are created by `npm run demo:reset`. Reasons: nobody can create empty accounts on the public demo (risk R-12), and no email service is needed. Joining the circle is still done by `accept_invitation()` after sign-in. | Decided (2026-11-25) |
| OD-41 | Four additions from #51 (onboarding, info points, thought for today, mascot) | Decided by Yash and Nishita on 2026-11-26 and 2026-11-27 (#51 decision record). Two-stage onboarding, P0 (R1.2, R1.9 to R1.11). Join info points, P0 (R2.10). Thought for today, P0 at Nishita's request, only her approved lines ship, no repeat on a device until all are shown (R5.16 to R5.18). Mascot, P1 (R17.6). **Cut order** if we fall behind: the mascot first, then the existing order (night view, live bar cards, helper view polish, R13 entry). (OD-40 is the owner sign-up proposal on #38.) | Decided |
| OD-43 (number proposed, Yash assigns) | AI provider and where AI is used (closes design OI-6) | Decided by Yash on 2026-11-29. Nishita approved option 1 below in person, and Yash recorded it here. She can confirm or change it on the pull request. **Provider:** the OpenAI API with model `gpt-6-luna`, on Yash's own API account and key (a ChatGPT Plus subscription is not an API key). Amazon Bedrock is not used. Claude Haiku 5.5 on the Anthropic API is the backup, with the same list price. Terms checked on 2026-11-29 for HC-9: `docs/decisions/ai-provider-and-card-matching.md`. **Where AI is used:** (1) **Card matching (P0, behind a flag, off by default):** the model only picks an approved scenario card when the keyword matcher finds none, and shows no text it wrote (R7.16 to R7.18). (2) **Weekly summary (stretch, after J1 passes on the public URL and only if it fits before Dec 4):** Nishita's idea in `docs/decisions/ai-uses.md`. AI writes only the words, from the rule-based numbers, with her label "This is suggestive and AI generated, not medical advice". If it does not fit, it is roadmap. Her other two uses (trend help, planning suggestions) stay P1. Every use needs the circle's AI opt-in (R2.6) and has a non-AI fallback. **Still open:** what data the weekly summary may send to the provider (proposed safe default: counts and tags only, no free text) and the exact words around a card match. **Changed 2026-12-01 by OD-46:** the weekly summary becomes the AI week summary on the Trends screen (R8.14 to R8.21), built in task 5.3 before J1. | Decided |
| OD-44 | How the caregivers' work fits together (Nishita's workflow model) | Decided by Nishita and Yash on 2026-11-28. The app takes work off caregivers. (1) Roles stay owner, family caregiver, professional helper. (2) The owner signs up, sets up the profile, intake and caregivers, and sends invite links (replaces the no-owner-sign-up part of OD-28; whether it is switched on in the public demo is decided before 6.5). (3) A joiner is in the circle at once; their onboarding is their role, how to use the app, and their own availability (R15.9). (4) The owner makes the schedule of shifts and tasks and sets each member's access; others' edits are suggestions the owner applies (R19, R20; the plan part matches OD-42 on #79). (5) A Schedule tab: others see all shifts as time blocks and open only their own (R19). (6) The handoff shows the shift summary from the records; the caregiver chooses which unfinished tasks go to the next shift, writes one note and signs with initials (R5.4 to R5.8; replaces the automatic carry-forward in OD-27, whose rules become the pre-selected defaults). (7) Access is the role plus the owner's switches only (option A); scoping by task is not in this build. (8) Time left and who is next, and the owner-set prepare task, move to P0 (R16). (9) Trends are for the owner unless she allows others (R8.13). All of it is wanted for the Dec 1 checkpoint. (10) Added 2026-11-29: "Log a moment" replaces "What's happening?" and the behavior bar; the record and the tips are one screen; the safety notice is always shown and turns red on a red flag (R14). (11) The rest of the old P0 stays due Nov 30 and this work is due Dec 1, with Yash taking some screens. Record: `docs/decisions/od-44-caregiver-workflow.md`. | Decided (2026-11-28 and 2026-11-29) |
| OD-45 | Name of the bottom bar tab for the overview screen | Decided by Nishita and Yash on 2026-12-01. The bottom bar tab that was called "Progress" is called "Trends". Reason: the screen shows descriptive trends of what caregivers recorded (R8), and "Progress" can read as a grade or as disease progression, which S-1 and R8.5 rule out. Only the tab label changes. The route stays `/progress` and the requirement name (R8) is unchanged. The wording of the screen's own heading and tiles is not part of this decision. Record: `docs/decisions/od-45-trends-tab-name.md`. | Decided |
| OD-46 | Who fills in the intake | Decided by Yash, Nishita and Suchith on 2026-12-01. Only the owner fills in, sends and reads the intake (R15.10, permission matrix). Family caregivers and professional helpers have no access to it. Reason: R15 is written for the owner, OD-44 put the intake in the owner's setup, and a joiner's onboarding holds only their role, the app and their availability (R15.9). The earlier family access came from the design's access table and was never decided. A family caregiver still edits the profile (versioned). Record: `docs/decisions/od-46-intake-owner-only.md`. | Decided |
| OD-46 (number proposed, Yash assigns) | AI week summary on the Trends screen | Decided by Suchith and Yash on 2026-12-01, from Nishita's brief to Suchith. **What:** the Trends screen leads with an AI summary of the period, then "What went well", "What might need a change" (with one Suggestion that opens the routine for the owner) and a time-of-day view, in plain words instead of counts (R8.14 to R8.21). Declined tasks read as the person's choices. A tip followed by a calmer moment reads as seen together, never as "worked". No cause or condition names, such as "sundowning". **Patterns (option A, Suchith, 2026-12-02):** the AI finds its own patterns in the period's entries, with no fixed list of pattern types, and the server checks each one against the data (at least 3 matching entries) before it is shown (R8.22 to R8.26, drafts for Nishita). Each inference is shown in the section it belongs to, after a check that it fits there (R8.27, Suchith, 2026-12-02). **All or nothing (Suchith, 2026-12-02):** with AI on, all four sections are written by AI in warm, plain words, with at most one repair call for the parts that failed, and otherwise all four show fixed sentences, never a mix (R8.19, R8.28). **Provider:** OD-43 kept (OpenAI `gpt-6-luna`). Kiro, Kiro CLI on the server, Amazon Ergo and a self-hosted model were looked at and not chosen. **When:** built in tasks 5.2 and 5.3 before J1, which changes OD-43's "stretch after J1" for this use. **Data, still open (Yash and Nishita):** option A, structured entries only, no notes (the default in R8.20); option B, task notes too, after the opt-in, with the consent text saying notes go to OpenAI. **Still for Nishita:** the criteria wording, the section titles, the fixed sentences used without AI, the time-of-day boundaries, and a sample of AI output before it ships. Record: `docs/decisions/progress-screens-highlights-and-ai-slot.md`. | Decided (Nishita approves wording) |

### 10.1 Candidate knowledge-library sources (unverified; for Nishita's review)

These are starting points found by web search on 2026-11-18. None is approved. For each one, Nishita (or a practitioner she names) confirms accuracy, currency, applicability to a US/family-caregiver setting, and the publisher's terms of use. The library stores a link, a short paraphrased summary, and limitations. It does not copy publisher text.

| # | Publisher and resource | Likely use in the MVP | Notes to check |
|---|---|---|---|
| 1 | National Institute on Aging, "Alzheimer's Caregiving: Managing Personality and Behavior Changes" (listed in RD Appendix A) | Behavior changes, calm responses | Already named in the R&D document |
| 2 | Alzheimer's Association, "Communication" (RD Appendix A) | Communicating respectfully | Already named in the R&D document |
| 3 | Alzheimer's Association, "Early-Stage Alzheimer's & Dementia Caregiving" (RD Appendix A) | Preserving independence, choices | Already named in the R&D document |
| 4 | Alzheimer's Association, Wandering: https://www.alz.org/help-support/caregiving/stages-behaviors/wandering | Outing and exit-seeking scenario, safety planning | New candidate. Check for medical-alert and safety content |
| 5 | Alzheimer's Association, Activities: https://www.alz.org/help-support/caregiving/daily-care/activities | Meaningful activity, purpose, errands | New candidate |
| 6 | Alzheimer's Association, Bathing: https://www.alz.org/help-support/caregiving/daily-care/bathing | Declined or missed bathing scenario | New candidate. Contains physical-safety advice, so keep to general points |
| 7 | Alzheimer's Association, Sundowning and sleep: https://www.alz.org/help-support/caregiving/stages-behaviors/sleep-issues-sundowning | Time-of-day planning, late-day changes | New candidate |
| 8 | Alzheimer's Society (UK), "Dementia, sensory impairment and communicating": https://www.alzheimers.org.uk/about-dementia/stages-and-symptoms/dementia-symptoms/communicating-dementia-sensory-impairment | Hearing-loss communication tips for the demo person | New candidate. UK publisher, so confirm that advice fits a US setting |
| 9 | Alzheimer's Society (UK), "Communicating" factsheet 500: https://www.alzheimers.org.uk/sites/default/files/2019-09/500lp-communicating-190521.pdf | Person-centered communication | New candidate. Dated 2019, so check currency |
| 10 | WHO iSupport programme for carers: https://www.who.int/teams/mental-health-and-substance-use/treatment-care/isupport | Onboarding content design, caregiver wellbeing | New candidate. International caregiver training, with five modules including "dealing with changing behaviour" |
| 11 | NICE guideline NG97, "Dementia: assessment, management and support": https://www.nice.org.uk/guidance/ng97 | Evidence boundary, person-centered principles, non-drug first approaches | New candidate. Clinician-facing and UK-specific, so use only for high-level principles and for citing limits |

Not for care guidance: the two Apple HealthKit pages in RD Appendix A are technical references for the future wearable work only.

Library entry count: at least 8 entries are needed. Candidates 4 to 9 cover both OD-2 scenarios, 1 to 3 and 10 to 11 give general framing. This list may shrink after review.

### Known gaps in the source document (not invented here)
- Retention periods, export and deletion for real users are only named as principles.
- No quantitative targets for usability, accessibility or performance. Section 7 targets are our assumptions.
- No list of approved knowledge sources beyond five public links "to review during PRD".
- The Consensus.app literature scan is unverified (RD Appendix A). No claim of clinical effectiveness may be made.
- No definition of "red flag" thresholds beyond examples in RD §9.2. The MVP uses keyword and record-based prompts only (R7.9), to be approved by Nishita.

---

## 11. Review checklist and next steps

- [ ] Nishita: psychological framing, caregiver language, four-checks wording, disclaimer text, escalation wording, progress indicators, scenarios, library entries.
- [ ] Yash: R2 authorization, R7 retrieval and audit, NFR-6, NFR-9 feasibility.
- [ ] Suchith: mobile flows, NFR-1 to NFR-4, accessibility section.
- [x] Team: answer OD-1 to OD-16 (done 2026-11-18 and 2026-11-19).
- [ ] Team: confirm P0 scope fits the remaining hackathon window.
- [x] Team: decide OD-17 (Frankenstein, 2026-11-19). [ ] Write the Stage One theme-fit paragraph.
- [ ] Team: decide OD-18 (OSI license, public date, pre-publication checklist).
- [x] Nishita: decide OD-19 (keep the full document private, publish a summary). [ ] Write the summary.
- [x] Team: OD-20. Yash accepted as Representative (2026-11-21). All three members have their Kiro credits (confirmed by Yash 2026-11-21). [ ] Each member confirms eligibility.
- [x] Team: start the Kiro usage log in the repo (HC-7). Log: `docs/kiro-usage-log.md`; steering rule: `.kiro/steering/kiro-usage-log.md`.
- [x] Nishita: review scope Cut 3 and Cut 4 in OD-35 (approved 2026-11-25). [x] The "choices offered" tile was removed (design OI-14 closed, 2026-11-25).

After approval, proposed next steps (not started):
1. Add steering files in `.kiro/steering/`: product safety rules, terminology, tech stack and conventions.
2. Write `design.md` (architecture, data model, authorization model, retrieval and audit design).
3. Write `tasks.md` as small, test-linked tasks, executed one at a time.
