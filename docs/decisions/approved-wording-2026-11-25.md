# Approved wording and decisions, 2026-11-25

**From:** Nishita, answers to the open-items form. **For:** Yash and Suchith. Only Nishita approves exact wording.

## 1. Approved texts
| Key | Approved text |
|---|---|
| `escalationEmergency` (new key) | In danger or badly hurt? Call 911 now. |
| `escalationUrgent` (new key) | Sudden change, a fall, new confusion, or a medication worry? Call the person's clinician right away. |
| `guidanceDisclaimer` | This is general information only, not medical advice or diagnoses. You make the care decisions. In an emergency, call 911. |
| `trendNote` | Trends are based on what caregivers recorded. They do not diagnose or explain why something changed. |
| `fourChecksHeading` | Things to check |
| `fourChecksSavedLabel` (new key) | Things I checked |
| `fourChecksHelper` (new key) | Ideas that could help. Tick any that fit, or add your own. |

These 11 are approved as written: `demoBanner`, `tagsNote`, `medicationUncertainty`, `generalGuidanceOnly`, `notEnoughEntries`, `notSavedYet`, `judgmentalWordPrompt`, `fourChecksClinicianStep`, `careInstructionsSource`, `carriedOverHeading`, `markReadButton`.

**All 18 standard texts now have approved wording.** (The code has 15 keys today. Splitting `escalationNotice` into two and adding the saved label and helper line makes 18.) The helper line is `fourChecksHelper`: "Ideas that could help. Tick any that fit, or add your own." It is Nishita's wording ("ideas that could help, check ones that fit or fill your own"). Kiro changed three things: capital letters and full stops, "check" to "tick" (so it does not echo the heading "Things to check"), and "fill" to "add". The word "ideas" now carries the caution that the old heading carried in "not a finding". Nishita can revert any of the three.

## 2. What Yash needs to do (`src/content/standard-texts.ts`)
1. Split `escalationNotice` into `escalationEmergency` and `escalationUrgent`. Show both lines together until the red-flag rules (OI-1) say which line a rule shows. Nothing else in `src` uses the old key.
2. Replace the `guidanceDisclaimer` text.
3. Mark all 18 texts above as approved. Add `fourChecksSavedLabel` and `fourChecksHelper`. The old text of `fourChecksHeading` ("Possible causes I checked (not a finding)") is also quoted in `tasks.md` task 3.4. Please update it there.
4. Run `npm run texts:report -- --write` to refresh `docs/review/standard-texts-review.md`. The disclaimer reads at about grade 8 or 9, a little over the target of 8. Nishita chose the words, so this is a note, not a change.
5. Run the format check. Kiro could not run it, because Node is not installed on Nishita's computer. This is why the code was not edited.

## 3. Other decisions recorded
- **Hosting (OD-34):** Nishita accepts about $11 each per month. Yash's branch `chore/od-34-hosting` carries the decision. Not touched here, to avoid a conflict.
- **OD-35 cuts 3 and 4:** approved. The medication reference is read-only in the first build. The night view is added at the Dec 1 checkpoint if the screens are stable.
- **Check-in and "Support for you" (OD-38):** Nishita prefers both in the first build. Yash decides the scope. A clinician must review the wording, and Nishita must approve the helpline and 988 sources, before either ships. Suggested rule: if the review has not happened by the Dec 1 checkpoint, ship the card only.
- **License (OD-18):** decide later, before the repo goes public.

## 4. Still open
- **"Choices offered" (OI-14):** Nishita asked for more information. See Kiro's note to her. Note for Yash: please confirm how the `offered` status is used. If a task the person completes is saved as `completed`, then counting `offered` alone undercounts. That is Kiro's reading of the status list, not a checked fact.
- **OD-21 (four checks):** Nishita did not accept the conditions as written and is leading a second pass of the research. First pass: `docs/research/four-checks-evidence-map.md`. Keep the cautious wording in the build for now.
- **The clinician line with the four checks** (`fourChecksClinicianStep`) stays. It rests on Alzheimer's Association and VA guidance that a sudden change needs a medical check, not on the four checks themselves.
