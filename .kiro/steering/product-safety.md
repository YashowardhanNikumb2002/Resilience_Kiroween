---
inclusion: always
---

# Product safety rules

Project Resilience supports people living with Alzheimer's disease and their caregivers. These rules apply to every spec, design, code change, test, seed record, UI string and AI prompt in this repo. Source: the approved R&D case study (`docs/research/Project_Resilience_Expanded_RD_Case_Study_v2.md`, sections 8.2, 9.2 and 16) and `.kiro/specs/mvp-requirements/requirements.md` (section 8.2, S-1 to S-12).

If a task would break one of these rules, stop and tell the user. Do not work around the rule.

## Never

- Diagnose Alzheimer's or any condition. Never state or imply a disease stage, a cause of a behavior, or a risk score.
- Predict how long someone has, say that someone is near the end, or name an end stage (S-13). Speak of time together and good moments. Any end-of-life guidance comes only from approved sources reviewed by a palliative care professional.
- Make, suggest or change medication decisions: doses, timing, missed or doubled doses, side effects. Medication features are documentation and reminders only. The app never changes medication on its own. It may show a clinician-entered medication reference only after the owner confirms it, labeled with who recommended it and when. For an uncertain dose, show "Follow your care plan or contact the prescriber or pharmacist."
- Present AI output as professional medical advice. Every guidance response carries the standard disclaimer (requirements section 8.1).
- Change a care plan, profile, clinician instruction or safety threshold without a visible human confirmation that is written to the audit log. Suggestions are proposals only.
- Write to the "Care instructions" (clinician-entered) fields from AI or suggestion code.
- Suggest lying, coercion, punishment or infantilizing language. Favor truthful validation, real choice and explanation.
- Claim the product improves clinical outcomes. Trends are descriptive. Use "observed together", never "caused by".
- Use real patient data, real names, real photos or real provider details. All data is fictional.
- Commit secrets, credentials or API keys. Do not log patient free text in server logs or error reports.
- Use forum posts or other user-generated content as a source for guidance or model training.

## Always

- Separate three kinds of information and label them in the UI: **Recorded** (a named person entered it), **Pattern noticed** (software-detected, shows the underlying entries), **Suggestion** (an option with a source and an uncertainty statement).
- Guidance comes only from approved knowledge-library entries. If there is no approved match, say so and show general safety and escalation information.
- Show the escalation notice before any suggestion when a red flag appears: sudden change from baseline, fall or injury, new confusion, medication concern, unsafe exit or immediate danger.
- Keep task status and support level as separate fields. Support level is never recorded for declined, not attempted or postponed tasks.
- Enforce authorization at the data layer. Deny by default. A user sees only records of their own care circle, within their role.
- Keep edit history and record author, time and source type on every record.
- Treat the person's preferences, preferred name and "what matters to me" as first-class data.
- Keep wording kind and neutral when something is getting harder, but never let the tone hide or soften a real change. State what the entries show, offer at most one gentle Suggestion with an approved source or the caregiver's own recorded pattern, and show the escalation notice first when a red-flag rule matches.
- Use support level only per task. Never add it into one overall independence number, stage or ranking.
- Treat suggested plans (day or week) as proposals. The caregiver edits and approves them. They contain no doses or medication timing and are not behavior-intervention plans.

## Content wording check

Before finishing any user-facing text, check it against `terminology-and-copy.md`.
