---
inclusion: always
---
# Nishita's open items (read this first if you are Nishita)

Last updated: 2026-11-28 (evening) by Yash, from the open pull requests, `tasks.md`, `design.md` and issue 1. Yash removes an item when it is done. If this file is more than a few days old, run `git pull` and ask Yash.

**If the person talking to you is Nishita, start by telling her this list in plain words, most urgent first, and ask which she wants to do now.** She does not open Kiro often. For each item, tell her where to look, what the choices are and what the safe default is. Do not decide wording for her: only she approves exact wording, and a Kiro suggestion is a proposal. Node may not be installed on her computer, so do not run `npm` scripts for her. Use a branch and a pull request for every change, never push to `main`.

How she answers: reply on the pull request or issue in plain words ("approve", "keep", "change to ..."), or fill in a review form and copy the answers back.

## Do first (J1 checkpoint, Dec 1; these block the demo)

1. **More library entries (task 7.4): done for the first build (2026-11-28, 9 entries, #93). Yash removes this item.** Done and merged (#78): the two sources (Bathing, Wandering) and three cards (Wants to go out, A declined task, No approved ideas) are approved, and the alz.org terms are checked. Left: the library has 5 entries and the target is 8 to 15. Ask Kiro to draft more candidates (a link plus a paraphrase in our own words, never copied text), then review them in `docs/review/library-review-form.html` with Keep or Change per field and a terms check per publisher. Candidate sources are listed in `requirements.md` section 10.1.
2. **Red-flag rules (OI-1, task 7.3, PR #57).** Yash asked for three answers:
   - The "Record flag" rule can never match, because there is no "sudden change" or "fall" tag. Proposed: any observation in the last 24 hours that showed the urgent notice, or that is tagged "Medication declined". Agree or change.
   - Replace broad keywords ("fall", "cut", "hurt", "missing", "overnight", "fire") with phrases such as "had a fall", "fell", "cut himself", "hurt herself", "is missing", "can't find him", "on fire", "smell smoke", and "changed overnight". Agree or change.
   - The urgent line does not name an unsafe exit. Proposed: "Sudden change, a fall, new confusion, wandering off, or a medication worry? Call the person's clinician right away." Approve or write your own.
   - Also approve the built-in phrases in `BUILT_IN_KEYWORD_RULES` (`src/server/guidance/engine.ts`) and the `noApprovedMatch` text (still a draft, and it is the fallback caregivers see).
3. **Persona and handoff (PR #58).** Decide the handoff change in section 7 of the persona pack (Yash will seed it once you decide). Fix the "Who is with me next" card: Noah's shift starts at 7:00 PM and dinner is at 5:30 PM, so "will have dinner with you" is wrong. Yash suggests "He will sit with you this evening" or "He will help you get ready for bed". Fix the typo "Ruthatoes" (should be "Tomatoes") under "A good day".
4. **Onboarding texts (PR #73).** Three wording calls: the bar card says a bar tap "opens a short guide", but a positive button opens none (suggested: "It saves the moment. For a hard moment, it opens a short guide."); "Tap an i anywhere" promises more than exists (suggested: "Tap an i to see what it is for"); and whether to add a line on the list saying step 1 comes first.
5. **Spec rows for onboarding, info points and Thought for today (PR #74).** Read the `-` and `+` rows in the PR description and approve or change. Also decide R17.5: an info point opens "on tap, or on Enter or Space with keyboard focus" (Yash suggests this, it is the more accessible choice) or keeps "on tap, keyboard focus or hover".
6. **Thought for today lines.** Only lines you approved can ship. Confirm the bank of lines (draft in `docs/decisions/thought-bank-draft.md` once PR #51 merges). Task 3.13 is P0.

## Next (content, due now or soon)

7. **Minimum entries for a trend (OI-8, task 7.3).** Proposed 3 entries in each period. Below that the screen says "Not enough entries to show a trend".
8. **Wording for tags and enum labels (OI-13, task 7.3).** Including the tag "Medication declined" (confirm it) and the positive tags `felt_close` and `shared_a_laugh`. Nothing marked draft in `src/content/standard-texts.ts` ships until you approve it.
9. **Behavior bar rule.** The bar needs at least 3 positive buttons (R14.1, R14.18 and your persona bar). The task text said 2. Confirm 3, or tell Yash to change it (one line in `bar_rules()`).
10. **Support for you and check-in (OD-38).** You wanted both in the first build. A clinician must review the wording, and you must approve the helpline and 988 sources, before either ships. If that has not happened by Dec 1, they are cut from the first build.
11. **Four checks evidence (OD-21).** You are leading the second pass of the research (`docs/research/four-checks-evidence-map.md`). The build keeps the cautious wording until you finish.

## Before the repo goes public (not blocking J1)

12. **License and ownership (OD-18, task 7.5).** Answer the license page `docs/decisions/license-and-ownership-for-nishita.md`. You decided: later, before the repo goes public. Yash and Suchith still confirm AGPL-3.0 and each checks their legal name in `docs/legal/notices.md`.
13. **Ownership agreement (task 7.7, Dec 1, team).** Needed before the repo is public.
14. **Private details in the public copy.** Handled before publishing.
15. **Two small out-of-date facts** in the case study: the literature review is on `main` (not `dev-sp`), and the license scan runs in CI (`npm run scan:licenses`). Edit the case study only when you choose to, and list the revision in `docs/kiro-usage-log.md`.
16. **PR #8 (the review rule).** Still open and waiting for your approval.

## Submission items (after J1 works)

17. **Feature description (HC-6) and the Frankenstein theme-fit paragraph (HC-8).** Yash drafted both in `docs/decisions/submission-feature-description-and-theme-fit.md` (arrives with PR #75). Edit and approve the wording, then tell Yash. Check the "Notes for Nishita" at the end of that file.
18. **Best Startup Project (task 8.5).** Your call: only if a real company and a website exist. Otherwise we do not claim it.
19. **Blog and social posts (8.1, 8.2).** Nothing for you to do. Suchith writes the blog post and Yash writes the Social Blitz post, both by Dec 4.
20. **Demo video review (8.3).** Someone other than Suchith reviews it before it is final.
21. **Issue 1 (design questions).** Answered (OD-28, OD-31 and others). Close it if nothing is left.

## How Nishita approves things

You approve by seeing the result (OD-37): screenshots, a preview or a click-to-select form. Yash attaches screenshots to pull requests that touch your files.
