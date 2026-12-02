# Nishita's answers in one place (2026-11-29)

**For Yash and Suchith.** This file collects every product answer Nishita gave in her Kiro sessions from Nov 25 to Nov 28, so you do not need to ask again. Each topic gives the answer first, then the file that has the details. If this file and `requirements.md` disagree, this file holds Nishita's latest answer (except where the newer answers below differ), and `requirements.md` still needs updating (Yash).

**Newer answers (2026-11-29, Nishita with Yash, OD-44).** Where they differ, these replace this file. Details are in `docs/decisions/od-44-caregiver-workflow.md` (#103).
- Section 2, the "Handoff" tour card: new wording, "At the end of a shift, the handoff shows what you recorded. Choose which unfinished tasks go to the next caregiver, add a note if you like, and sign with your initials."
- Section 2, the "A hard moment?" tour card: it now introduces "Log a moment" instead of the behavior bar. Wording still open.
- Section 6, the demo handoff: no longer kept as it is. It is reshaped into the new handoff (summary from the records, a carry choice per task, one note, Ruth's initials).
- Sections 7 and 8, the behavior bar and "What's happening?": replaced by one "Log a moment" button. The bar's buttons move inside it. The lookup table and the rule of at least 3 positive buttons still apply.
- Section 12, timing: the rest of the old P0 stays due Nov 30, and the OD-44 work is due Dec 1. Yash takes some screens off Suchith.

Status words: **Approved** (Nishita chose it), **Open** (still waiting on someone, who is named), **Proposal** (Kiro's text that she has not approved).

This pull request also brings in three branches that were pushed but never merged: `plan-edit-rights.md`, `ai-uses.md` and the persona pack (`docs/review/persona-pack-draft.md`, v3). The branch `chore/content-7-2-to-7-4` is out of date. Everything in it was answered again later (see `blockers-answers-2026-11-28.md`), so close it without merging.

---

## 1. What the app is for

- **Approved.** Built for family caregivers first. It helps them feel organized so they can spend quality time with the person, instead of being stressed about everything that needs doing and not knowing where to begin. It is not just a task list. It aims to improve daily life for both people, or at least not make it worse (OD-38, `caregiver-first-and-quality-of-life.md`).
- **Approved.** No outcome claims anywhere. "Designed to support", never "reduces burden" or "improves outcomes".
- **Approved.** Evidence rule: a feature needs empirical evidence. Where there is none, it is labeled "values, untested" and never called evidence-based. **Open (Nishita):** Q9, risk-based (A) or strict (B), is not answered yet.

## 2. Onboarding (task 1.7)

**Structure (approved).** Two steps. Every new caregiver does them once before first use, and can replay them from the menu.
- Step 1, "Your role": the Stage 1 paragraph, then Understand change and Support a choice.
- Step 2, "How to use Resilience": Notice context, Coordinate care, then the tour.
- Each step shows "Step 1 of 2" or "Step 2 of 2".

**Stage 1 paragraph (approved, Nishita's wording, 2026-11-26).** It is information, not motivation, and has no slogans.
> Caring for someone can feel like a big task with no clear idea where to start. Resilience is here to share the load and assist you, so you can feel steadier. The tasks matter, and so do you, and so do the quiet moments you share with the person you care for. We hope this makes a little more room for them.

**Section texts.** The exact text is in `blockers-answers-2026-11-28.md`.
- "Understand change": **approved**.
- "Support a choice": **approved**.
- "Notice context" and "Coordinate care": **content approved, delivery changed.**
  - Nishita finds a full page of text too much.
  - Show the content in short pop-up chunks, one at a time, with Back and Next, so a caregiver can go back and re-read.
  - Number the chunks, for example "2.1 of 2.5".
  - Kiro's proposed split into 2.1 to 2.5 is in `blockers-answers-2026-11-28.md`.
  - **Open (Suchith):** say whether this is cheap with the current step-2 screen. The four saved parts and the database stay the same.

**Tour cards.**
- "Today" stays as it is (**approved**): "Tap a task. Choose what happened. If it was done, choose how much help it took. Support level is not a grade."
- "Handoff" (**approved**, Nishita's wording): "At the end of a shift, you can add notes on anything you'd like the next caregiver to know before their shift, such as tasks left to do, incidents, changes and good moments."
- "Little i buttons" (**approved**): "Tap an i to see what it is for. You can replay this tour from the menu."
- "A hard moment?" is **open (Nishita)**. She asked what the card is. Kiro explained that it introduces the behavior bar. A tap saves the moment, and a concern button also opens the short guide (safety check, four checks, up to 3 tips). She has not chosen the wording yet. Proposal: "Tap a button on the bar at the bottom. It saves the moment. For a hard moment, it opens a short guide. You can finish the note later."
- "Start with step 1." line: Kiro advised leaving it out, because the app already makes people do step 1 first. Treat it as not added.

## 3. Info points and the join screen

- **Approved.** Info points open on tap, or on Enter or Space from the keyboard. They never open on hover or on focus alone (R17.5 on #74).
- **Approved.** The join screen shows i buttons beside "care circle", "Your role", what you write, and the invite link. The circle name in the header shows the "care circle" i (R2.10 on #74).
- **Approved.** "Your role" text: "Your role decides what you can see and do in this circle. If it needs to change, the owner can update it."

## 4. Thought for today (task 3.13)

- **Approved.** P0. It shows right before each shift starts. It is kept separate from onboarding.
- **Approved.** It uses only lines from the fixed bank Nishita approved: 56 lines in `thought-bank-draft.md`. It is not live AI.
- **Approved.** Simple positive words. No repeat on a device until every line has been shown. It is dismissed per shift on that device, and it never shows above an urgent notice.
- Three lines are set aside until Nishita writes new wording. They are listed at the end of the bank file. Do not ship them.

## 5. Mascot (P1, first to cut)

- **Approved.** The art is Nishita's pumpkin, made with Google Imagen 3 in Gemini from her own specification. Use `docs/decisions/assets/mascot/pumpkin.png` only. The night view is the same file, dimmed in CSS. The brief and her prompt are in `mascot-brief.md`.
- **Approved.** It sits beside text the app says to the caregiver: the thought for today, trends and progress notes, info points, onboarding text, tips, the four checks, empty states, and the top of the "Support for you" card, away from the crisis numbers.
- **Approved (2026-11-28).** It may also appear beside medication text and declined tasks.
- **Approved.** Never on the urgent notice, the "Is anyone in danger?" step, crisis numbers, or any screen shown to the person, such as "Who is with me next".
- **Approved.**
  - It is still and never reacts: the same calm smile every time.
  - No animation, streaks or nagging.
  - A "Show the mascot" switch hides it.
  - It is decorative only, with no alt text.

## 6. The demo person (persona pack v3, task 7.1)

**Approved.** All fictional. The full pack is `docs/review/persona-pack-draft.md`, and Yash has already seeded most of it.

**People.**
- Hal Brennan, 79, a retired bus driver.
- Owner: Maria, his daughter.
- Caregiver A: Ruth, his wife, 77. She covers daytimes and rests after lunch.
- Caregiver B: Noah, his grandson, 24. He covers evenings.
- Professional helper: Denise, a part-time aide.
- Clinician: Dr. Patel.

**Routine and display.**
- All times are shown in 12-hour format.
- The 6:15 PM activity is "Photos and favorite movies", not "songs and coins".
- The bath stays at 4:30 PM. The errand is a walk to the corner store for his newspaper at noon.

**Week and demo moments.**
- The week runs hard, hard, neutral, better, better, better.
- The two live demo moments are 12:15 PM, the newspaper outing in the heat, and 4:35 PM, the bath.

**Handoff and card.**
- The handoff (Ruth to Noah, section 7) is **kept as it is**.
- "Who is with me next" card: "Noah, your grandson. He is coming at 7 tonight. He'll be spending some time with you tonight."

**Consent at setup.** Explained to Nishita on 2026-11-27:
- Care coordination: on.
- Personalized guidance (confirmed profile fields only): on.
- AI assistance: off.

## 7. Behavior bar and intake

**Bar lookup table (task 7.2, approved).**

| Intake situation | Bar button | Reason shown to the owner |
|---|---|---|
| Asks the same question again and again | Repeated questions | Suggested because you told us the same questions come up again and again |
| Bath or shower time is hard | Distress during hygiene | Suggested because you told us bath time is hard |
| Gets restless or upset late in the day | Sleep or late-day changes | Suggested because you told us late afternoons and evenings are hard |
| Wants to go out, sometimes at risky times | Wandering or exit-seeking | Suggested because you told us they want to go out at risky times |
| Hard to hear or understand each other | Communication frustration | Suggested because you told us it is hard to hear each other |
| Trouble sleeping or up at night | Sleep or late-day changes | Suggested because you told us sleep is hard |
| Skips meals or eats differently | Changes around meals or activities | Suggested because you told us meals can be hard |
| Taking medication is hard | Medication declined | Suggested because you told us medication time can be hard |
| Upset by new people or changes in who is there | Communication frustration | Suggested because you told us new people or changes in who is there can be hard |
| Getting dressed is hard | Distress during hygiene | Suggested because you told us getting dressed is hard |

**Bar rules and labels.**
- **Approved.** At least 3 positive buttons on the bar.
- **Approved.** Tag names: "Medication declined" (never "refused"), "Felt close", "Shared a laugh".
- **Approved.** "What got in the way?" choices: Tired · In pain or uncomfortable · Did not want to right now · The steps were hard to follow · Too noisy or busy · Something else.

**Incidents.**
- **Nishita's intent.** A caregiver can quickly log any hard moment, not only a behavior, and fill in the ABC details at the end of the shift. In an emergency, the details come later in notes or updates.
- This is the bar tap plus "just log it" and the "to finish" list (R14.4, R14.10).

## 8. Red flags and guidance

**Approved rules and texts.**
- **Approved.** Urgent notice, two lines:
  - "In danger or badly hurt? Call 911 now."
  - "Sudden change, a fall, new confusion, wandering off, or a medication worry? Call the person's clinician right away."
- **Approved.** The built-in word lists in `BUILT_IN_KEYWORD_RULES`, plus the phrases in `oi-1-red-flag-decisions-2026-11-28.md`. A false alarm is safer than a missed one.
- **Approved, and Nishita wants more.** Widen every list further, because caregivers say things in their own words. Kiro's proposed additions are in `blockers-answers-2026-11-28.md`. **Open (Nishita):** approve those proposals.
- **Approved.** New record rule, Nishita's idea: if a task that usually needed independent or verbal-cue support on most recorded days in the last 7 needs hands-on help today, treat it as a sudden change.
- **Approved.** The no-match text stays: "No approved guidance matches this situation yet. Safety and escalation information is below."

**Open items.**
- **Open (Yash).** When nothing matches, Nishita wants to add a choice: show the closest existing situations ("Is it one of these?") and a "None of these" button. The 4.4 scenario picker could appear under the fallback text.
- **Open (Yash and Nishita).** Record flag: the in-person decision of 2026-11-28 (part A of the OI-1 file) and her form answer about incident logging may say different things. Kiro reads them as agreeing, because a moment saved with "just log it" is still an observation. Confirm together.

**Library.**
- **Approved.** 9 entries in `content/library/library.json` (#94).
- Sources: Alzheimer's Association pages on bathing, wandering, sleep and sundowning, and repetition.
- Cards: Wants to go out, A declined task, Restless late in the day, Asks the same question again, and No approved ideas.

**Other approved texts.** These were approved on 2026-11-25 and are listed in `approved-wording-2026-11-25.md`:
- the disclaimer
- the trend note
- "Things to check" / "Things I checked"
- the helper line
- "Not every idea works. That does not mean you did something wrong."

## 9. Progress and trends

- **Approved.** A trend needs at least 3 entries in each period. Below that: "Not enough entries to show a trend".
- **Approved.** Support level is per task and is not a grade. There is no single overall score and no "choices offered" tile.

## 10. Who can do what

**Approved (2026-11-27 and 2026-11-28), in `plan-edit-rights.md`, proposed OD-42.**
- **Owner:** makes and changes the tasks in the plan.
- **App:** later only suggests tasks. The owner approves or changes each one.
- **Family caregivers and the aide:** can only suggest a change, unless the owner turns on "Can edit the plan" for them.
- **Recording a task during a shift:** does not change. Everyone can still do it.

What this changes:
- This permission **replaces OD-33's 24-hour fallback**.
- `save_routine_template()` still lets any family caregiver edit the plan. Yash needs to change it.

**Owner sign-up (OD-40, approved 2026-11-27).**
- A new owner can sign up and create a care circle.
- "Invite-only" applies to the other caregivers, whom the owner adds with the one-time link.

## 11. AI in the app

- **Contest rule.** The contest does not require AI inside the app. It requires that the app is built with Kiro (official rules, "What to Create", checked 2026-11-28).
- **Approved.** Three planned uses, in `ai-uses.md`:
  - helping with the trends and progress dashboard
  - suggestions while planning tasks and schedules
  - a weekly summary of the week's records, with suggestions and notable changes
- **Approved.** The label, Nishita's wording, shows with every AI-written summary or suggestion: "This is suggestive and AI generated, not medical advice"
- **Approved.** The weekly summary is a stretch item for the demo:
  - It comes only after J1 passes, and only if Yash agrees it fits before Dec 4.
  - AI writes the words. The numbers stay rule-based.
  - If AI is off or fails, the card shows the plain trends.
  - Before it ships, the provider is chosen, its terms are checked, AI assistance is turned on for the demo circle, and Nishita approves a sample.
- The other two uses stay P1.

## 12. Planning and how Nishita reviews

- **Approved.** All the rest of P0 (intake, behavior-bar screens, clinician items) by **Nov 30**, not Dec 1 to 3. This is already in `docs/strategy/j1-plan.md`.
- **Approved.** Extra cuts, used only if behind: guidance from the card picker only (typed text later), and fewer progress tiles at first.
- **Approved (OD-37).** Nishita approves by **seeing results**: screenshots, a preview link, or a click-to-select form with Keep, Change and Drop. She does not read diffs or long text. When she marks "Change" with no wording, ask her for the wording rather than guessing.
- **Done.** PR #7 test on Nishita's Mac (2026-11-26): `npm install` set the hook, a clean commit passed, a fake token was blocked, and 19 of 19 hook tests passed.

## 13. Earlier decisions (still in force)

- **Category:** Frankenstein. A second app only if time allows.
- **Look and feel:**
  - Palette D, "Soft lavender".
  - Night view follows the phone's setting, with a manual switch.
- **Behavior method:**
  - The four checks replace SEAT. They are labeled untested and always shown with the clinician reminder.
  - OD-21 evidence: Nishita leads a second research pass.
- **Hosting:** Netlify Personal plus Supabase Pro, about $11 each a month (OD-34).
- **License:** decide later, before the repo is public (OD-18).
- **Check-in and "Support for you" card:** Nishita wants both in the first build. A clinician must review the wording, and she must approve the helpline and 988 sources first. If not done by Dec 1, both are cut from the first build.
- **Later list:**
  - a design for older caregivers (larger text, a simpler flow)
  - the newborn and new-mother version

## 14. Still open for Nishita

1. The "A hard moment?" tour card wording (section 2).
2. The wider red-flag word lists (section 8).
3. Wording for the three set-aside thought lines (optional).
4. Q9 evidence rule, and the OD-21 research pass.
5. Clinician review, and the helpline and 988 sources (section 13).
6. License vote, the theme-fit paragraph and the feature description (Yash's draft in `submission-feature-description-and-theme-fit.md`).
7. By Dec 1: the team ownership agreement. (Everyone already has their Kiro credits, confirmed 2026-11-21.)
