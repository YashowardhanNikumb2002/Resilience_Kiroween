# OD-46: only the owner fills in the intake

Decided by Yash, Nishita and Suchith on 2026-12-01. Recorded by Yash with Kiro.

## Decision

Only the care-circle owner fills in, sends and reads the intake (R15). A family caregiver and a professional helper cannot open it, save a section, send it or read the answers. The owner still reviews and confirms the drafts it makes, as before.

## Why

- R15 is written for the owner ("As an owner, I want to answer a short intake once").
- OD-44 put the intake in the owner's first-time setup (R15.8). A joining caregiver's onboarding holds only their role, how to use the app and their own availability (R15.9).
- The earlier family access was never decided. It came from the design's access table (2026-11-21), and task 2.4 built the database from that table. Suchith asked about it in #121.

## What changes

- `requirements.md`: a new Intake row in the permission matrix (section 1.6), a new R15.10, and the OD-46 row.
- `design.md`: the Intake row of the access table and the `intake_forms` paragraph.
- `tasks.md`: notes on 2.4 and 2.9.
- The screens, the API routes and the database are changed in #121 (Suchith): migration `20261201079000_intake_owner_only.sql`, with `intake.test.ts` and `matrix.test.ts` updated.
- On the #113 and #121 branches, R15.2 has a sentence saying details a family caregiver sends stay drafts until the owner confirms them. That sentence goes when those branches meet this change.

## What does not change

- A family caregiver can still view and edit the person's profile, with versioned changes (section 1.6). After the intake, profile details are changed on the profile screen.
- Each caregiver still enters their own availability and limits (R15.9, task 1.12).
- Drafts from the intake stay unused for guidance until the owner confirms them (R15.2, R3.8).

## Not part of this decision

Whether step 1 locks when it is sent or after the owner confirms, and how the situations checklist is changed after step 1, are still open on #121.
