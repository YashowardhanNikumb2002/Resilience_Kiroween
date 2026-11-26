# Caregiver-first, and protecting quality of life: review of the design

**For:** Nishita, Yash, Suchith. **Date:** 2026-11-25. **Status:** approved by Nishita on 2026-11-25. The spec edits are drafted in this pull request for Yash and Suchith to review. Scope changes, such as the caregiver check-in, are Yash's call (OD-35). `tasks.md` is not edited here. See section 8.

## 1. The aim (Nishita, 2026-11-25)
Resilience is built for family caregivers first. It should help them give better care and feel less alone and overwhelmed. For both the caregiver and the person receiving care, the aim is to improve daily life, or at least not harm it: daily comfort, relationships, less friction, understanding, better ways of handling hard moments, and room for good memories. Sometimes there is no cure, and the best care includes cherishing the time left. Understanding what is happening and having less friction are how the app can make that time easier. The Good moments list is a record to look back on.

**What we do not claim.** We have not tested whether Resilience improves anyone's quality of life or reduces burnout. We say "designed to help". A pilot comes later.

## 2. What the evidence supports (from Suchith's review V2)
- Caregiver confidence, self-efficacy and distress improve more consistently than the person's behavior. Effects are small. Caregiver strain often does not change.
- Digital programs alone have small effects. Human support goes with better results.
- Music, activities and reminiscence at home have not reliably changed behavior or quality of life. One review found joint reminiscence sessions may slightly raise caregiver anxiety.
- Use of apps is low (about 4 sessions in 3 months in the closest trial).

What this means for us:
1. Aim the claim at the caregiver's preparedness, not at the person's behavior.
2. Measure confidence first, strain second.
3. Treat "good moments" as a **record to notice and cherish**, not as therapy. Add no reminiscence or music "sessions".
4. Keep every step short.

## 3. Audit: which features help, which could hurt
Size: S = hours, M = about a day. Yash and Suchith judge the real size.

| Feature | Helps | Could hurt | Proposed change | Size |
|---|---|---|---|---|
| Behavior bar | Help in the moment | Seed tags are 8 concern and 2 positive, so the bar frames the person as a list of problems | Default bar of 5 concern and 3 positive. Raise the minimum positive buttons from 2 to 3 (R14.1). Add the tags "Shared a laugh" and "Felt close" | S |
| Positive tap | Saves a moment | Currently only an optional "What helped?" note (R14.11) | Label it "Good moment". Keep a simple "Good moments" list. Text only in P0 (no photos, for privacy) | S |
| Handoff | Less to remember | The carried-over list can feel like a debt | Show "Good moments today" **first**, then carried-over items | S |
| Daily plan | Routine | A checklist can feel like grading a day | One line on the day screen: "A day with fewer tasks done can still be a good day." Allow "moments" (for example, "listen to old songs together") that carry no status pressure | S to M |
| ABC record | Shared facts | One more form after a hard moment | Already has "just log it" and pre-fill. Keep fields optional. Aim to finish in under a minute (R6.2) | None |
| Tips ("right now") | Calm, sourced ideas | A tip that fails may feel like a personal failure | Add: "Not every idea works. That does not mean you did something wrong." Add "Not sure" to "Did it help?" | S |
| Progress trends | Shows what is changing | "More support used this week" could sting every day | Caregiver opens Progress when ready. Lead with good moments and what helped. Keep honest labels. The urgent notice still comes first when a rule matches | S |
| Intake | Personalization | A long first step when use is low | Keep everything in P0, but split it into **Essentials** (name, what matters, routine, hearing and vision, known stressors) and **Later**. The app works after Essentials | M |
| Required onboarding | Preparedness | Friction at a hard time | Keep at about 5 minutes and resumable. The urgent notice stays reachable at all times | S |
| Prepare for the next caregiver | Gentler handoffs | Untested | Keep in P1, labeled a hypothesis | None |
| Night view | Comfort for night shifts | Readability for older caregivers is untested | Keep. Test once with an older caregiver | None |
| Forum preview | Peer support | Noise, and little value in a read-only preview | Keep it as the first cut | None |
| Notifications | None built | None | Keep none. Fewer interruptions | None |

## 4. New items (the four edits Nishita approved, plus one)
**A. Mission line** (README and case study intro):
> Resilience is built for family caregivers. It helps them feel prepared, record what happens, and hand the day to the next person without losing anything, so the person they care for gets steadier, kinder care and the time together has room for comfort and good moments. We have not tested whether it improves anyone's quality of life.

**B. Caregiver check-in** (move a small version of R8.10 into P0). Two taps, at shift end, skippable, private to the caregiver:
- "How prepared do you feel today?" Not yet / A little / Mostly / Very
- "How stretched do you feel?" Not much / Some / A lot / Too much
- Footer: "Only you can see this. You can skip it."

Lead with confidence. Do not label anyone "burned out". Design note: the table is readable only by its author, not by the owner or anyone else.

**C. "Support for you" card**, shown on the check-in result and in the menu:
> You are doing something hard. Alzheimer's Association Helpline, 24/7: 800.272.3900. If you are in crisis, call or text 988.

Sources: alz.org lists the helpline. 988lifeline.org describes a free, confidential 24/7 service. Nishita approves both as library entries (OD-9). If someone picks "Too much", show the card straight away. This is a safety message and a clinician should review the wording.

**D. Pitch language:** nothing to remember at handoff, calm sourced help in the moment, a gentle introduction to the next caregiver (the last is a hypothesis).

**E. Story:** kept privately outside the repository.

## 5. Priority if time is short
1. More positive buttons and the "Good moment" list (cheap, matches the aim).
2. Good moments first in the handoff.
3. The two kind lines (tips and day screen).
4. The "Support for you" card.
5. The caregiver check-in.
6. Essentials-first intake.

## 6. Do not add
- Reminiscence or music "sessions", photo memory books, or any claim that activities reduce agitation at home.
- A burnout score or a label for the caregiver.
- Any claim that the app reduces strain or improves quality of life.

## 7. Open questions
- Who reads the wording of the check-in and the "Support for you" card for safety? A clinician should.
- Is the check-in P0 or P1? It is Yash's scope call (OD-35).
- Does "Good moment" carry a photo later? That needs consent rules first.

## 8. Task impact (for Yash and Suchith; `tasks.md` is not edited here)
| Task | Change |
|---|---|
| 2.3 Today and Tasks screens (Suchith) | Show the day line (R4.16) |
| 2.4 Intake (Yash, Suchith, Nishita) | Essentials and Later steps (R15.7). Function `intake_essentials_done()` |
| 3.1 Observation and bar tables (Yash) | Two new positive tags, default bar of five concern and three positive, view `good_moments_v`, and table `caregiver_checkins` with own-only access if the check-in is in scope |
| 3.2 Bar functions (Yash) | `save_bar_buttons()` requires at least three positive buttons |
| 3.3 Bar and "right now" screen (Suchith) | Default bar, "not sure" option, the kind line, Good moment tap and list |
| 3.6 and 3.7 Shifts and handoffs | "Good moments today" before carried-over items (R5.15) |
| 2.6 and 3.8 Security-rule tests (Yash) | If the check-in is in scope: another role reading `caregiver_checkins` gets no rows |
| 5.2 Progress screens (Suchith) | Opens on request and leads with good moments |
| New, if in scope (Suchith) | CaregiverCheckIn and SupportForYouCard, about half a day (my guess) |
| `src/content/standard-texts.ts` (Nishita, Yash) | New texts: kind line, day line, check-in questions and options, support card. Nishita approves the wording |
| Group 7, content (Nishita) | Approve the alz.org helpline and 988 as library entries. A clinician reviews the check-in and card wording |
