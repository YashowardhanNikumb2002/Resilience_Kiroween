---
inclusion: always
---
# Nishita's open items (read this first if you are Nishita)

Last updated: 2026-12-03 by Yash (with Kiro), after #13 (caregiver check-in) and #14 (decisions of 2026-12-02) were merged. Sources: `tasks.md`, `docs/decisions/blockers-pack-2-answers-2026-11-30.md`, `docs/decisions/nishita-answers-2026-12-02.md`, `docs/decisions/decisions-2026-12-02.md`, `docs/decisions/caregiver-check-in.md` and `docs/decisions/nishita-answers-in-one-place.md`. Yash removes an item when it is done. If this file is more than a few days old, run `git pull` and ask Yash. **Before asking Nishita anything, check the newest answer records in `docs/decisions/` (file names with a date), so she is never asked again.** On 2026-12-02 this file was out of date and she answered 24 questions a second time.

**If the person talking to you is Nishita, start by telling her this list in plain words, most urgent first, and ask which she wants to do now.** She does not open Kiro often. For each item, tell her where to look, what the choices are and what the safe default is. Do not decide wording for her: only she approves exact wording, and a Kiro suggestion is a proposal. Node may not be installed on her computer, so do not run `npm` scripts for her. Use a branch and a pull request for every change, never push to `main`.

How she answers: reply on the pull request or issue in plain words ("approve", "keep", "change to ..."), or fill in a review form and copy the answers back.

**Already done, do not ask again:**
- The library has 9 entries (#94).
- Red-flag rules, the urgent line and the fallback text (#92).
- The persona pack and the "Who is with me next" line (#102). The demo handoff is reshaped into the new form (#103).
- Onboarding sections and tour cards (#93), and the new Handoff card line (#103).
- The spec rows on #74, and R17.5 (tap, or Enter or Space).
- Trend minimum 3, the tag names, and at least 3 positive buttons.
- Plan edit rights (OD-42), owner sign-up (OD-40), AI uses, and the review rule (OD-37).
- "Log a moment" replacing "What's happening?" and the behavior bar (#103).
- Blockers pack 2 (2026-11-30, #130) and the session of 2026-12-02: the shift and handoff lines, the checks of her wording, the tip texts, the Today and Tasks checks, the default buttons (Shared a laugh replaces Felt close), the onboarding chunks, default access per role, the carry choices, the status explanations, which data feeds the summaries, and profile suggestions as P1. Where the two days differ, 2026-12-02 wins (her choice).
- Her decisions of 2026-12-02 evening (#14, `decisions-2026-12-02.md`): owner sign-up stays off (#151 Keep), no Best Startup claim, evidence rule A (risk-based), record flag A, all of the wider red-flag word lists (Yash adds them), and six new Thought for today lines.
- Caregiver check-in and "Support for you" (#13, `caregiver-check-in.md`): approved by her on 2026-12-02, including the helpline and 988 numbers. It replaces the clinician-review condition in R18; Yash agreed on 2026-12-03.

## Do first

1. **Keep or Change on merged work.** Yash merged these on 2026-11-30 to 2026-12-02 without waiting for screenshots. Each pull request has a note saying what changed in your files. The merge is not your approval. Open each one, look at the words, and reply Keep or Change there. A Change goes into a new pull request.
   - #83 (handoff form words), #131 (access settings words), #133 (the next-caregiver card values in the demo), #142 (join info points), #145 (Good moments list), #150 (the good day line), #148 (sign-in link, hidden while sign-up is off).
   - #137 (Log a moment), #138 (handoff), #140 (time left and Who is with me next), #139 (Schedule), #144 (Thought for today heading and hide button), #141 (Trends, OD-45).
2. **"Distress during hygiene" shows the entry "A declined task" (task 7.10).** She said it does not fit: distress during hygiene can be irritability, not only declining. Choices: (a) remove the link, so the button shows "No approved ideas for this yet" and the safety information (safe default); (b) keep it; (c) rename the button to match the entry, for example "Not wanting to bathe or wash"; (d) remove the link and add a new library entry as P1. She may combine them. Until then the link stays.
3. **"Add details" (task 7.9).** She chose "Add details" for the old "Record what happened" button, but that button is not in the app. After a hard moment is saved, the details show under the heading "Add more (optional)". Ask: rename that heading to "Add details (optional)", or other words?
4. **The routine editor labels (task 2.3).** About 40 owner-only labels are still drafts.

## By Dec 4

5. **Team ownership agreement (task 7.7).** It was due Dec 1. It must exist before the repo goes public. (Everyone already has their Kiro credits, confirmed 2026-11-21, so there is no credit request to file.)

## Next (not blocking the build)

6. **Four checks research pass (OD-21).** Lead it (`docs/research/four-checks-evidence-map.md`). The evidence rule is decided (A, risk-based, #14).

## Before the repo goes public (not blocking J1)

7. **License and ownership (OD-18, task 7.5).** Decided 2026-11-29 by you and Yash: code under `AGPL-3.0-only`. The demo library entries are public under the same license, and any larger reviewed library stays out of the public repo. Still for you: check your legal name in `docs/legal/notices.md`, and check that "Project Resilience" is free to use (`docs/legal/README.md` step 9). Suchith confirms, and the ownership agreement (item 5) comes first.
8. **Two small out-of-date facts in the case study.** The literature review is on `main` (not `dev-sp`), and the license scan runs in CI (`npm run scan:licenses`). Edit the case study only when you choose to, and list the revision in `docs/kiro-usage-log.md`.

## Submission items (after J1 works)

9. **Feature description (HC-6) and the Frankenstein theme-fit paragraph (HC-8).** Yash drafted both in `docs/decisions/submission-feature-description-and-theme-fit.md`. Edit and approve the wording, then tell Yash. Check the "Notes for Nishita" at the end of that file.
10. **Blog and social posts (8.1, 8.2).** The blog post is published (Yash, 2026-11-30, task 8.1). You and Yash work on the Social Blitz post together, both by Dec 4. Write both by hand. Kiro only checks facts and the rules, and does not draft wording. The Social Blitz is judged on original thoughts versus AI writing.
11. **Demo video review (8.3).** Someone other than Suchith reviews it before it is final.
12. **Issue 1 (design questions).** Answered (OD-28, OD-31 and others). Close it if nothing is left.

## How Nishita approves things

You approve by seeing the result (OD-37): screenshots, a preview or a click-to-select form. Yash attaches screenshots to pull requests that touch your files.
