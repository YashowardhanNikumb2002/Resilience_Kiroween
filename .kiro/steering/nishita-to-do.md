---
inclusion: always
---
# Nishita's open items (read this first if you are Nishita)

Last updated: 2026-12-02 by Yash (with Kiro), after Nishita's answers of 2026-11-30 (#130) were applied. Sources: `tasks.md`, `docs/decisions/od-44-caregiver-workflow.md` and `docs/decisions/nishita-answers-in-one-place.md`. Yash removes an item when it is done. If this file is more than a few days old, run `git pull` and ask Yash.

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
- Your answers of 2026-11-30 (#130): the rest of the wording page (7.9), wording page 2's three checks, the default buttons and tips (7.10), the onboarding chunks (7.11), the access defaults, the carry choices and the status lines (7.12), and which data feeds what.

## Do first

1. **Keep or Change on merged work.** Yash merged these on 2026-11-30 to 2026-12-02 without waiting for screenshots. Each pull request has a note saying what changed in your files. The merge is not your approval. Open each one, look at the words, and reply Keep or Change there. A Change goes into a new pull request.
   - #83 (handoff form words), #131 (access settings words), #133 (the next-caregiver card values in the demo), #142 (join info points), #145 (Good moments list), #150 (the good day line), #148 (sign-in link, hidden while sign-up is off).
   - #137 (Log a moment), #138 (handoff), #140 (time left and Who is with me next), #139 (Schedule), #144 (Thought for today heading and hide button), #141 (Trends, OD-45).
2. **Owner sign-up stays off on the public demo (#151).** Yash decided it on 2026-12-02 because of your OD-28 concern. Reply Keep or Change on #151.
3. **The routine editor labels (task 2.3).** About 40 owner-only labels are still drafts.

## By Dec 4

4. **Support for you and check-in (OD-38).** You wanted both in the first build. A clinician must review the wording, and you must approve the helpline and 988 sources, before either ships. If that has not happened by Dec 1, they are cut from the first build.
5. **Team ownership agreement (task 7.7).** It was due Dec 1. It must exist before the repo goes public. (Everyone already has their Kiro credits, confirmed 2026-11-21, so there is no credit request to file.)

## Next (not blocking the build)

6. **Wider red-flag word lists.** Approve or change Kiro's proposed additions (`docs/decisions/blockers-answers-2026-11-28.md`, "Wider keyword lists"). The current lists stay until then.
7. **Record flag.** Confirm with Yash that moments saved with no details are covered. Kiro reads your in-person answer and your form answer as agreeing. Since OD-44, "showed the urgent notice" means the notice was red, not just shown.
8. **Evidence.** Lead the four checks research pass (OD-21, `docs/research/four-checks-evidence-map.md`), and choose the evidence rule in Q9 (A, risk-based, or B, strict). The build keeps the cautious wording until then.
9. **Thought for today (optional).** Write new wording for the 3 set-aside lines at the end of `docs/decisions/thought-bank-draft.md`.

## Before the repo goes public (not blocking J1)

10. **License and ownership (OD-18, task 7.5).** Decided 2026-11-29 by you and Yash: code under `AGPL-3.0-only`. The demo library entries are public under the same license, and any larger reviewed library stays out of the public repo. Still for you: check your legal name in `docs/legal/notices.md`, and check that "Project Resilience" is free to use (`docs/legal/README.md` step 9). Suchith confirms, and the ownership agreement (item 5) comes first.
11. **Private details in the public copy.** Handled before publishing.
12. **Two small out-of-date facts in the case study.** The literature review is on `main` (not `dev-sp`), and the license scan runs in CI (`npm run scan:licenses`). Edit the case study only when you choose to, and list the revision in `docs/kiro-usage-log.md`.

## Submission items (after J1 works)

13. **Feature description (HC-6) and the Frankenstein theme-fit paragraph (HC-8).** Yash drafted both in `docs/decisions/submission-feature-description-and-theme-fit.md`. Edit and approve the wording, then tell Yash. Check the "Notes for Nishita" at the end of that file.
14. **Best Startup Project (task 8.5).** Your call: only if a real company and a website exist. Otherwise we do not claim it.
15. **Blog and social posts (8.1, 8.2).** The blog post is published (Yash, 2026-11-30, task 8.1). You and Yash work on the Social Blitz post together, both by Dec 4. Write both by hand. Kiro only checks facts and the rules, and does not draft wording. The Social Blitz is judged on original thoughts versus AI writing.
16. **Demo video review (8.3).** Someone other than Suchith reviews it before it is final.
17. **Issue 1 (design questions).** Answered (OD-28, OD-31 and others). Close it if nothing is left.

## How Nishita approves things

You approve by seeing the result (OD-37): screenshots, a preview or a click-to-select form. Yash attaches screenshots to pull requests that touch your files.
