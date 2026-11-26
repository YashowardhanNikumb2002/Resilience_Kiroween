# Proposed simpler wording (for Nishita)

These are proposals only. `src/content/standard-texts.ts` is unchanged and every text there stays a draft until Nishita approves exact wording. This page is separate from `standard-texts-review.md`, because that page is generated and would be overwritten.

Grades use the same Flesch-Kincaid function as `npm run texts:report` (target 8 or lower). It is a rough guide. Texts under 8 words are not graded by the script, so the "short" options below have no grade.

## 1. Guidance disclaimer (`guidanceDisclaimer`)

**Current (grade 9):**
"This is general information to support your own judgment. It is not medical advice and does not diagnose. For sudden changes or safety concerns, contact the person's clinician or emergency services."

**Proposed (grade 5.8):**
"This is general information. It is not medical advice and it does not diagnose. Use it to help you decide. If something changes fast, or you feel the person is not safe, call their clinician or emergency services."

**Kept:** general information, not medical advice, does not diagnose, you decide, clinician or emergency services for sudden change or safety.
**Changed:** "sudden changes" became "something changes fast". "Safety concerns" became "you feel the person is not safe". "Contact" became "call". "Their clinician" replaces "the person's clinician". This changes the requirement section 8.1 wording, so it needs Nishita's approval and a matching update in the requirements.
**Option with smaller change (grade 8.2):** "This is general information to help you decide. It is not medical advice. It does not diagnose. If something changes suddenly, or you are worried about safety, call the person's clinician or emergency services."

## 2. Escalation notice (`escalationNotice`)

**Current (grade 16.5):**
"Sudden change, possible injury, medication concern or immediate danger: contact the clinician or emergency services now."

**Proposed (grade 7.7):**
"Call the clinician or emergency services now. Do this if there is a sudden change, a fall or injury, a worry about medicine, or danger."

**Kept:** the same four red flags (sudden change, injury, medication concern, danger). Clinician or emergency contact comes first, before the reasons.
**Gained:** "fall" is named, which the safety rules list as a red flag.
**Changed:** "possible injury" became "a fall or injury" (the word "possible" is dropped). "Medication concern" became "a worry about medicine". "Immediate danger" became "danger" (the word "immediate" is dropped, and "now" in the first sentence covers urgency). "Contact" became "call".
**Not covered, same as the current text:** new confusion and unsafe exit, which product-safety lists as red flags. Nishita may want to add them. Adding them raises the grade.
**Option closer to the original (grade 12.6):** "Call the clinician or emergency services now if you see a sudden change, a fall or injury, a worry about medicine, or danger right now."

## 3. Support level help: verbal cue or reassurance (`supportLevelHelp.verbal_cue_or_reassurance`)

**Current (grade 12.6):** "Needed spoken guidance, a reminder, or supportive conversation."

**Proposed (grade 3.1):** "Needed words, a reminder, or kind talk to get started or keep going."

**Kept:** spoken help, reminders, reassurance.
**Changed:** "guidance" became "words". "Supportive conversation" became "kind talk". Added "to get started or keep going", which says what the help was for and was not in the original.
**Shorter option (not graded, 6 words):** "Needed a reminder or kind words."

## 4. Support level help: visual cue or setup (`supportLevelHelp.visual_cue_or_setup`)

**Current (grade 9.7):** "Needed objects arranged, a demonstration, or visual guidance."

**Proposed (grade 1.9):** "Needed things set out, or someone to show how to do it."

**Kept:** setup of objects and showing how.
**Lost:** the separate word "visual", and "demonstration" and "visual guidance" merge into "show how". A caregiver who points to a picture or card may not read that as "show how". Nishita may prefer: "Needed things set out, or a picture or a demonstration to follow." (not graded here).

## Review notes

- All four proposals avoid "patient", diagnosis language, and blame, per `terminology-and-copy.md` and `product-safety.md`.
- Grades from this function are estimates. A reading check with real caregivers is a better test than the score.
- If Nishita approves, Suchith or Yash updates `src/content/standard-texts.ts`, sets the status to approved, and re-runs `npm run texts:report -- --write`.
