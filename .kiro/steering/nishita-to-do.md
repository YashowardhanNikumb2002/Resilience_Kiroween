---
inclusion: always
---
# Nishita's open items (read this first if you are Nishita)

Last updated: 2026-11-29 by Yash (with Kiro), after the session with Nishita that produced #102 and #103 (OD-44). Sources: `tasks.md` (7.9 to 7.12), `docs/decisions/od-44-caregiver-workflow.md` and `docs/decisions/nishita-answers-in-one-place.md`. Yash removes an item when it is done. If this file is more than a few days old, run `git pull` and ask Yash.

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

## Do first (due Nov 30, the screens wait on these)

1. **Wording page, the rest (task 7.9).** You answered 72 of 79 lines on 2026-11-29 (`docs/decisions/wording-review-answers-2026-11-29.md`). What is left, in plain words (the record has the details and Kiro's proposals):
   - **Seven lines you asked about.** The end-of-shift link, the "Mark done" button, the button that closes a task you will not do, its reason box, its confirm and cancel buttons, and the message with the word "addendum" (it means a note added to a handoff after it was submitted). Each has a plain description and a proposal.
   - **Six checks of your wording.**
     - The carried-over line, read as "Carried over from {name}, {when}".
     - "Restricted content" as the label of the availability limits box. It may read like a content warning.
     - The tour card says ideas show for "any moments", but only hard moments show ideas.
     - Dropping the "sent for approval" line leaves a helper with no confirmation.
     - Three small grammar fixes ("the owner", "part of a care circle").
     - "Add to profile" help says every note is sent to the owner for approval. That is true only for a helper, and the medication reminder sentence is gone.
   - **Four texts the page did not cover.** The tip flow in Log a moment still has four draft texts ("I tried this", "You tried:", "Record what happened", "What did you see or hear afterwards?"). The third conflicts with your decision that there is no "What happened" wording. They are listed in the record, section C.

2. **Wording page 2, Today and Tasks (task 2.3): answered, three checks left.** You answered all 45 lines on 2026-11-29 and they are in the app (`docs/decisions/wording-review-2-answers-2026-11-29.md`). Left: (a) the count line, "{done} of {total} tasks recorded today [not a grade, just a tracker]": is the bracket a note, or should the screen say it? (b) the label "Reasons" needs a colon after it, read as a typo; (c) "Your answers are kept." is gone from the session-ended message, add it back? The routine editor labels (about 40, owner only) are not approved yet.
3. **Log a moment buttons shown first (task 7.10).** Choose which moment buttons show first by default, from your lookup table, with at least 3 positive. Also look at which tips go with which button (`design.md`, section "Log a moment"). Safe default: the default eight. **Interim default chosen by Yash on 2026-12-01, so the build is not blocked. You still review it: reply Keep or Change.** (`docs/decisions/interim-defaults-7-10-to-7-12-2026-12-01.md`)
4. **Onboarding chunks (task 7.11).** Confirm the split of "Notice context" and "Coordinate care" into 2.1 to 2.5 (`docs/decisions/blockers-answers-2026-11-28.md`), so Suchith builds final text. **Interim default chosen by Yash on 2026-12-01, so the build is not blocked. You still review it: reply Keep or Change.** (`docs/decisions/interim-defaults-7-10-to-7-12-2026-12-01.md`)

## By Dec 1

5. **Two proposals that shape screens (task 7.12).** These are in `docs/decisions/od-44-caregiver-workflow.md`, under "Still for Nishita to confirm". **Interim default chosen by Yash on 2026-12-01, so the build is not blocked. You still review it: reply Keep or Change.** (`docs/decisions/interim-defaults-7-10-to-7-12-2026-12-01.md`)
   - **Default access per role.** Family caregiver: can verify medication, the other switches off. Professional helper: everything off.
   - **Pre-selected carry choices.** "Add" for postponed, not attempted and needs follow-up. "Don't add" for declined, offered and not recorded.
6. **Screenshots.** Yash sends 360 px screenshots of each new screen. Reply Keep or Change within the hour, and say where a screen adds work.
7. **Two questions from 2026-11-29.**
   - Which summaries should use Log a moment data: the handoff summary, progress, or the weekly AI summary?
   - Are owner-confirmed profile suggestions from Log a moment needed for Dec 1? They are P1 today (R3.7). Safe default: later.
8. **Support for you and check-in (OD-38).** You wanted both in the first build. A clinician must review the wording, and you must approve the helpline and 988 sources, before either ships. If that has not happened by Dec 1, they are cut from the first build.
9. **Team ownership agreement (task 7.7).** Due Dec 1. It must exist before the repo goes public. (Everyone already has their Kiro credits, confirmed 2026-11-21, so there is no credit request to file.)

## Next (not blocking the build)

10. **Wider red-flag word lists.** Approve or change Kiro's proposed additions (`docs/decisions/blockers-answers-2026-11-28.md`, "Wider keyword lists"). The current lists stay until then.
11. **Record flag.** Confirm with Yash that moments saved with no details are covered. Kiro reads your in-person answer and your form answer as agreeing. Since OD-44, "showed the urgent notice" means the notice was red, not just shown.
12. **Evidence.** Lead the four checks research pass (OD-21, `docs/research/four-checks-evidence-map.md`), and choose the evidence rule in Q9 (A, risk-based, or B, strict). The build keeps the cautious wording until then.
13. **Thought for today (optional).** Write new wording for the 3 set-aside lines at the end of `docs/decisions/thought-bank-draft.md`.

## Before the repo goes public (not blocking J1)

14. **License and ownership (OD-18, task 7.5).** Decided 2026-11-29 by you and Yash: code under `AGPL-3.0-only`. The demo library entries are public under the same license, and any larger reviewed library stays out of the public repo. Still for you: check your legal name in `docs/legal/notices.md`, and check that "Project Resilience" is free to use (`docs/legal/README.md` step 9). Suchith confirms, and the ownership agreement (item 14) comes first.
15. **Private details in the public copy.** Handled before publishing.
16. **Two small out-of-date facts in the case study.** The literature review is on `main` (not `dev-sp`), and the license scan runs in CI (`npm run scan:licenses`). Edit the case study only when you choose to, and list the revision in `docs/kiro-usage-log.md`.

## Submission items (after J1 works)

17. **Feature description (HC-6) and the Frankenstein theme-fit paragraph (HC-8).** Yash drafted both in `docs/decisions/submission-feature-description-and-theme-fit.md`. Edit and approve the wording, then tell Yash. Check the "Notes for Nishita" at the end of that file.
18. **Best Startup Project (task 8.5).** Your call: only if a real company and a website exist. Otherwise we do not claim it.
19. **Blog and social posts (8.1, 8.2).** The blog post is published (Yash, 2026-11-30, task 8.1). You and Yash work on the Social Blitz post together, both by Dec 4. Write both by hand. Kiro only checks facts and the rules, and does not draft wording. The Social Blitz is judged on original thoughts versus AI writing.
20. **Demo video review (8.3).** Someone other than Suchith reviews it before it is final.
21. **Issue 1 (design questions).** Answered (OD-28, OD-31 and others). Close it if nothing is left.

## How Nishita approves things

You approve by seeing the result (OD-37): screenshots, a preview or a click-to-select form. Yash attaches screenshots to pull requests that touch your files.
