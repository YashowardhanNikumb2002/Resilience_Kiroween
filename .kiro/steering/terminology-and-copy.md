---
inclusion: always
---

# Terminology and user-facing language

Use one term per concept, in code, specs and UI. The glossary is in `.kiro/specs/mvp-requirements/requirements.md`.

## Core terms

| Use | Meaning | Do not use |
|---|---|---|
| care circle | The people authorized to see one person's record | team, group, family account |
| person receiving care (UI: preferred name) | The person with Alzheimer's | patient (in UI), subject, client, the elderly |
| caregiver | Family or professional helper | user (in UI copy) |
| task status | completed, offered, declined, postponed, not attempted, needs follow-up | outcome, result |
| support level | independent, verbal cue or reassurance, visual cue or setup, partial physical assistance, full assistance | independence score, ADL level, stage |
| Recorded / Pattern noticed / Suggestion | The three information labels | insight, AI says, finding |
| clinician instruction | Entered from a clinician or care team | doctor's orders (as AI output), prescription |
| approved source | A reviewed knowledge-library entry | reference, article |
| handoff | End-of-shift summary that carries unfinished work and new information to whoever works next | report, shift note |
| trend label | "More independence this week", "About the same as last week", "More support used this week" (a change under 10 percentage points reads "about the same") | better, worse, declining, improving, harder |
| carried over | An unfinished item from the last shift that stays open until someone completes or closes it | overdue, missed, failed |

`patient` is acceptable in code identifiers and database names. It is not used in user-facing text. Use the person's preferred name.

## Writing rules for UI text

- Plain language, about 8th-grade reading level or lower. Short sentences. One main action per screen in the guidance flow.
- Describe what was seen or heard. Avoid labels such as "noncompliant", "refused" (as a judgment), "stubborn", "manipulative", "agitated patient", "wandering patient".
- Do not infantilize. No "good job", "cute", or baby talk.
- Neutral wording for higher support needs. Not "worse", "decline", "failed".
- Errors say what happened and what to do next. They do not blame the user.
- Do not use "diagnosis", "symptom of", "caused by", "proves", "will work". Use "may", "some caregivers find", "observed together".
- Do not show third-party trademarks (for example CentralReach) in the UI or demo.

## Standard texts

Keep exact wording in one shared constants file once code exists. Nishita approves the final wording.

- Guidance disclaimer (approved 2026-11-25): "This is general information only, not medical advice or diagnoses. You make the care decisions. In an emergency, call 911."
- Demo banner: "Fictional demo data. Not medical advice."
- Tags note: "Tags organize notes. They are not diagnoses."
- Trend note (approved 2026-11-25): "Trends are based on what caregivers recorded. They do not diagnose or explain why something changed."
