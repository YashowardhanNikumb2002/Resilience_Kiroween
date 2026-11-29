# Submission text: feature description (HC-6) and theme fit (HC-8)

**Status: DRAFT proposals by Yash with Kiro, 2026-11-28. Nishita edits and approves the exact wording** (tasks 6.8 and 7.5). Nothing here is final until she says so.

**Before submitting (by Dec 3):** check every sentence against what the public demo does. Cut any feature that is not working end to end. The text below follows the P0 scope in `requirements.md` section 6, written as if all of it works. The night view and live AI guidance are not described, because they are not P0.

Checked by hand against the wording rules (no diagnosis, cause or outcome claims, one term per concept). Please run the safety-reviewer agent on the final text.

---

## Feature description (for the submission form)

Project Resilience is an installable web app for family caregivers of a person living with Alzheimer's disease, and for the professional helpers who share the work. It is designed for a phone. All data in the demo is fictional.

**What a caregiver can do**

- **Know the person.** Each person has a profile built around their preferred name, preferences, hearing and routines, and "what matters to me". Instructions from a clinician are kept in a separate section, labeled with who entered them and when.
- **Run the day.** A daily routine of tasks. Each task records its status (completed, offered, declined, postponed, not attempted, needs follow-up) separately from the support level it needed (independent, verbal cue, visual cue, partial physical assistance, full assistance). A declined task records the person's "no" without blame.
- **Capture a hard moment in two taps.** A behavior bar at the bottom of the screen lets a caregiver log what happened as it happens. The caregiver can add what they saw, heard and did, and tick "Things to check" (the person's body, what they may need, their surroundings, how the moment was going). Good moments are recorded the same way.
- **Get help that cites its source.** "What's happening?" shows up to three options drawn only from a reviewed knowledge library. Each option names its source and states how uncertain it is. If nothing in the library matches, the app says so and shows general safety information. If the entry mentions a sudden change, a fall, new confusion, a medication worry or an unsafe exit, an escalation notice appears before anything else. The app does not diagnose, does not give medication advice and does not use AI to generate answers in this version.
- **Hand off without losing anything.** At the end of a shift a caregiver writes a handoff. Unfinished items are carried over until someone completes or closes them. The next caregiver sees what changed and confirms they have read it.
- **See what was recorded.** A progress overview shows task status and support level per task, and observations over time. It describes what caregivers recorded. It does not diagnose or explain why something changed.
- **Share care safely.** A care circle has an owner, family caregivers and professional helpers, each with their own view. Access rules are enforced in the database, and every change to a care record is written to an audit log with author, time and source.

**What it does not do.** It does not diagnose, predict or stage a condition, does not change medication, and does not edit clinician instructions. Suggestions are proposals that a person confirms. We have not tested whether the app improves quality of life or care.

**Built with Kiro:** specs (requirements, design, tasks), steering files for safety and wording rules, hooks, a custom safety-reviewer agent, property-based tests for access rules, and an MCP server for the database. The Kiro usage write-up has the detail, including what we did not use.

---

## Theme fit: Frankenstein (HC-8, at most one paragraph)

We chose Frankenstein because Project Resilience is stitched together from parts that are not usually found in one app. It joins a person-centered care framework (the person's own preferences and routines come first), a retrieval library that can only answer from reviewed sources, and shift and handoff workflows borrowed from professional care teams. Each part works on its own. The new thing is the seam between them: a hard moment logged on the behavior bar pulls from the person's profile, finds a cited option from the library, and carries unfinished work into the next caregiver's handoff. We kept the join visible on purpose. Every piece of information is labeled as Recorded, Pattern noticed or Suggestion, so a caregiver can see which part of the app produced it. We are honest about the limits: the pieces come from published guidance, the combination is untested, and the result is a prototype with fictional data, not a clinical tool.

---

## Notes for Nishita

1. The feature description lists seven capabilities. If you would rather lead with the two the judges will see in the video (the behavior bar and the handoff), say so and we will reorder.
2. The theme-fit paragraph says "untested" on purpose, to match OD-21 and the product-safety rules. Soften only if the claim is still true.
3. "No generative AI in this version" is true while OI-6 (AI provider) stays open. If the team adds a provider, this text changes.
4. Your usage-log entry should record that you edited or approved this text.
