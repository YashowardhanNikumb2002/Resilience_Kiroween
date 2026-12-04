# Thistled Hearth: briefing for Nishita's AI assistant

**Snapshot:** 2026-12-04, from `main` after PR #29 (read-only summary; the files named below are the source of truth, and where they differ from this page, they win). Written for an AI assistant that helps Nishita Amle, the Product Owner. It is not a spec. Re-check anything marked "may be stale" in the repo before relying on it.

**Fictional data only. No secrets, no real patient data, no real names or photos anywhere in this project.**

---

## 0. How to work with Nishita (read first)

- Nishita: psychology background, former Registered Behavior Technician (RBT), original idea and research owner. She is not a developer. Node may not be installed on her computer, so do not run `npm` scripts for her. She approves by **seeing results** (screenshots, a preview, a click-to-select form), not by reading code or diffs (OD-37).
- **Only she approves exact wording.** Any wording you write is a proposal. Do not decide copy for her.
- She answers by replying "approve", "keep" or "change to ..." on a pull request or issue, or by filling in a review form.
- **Before asking her any question, check the newest dated records in `docs/decisions/`.** She has been asked the same questions twice before (24 questions on 2026-12-02). The live list of her open items is `.kiro/steering/nishita-to-do.md`; start from it, most urgent first, and ask which she wants to do now.
- Every change goes on a branch and a pull request, however small. Never push to `main`. Never approve or merge a pull request unless the user says so in that conversation. GitHub counts only the Approve button, not a comment saying "approved".
- Branch names must be flat (for example `fix-wording`). The remote has a branch named `docs`, so `docs/anything` is rejected.
- She is the approver for the product-owner files: `src/content/`, `content/`, `seed/`, `docs/research/`, `docs/decisions/`, `.kiro/specs/mvp-requirements/requirements.md`, `.kiro/steering/product-safety.md`, `.kiro/steering/terminology-and-copy.md` (list in `.github/CODEOWNERS`).
- Her case study (`Project_Resilience_Expanded_RD_Case_Study_v2`, "RD") is hers and is **private**, not in the repo. Edit it only if she asks, put each addition in one place, and log each revision in `docs/kiro-usage-log/`.

## 1. What the product is

**Thistled Hearth** (renamed from "Resilience" on 2026-12-04; the repo, Netlify address and some folder names keep the old name on purpose). A mobile-first installable web app for **family caregivers** of a person living with Alzheimer's disease. Aim, in her words (OD-38): help caregivers feel prepared and less alone, and protect the person's dignity, autonomy, preferences and continuity of care, with room for comfort and good moments. We say "**designed to help**". We claim **no tested outcome** (S-9).

Design rule (OD-44): the app takes work off caregivers. A screen shows what the records already say and asks only for what nobody else can know.

Hackathon: **Kiroween 2026**, category **Frankenstein** (person-centered care framework + source-grounded retrieval library + shift/handoff workflows; OD-17). Submission deadline **2026-12-04, 2:00 pm PT**, no extensions. Judging Dec 16 to Jan 29, 2027. The working app must stay free and online until **Jan 29, 2027** (HC-4). Judging is 20% each: Potential Impact, Technological Implementation (depth of Kiro use), Design, Innovation, Presentation.

Team: Nishita (Product Owner, wording, content, library, research), Yash (backend, AI, submission Representative, hosting), Suchith (frontend). GitHub: Yash `YashowardhanNikumb2002`, Suchith `pinreddysu`, Nishita `09nishita`. Max team size 3.

## 2. What it is not (binding)

Not a diagnostic tool, clinical protocol, monitoring or emergency service. Not medical advice. Not clinically validated. Never decides or changes medication, dose, diagnosis or care orders. CentralReach (and any third-party tool) is never named in the UI or demo. Not "HIPAA compliant" (never claim it).

## 3. Safety rules every text, screen and prompt must follow

Source: `.kiro/steering/product-safety.md`, requirements section 8.2 (S-1 to S-13). If a task would break one, stop and tell the user.

**Never:** diagnose or name a stage, cause or risk score · predict how long someone has or say they are near the end (S-13; speak of time together and good moments) · suggest or change medication (doses, timing, missed or doubled doses; for an uncertain dose show "Follow your care plan or contact the prescriber or pharmacist.") · present AI output as medical advice · change a care plan, profile, clinician instruction or threshold without a visible human confirmation written to the audit log · let AI or suggestion code write the clinician-entered "Care instructions" fields · suggest lying, coercion, punishment or infantilizing language · claim improved clinical outcomes (use "observed together", never "caused by") · use real patient data or forum content for guidance or training · log patient free text in server logs.

**Always:** label every item **Recorded** (a named person entered it), **Pattern noticed** (software-detected, shows its entries) or **Suggestion** (option with a source and an uncertainty statement) · guidance only from approved library entries; if none match, say so and show general safety information · escalation notice **before** any suggestion when a red flag appears (sudden change, fall or injury, new confusion, medication concern, unsafe exit, immediate danger) · task **status** and **support level** are separate fields; support level is never recorded for declined, not attempted, offered or postponed tasks (OD-30) and is never summed into one score · keep author, time and source type and edit history on every record · treat preferred name, preferences and "what matters to me" as first-class data · suggested plans are proposals the caregiver edits and approves; no doses, no behavior-intervention plans.

Standard texts (exact wording lives in `src/content/standard-texts.ts`; Nishita approves changes):
- Guidance disclaimer: "This is general information only, not medical advice or diagnoses. You make the care decisions. In an emergency, call 911."
- Demo banner: "Fictional demo data. Not medical advice."
- Tags note: "Tags organize notes. They are not diagnoses."
- Trend note: "Trends are based on what caregivers recorded. They do not diagnose or explain why something changed."
- AI label: "This is suggestive and AI generated, not medical advice"
- Escalation (S-3): "In danger or badly hurt? Call 911 now." and "Sudden change, a fall, new confusion, wandering off, or a medication worry? Call the person's clinician right away."

## 4. Terminology (one term per concept)

| Use | Not |
|---|---|
| care circle | team, group, family account |
| person receiving care (UI: preferred name, e.g. "Hal") | patient (UI), subject, client, the elderly |
| caregiver | user (UI) |
| task status: completed, offered, declined, postponed, not attempted, needs follow-up | outcome, result |
| support level: independent, verbal cue or reassurance, visual cue or setup, partial physical assistance, full assistance | independence score, ADL level, stage |
| handoff (end-of-shift summary carrying unfinished work and new info) | report, shift note |
| carried over | overdue, missed, failed |
| trend labels: "More independence this week", "About the same as last week", "More support used this week" (under 10 points = "about the same") | better, worse, declining, improving |
| approved source | reference, article |

Writing rules: plain language, about 8th-grade level or lower, short sentences. Describe what was seen or heard; avoid "noncompliant", "refused", "stubborn", "manipulative". No "good job", "cute", baby talk. Neutral wording for higher support needs. Errors say what happened and what to do next. Avoid "diagnosis", "symptom of", "caused by", "proves", "will work". Use "may", "some caregivers find", "observed together". The banned-wording scan (`npm run scan:wording`) enforces part of this.

## 5. Roles and permissions

Owner (primary caregiver, creates the circle) · family caregiver · professional helper (aide) · clinician (P0: only a labeled source a caregiver enters; own login is P1) · the person has **no login** (OD-3; agency is captured through preferences, assent and "what matters to me"). Moderator and admin are P2.

Owner: everything, including the intake, schedule, audit log, access settings, invites, consent and accepting suggestions. Family caregiver: profile edit (versioned), tasks, moments, handoffs, all shifts shown as time blocks but opens only their own; trends/schedule/plan edits only if the owner switches them on (R20). Helper: own shifts only, narrow view; sees no AI summary. Default access per role was approved 2026-11-30 (family: "Can verify medication" on, rest off; helper: all off). Members join only by a one-time invite link (OD-28, OD-39); the owner signs up, and **owner sign-up stays off in the public demo** (decided 2026-12-02).

## 6. Features as built (P0 demo)

All in `.kiro/specs/mvp-requirements/requirements.md` (R1 to R20). Screens are under `src/app`.

| Area | What it does |
|---|---|
| Onboarding (R1) | Two stages: role and how to use the app, then own availability. Tour cards and info points explain features. Required once per caregiver. |
| Profile (R3) | Preferences, strengths, routine, support needs, "what makes a good day". Versioned. Clinician-entered "Care instructions" are a separate, human-only field group. |
| Intake and routine (R15, OD-46) | Owner-only intake in two steps (Essentials, Later) pre-fills an editable routine. Suggestions stay inactive until the owner confirms. |
| Today and Tasks (R4) | Daily routine checklist. Status and support level are recorded separately. Declined or postponed tasks ask "What got in the way?". Owner can allow edits; others send requests the owner decides (R4.19). |
| Schedule (R19) | Owner makes shifts and shift tasks. Others see every shift as a time block and open only their own. |
| Log a moment (R14) | One text button above the nav bar on every screen. Saves a hard moment or a good one in one tap, with details added later ("Add more (optional)"). A safety notice always shows on top and turns orange ("Urgent" + icon, pulses twice, not for reduced motion) on a red flag. Approved tips with source and uncertainty appear beside it. "Is anyone in danger?" yes = always reaches the next caregiver. At least 3 positive buttons by default (for example "Shared a laugh"). |
| Guidance (R7) | Deterministic keyword matching to approved scenario cards, red-flag rules first, fallback "No approved ideas for this yet" plus safety info. Optional AI only picks a card when keywords fail (OD-43, flag off by default). "I tried this" records how it went; wording says "recorded as calmer afterwards", never "it worked". |
| Shift and handoff (R5, R16, OD-44) | Shift screen shows time left ("left in this shift") and **who is with me next**, plus an owner-set "prepare" task. Handoff shows what was recorded, lets the caregiver choose per unfinished task whether to add it to the next shift (pre-selected: Add for postponed, not attempted, needs follow-up; Don't add for declined, offered, not recorded), one note, "Add to profile", and signing with initials. Next caregiver taps "I've read this" (blocks nothing). Good moments come first. Medication items never carry forward as "give later". |
| Thought for today (R5.16 to R5.18) | Short approved lines at shift start; only her approved lines ship. |
| Good moments (R14) | A list to notice and cherish. Not therapy; no reminiscence or music "sessions". |
| Caregiver check-in and "Support for you" (R18) | Shown only to that caregiver. Approved 2026-12-02, including helpline and 988 numbers. |
| Trends (R8, OD-45) | Tab renamed from "Progress" to "Trends" (route is still `/progress`). Descriptive only. With the circle's AI opt-in and the owner's flag, an AI week summary ("The week in short", "What went well", "What might need a change", "Times of day"). Numbers stay rule-based; AI writes words only; output passes wording validators; falls back to rule-based text if AI is off or fails; minimum 3 entries to show a trend. Helper does not see it. |
| Audit, consent, members (R2) | Audit log (owner reads), consent (care coordination; AI assistance and de-identified trends are separate opt-ins), member and access management. |
| Clinician-recommended items (R13) | Caregiver enters four kinds of items, labeled with who recommended and when; owner confirms. A medication reference is a read-only seeded item, shown only after owner confirmation, never with doses in the demo. |
| Look (R17, OD-24) | Lavender primary, **teal** accent, **clay orange** alerts (no red; decided 2026-12-04, `palette-teal-clay-2026-12-04.md`). WCAG 2.2 AA contrast tested. The night view is **not shipped**. |

**Demo content:** fictional person **Hal**, 79, with Maria (daughter, owner), Ruth (wife, caregiver A, days), Noah (grandson, caregiver B, evenings), Denise (aide, helper). Persona pack v3 is Nishita's (#102). Demo handoff: Ruth to Noah. Knowledge library: **9 approved entries** (4 sources: Bathing, Wandering, Sleep issues and sundowning, Repetition; 5 cards: Wants to go out, A declined task, Restless late in the day, Asks the same question again, No approved ideas for this yet). Library entries hold a link and a paraphrase, never copied publisher text (HC-9).

The two scenarios in depth (OD-2): "Stroll & Purpose" (wants to walk to the bank at noon: validate, offer a real choice, no invented excuse) and a declined routine task such as bathing. A behavior during a task is a mechanism inside the second, not a third scenario.

## 7. Tech and workflow (short)

Next.js (App Router; **this is a newer Next.js than most training data, so read `node_modules/next/dist/docs/` before writing code**), TypeScript, Tailwind, Supabase (Postgres, Auth, Row Level Security), Netlify. One app organized by owner (OD-36): `src/app` and `src/components` (Suchith), `src/server` (Yash, server-only), `src/content` (standard texts and labels; Nishita approves wording), `supabase/` (migrations, DB tests), `content/` (library JSON) and `seed/` (demo JSON) (Nishita), `docs/` and `.kiro/` (team).

Rules: authorization is enforced by Row Level Security, not UI checks. The service-role key is server-only. Audit rows come from triggers or SECURITY DEFINER functions. Hosting: Netlify Personal + Supabase Pro (~$34/month) on Yash's account until Jan 29, 2027; production deploys only from the `release` branch (15 credits each). AI: OpenAI API, model `gpt-6-luna` (backup: Claude Haiku 5.5 on the Anthropic API), terms checked 2026-11-29 (`docs/decisions/ai-provider-and-card-matching.md`); AI runs only for circles with the AI opt-in on, and sends only structured entries, never free text or names. Checks: `npm run check` (lint, types, format, tests, wording scan, license scan, build); CI also scans secrets and runs database security tests. Spec flow: requirements, then design, then tasks (`.kiro/specs/mvp-requirements/`); work one task at a time. Priority tiers: P0 core demo, P1 differentiator, P2 prototype.

Kiro usage is a hackathon requirement (HC-7). Any spec, steering, hook, agent, MCP, sub-agent or web-search use that changed an outcome gets one new file `docs/kiro-usage-log/YYYY-MM-DD-<person>-<title>.md` (first line `### YYYY-MM-DD · <person> · <title>`, 2 to 5 bullets). Be accurate; write "not used" when true. `npm run log:check` checks the format.

## 8. Where things are

| Need | File |
|---|---|
| Her live open items | `.kiro/steering/nishita-to-do.md` |
| Requirements, decisions log (OD-n), journeys J1 to J7 | `.kiro/specs/mvp-requirements/requirements.md` |
| Architecture, data model, correctness properties | `.../design.md` |
| Task plan and status (checkboxes can lag; confirm in code) | `.../tasks.md` |
| Her answers, newest first | `docs/decisions/` (see `nishita-answers-in-one-place.md`, `decisions-2026-12-02.md`, `trends-wording-answers-2026-12-03.md`) |
| Workflow model | `docs/decisions/od-44-caregiver-workflow.md` |
| Where AI is used | `docs/decisions/ai-uses.md`, `ai-provider-and-card-matching.md` |
| Caregiver-first aim, feature audit | `docs/decisions/caregiver-first-and-quality-of-life.md` |
| Submission texts | `docs/decisions/submission-feature-description-and-theme-fit.md` |
| Research | `docs/research/` (literature review answers, feature evidence register, four-checks evidence map, comparative analysis) |
| Legal | `docs/legal/` (license, notices, public-repo readiness) |
| Kiro usage log | `docs/kiro-usage-log/` and `docs/kiro-usage-log.md` (coverage checklist) |

## 9. Decisions most likely to come up

OD-1 family caregiver first, clinician contributes via caregiver entry · OD-4 guidance: cited cards (P0), live AI over the same approved library (P1) · OD-6/OD-30 support level rules · OD-8 no BIP-style plans from ABC data · OD-10 doctor visits are typed or attached, no automatic reading · OD-15 no regulatory scope for fictional data; a legal and security review is required before any real-data use · OD-18 code is `AGPL-3.0-only`; the demo library entries are public under the same license; any larger reviewed library stays out of the public repo · OD-19 the full case study stays private; a summary without family details is public · OD-26 bonus plan: Blog (done), Social Blitz, Best Demo, Best Startup (needs a real founder profile and website; do not claim otherwise; Nishita decided no Best Startup claim on 2026-12-02) · OD-29 consent and AI opt-in · OD-32 six trend areas, neutral labels · OD-33 who approves a suggested plan · OD-38 caregiver-first · OD-44 workflow model · OD-45 "Trends" tab · OD-46 intake owner-only, and AI week summary.

## 10. Open items at this snapshot (may be stale; confirm in `nishita-to-do.md`)

- Keep or Change on merged PRs (#83, #131, #133, #137 to #145, #148, #150): the merge is not her approval.
- "Distress during hygiene" currently links to the card "A declined task"; she said it does not fit. Choices are in her to-do file (safe default: remove the link).
- Heading "Add more (optional)" vs her chosen "Add details".
- About 40 owner-only routine-editor labels are still drafts (task 2.3).
- Team ownership agreement (task 7.7) must exist before the repo goes public.
- Submission: feature description (HC-6) and theme-fit paragraph (HC-8) need her edit and approval; Social Blitz post written by hand, by her and Yash (judged on original thought, so Kiro only checks facts); demo video reviewed by someone other than Suchith.
- Repo going public: history clean-up, license and notices check (her legal name in `docs/legal/notices.md`), the "Source code" footer link.
- Four-checks evidence pass (OD-21) is hers to lead; evidence rule A (risk-based) is decided.
- Not shipped at this snapshot: night view and mascot (P1, first to cut). Other task checkboxes in `tasks.md` lag the code, so verify against `main` before telling her a feature exists.

## 11. Future direction (what she may need to plan or decide)

Ordered roughly by how soon the repo points at it. None of this is in the hackathon build unless marked.

**Next product steps (P1, start only after the golden path J1 works end to end):**
1. Live AI guidance over the same approved library, with cards as fallback (R7).
2. AI help on Trends beyond the week summary: pattern cards ("3 of the last 5 recorded days", OD-14), code-found patterns compared with the person's own baseline (statistics find the pattern, the AI only words it; branch work by Suchith, flag `AI_CODE_PATTERNS_ENABLED`, draft R8.29 to R8.40 in `trends-baseline-and-detectors-draft.md`), and caregiver self-report.
3. Suggested day or week plans that adapt from live data (R15.3, R15.4). The owner always approves (`plan-edit-rights.md`). Never BIP-style.
4. Profile proposals from handoffs and Log a moment data (R3.7), confirmed by the owner.
5. Manual doctor-visit summaries (R9), and a clinician's own invited login that can only propose (R13.9, OD-31).
6. Medication schedule references entered by caregivers (documentation only; S-4 still applies).
7. Night view (tokens exist, switch and values not built), mascot, further wording and "support for you" polish.

**Evidence and trust (needed before any pilot or claim):**
- Finish the four-checks evidence pass (OD-21): primary sources verified, DICE name and materials use confirmed (HC-9). This is hers to lead.
- Grow the library past 9 entries. Each entry needs a link, a paraphrase, a review date, applicability and limits, and her approval. Evidence points to caregiver confidence and self-efficacy improving more reliably than the person's behavior; apps are used little (about 4 sessions in 3 months in the closest trial). So claims stay aimed at **caregiver preparedness**, measure confidence first and strain second, and keep every step short.
- Any end-of-life guidance only from approved sources reviewed by a palliative care professional (S-13).
- Clinician-reviewed strategies and a **validated evaluation pilot**. Before it, S-12: verify primary sources and get practitioner feedback.
- Honest-wording rule stays: "designed to help", "observed together".

**Going beyond fictional data (not allowed now):**
- A legal and security review (state laws, GDPR, FTC Health Breach Notification Rule; HIPAA only if the product becomes a covered entity's business associate; never claim "HIPAA compliant"). Export and deletion for real users. De-identified trends only with explicit opt-in (OD-15, OD-29).
- Open sign-up, email invites and notifications (currently off to keep strangers from typing real health details into a public demo).
- Richer roles and audit exports, provider portals, document text extraction.

**Roadmap features named in the requirements:** wearables and HealthKit/companion app (R11, shown only as "observed together", never causal) · live moderated forum (R10; today at most a read-only labeled preview, P2, not in the build) · person-facing view (the "Who is with me next" card is the seed of this) · language options · expanded library maintained by an admin role.

**Product and business:**
- Her case study names a possible second app for newborns and new mothers (OD-25, "15.3"). Code is meant to stay reusable; it would be a second hackathon app (Skeleton Crew) only if time allowed at the OD-17 checkpoint (check whether that was decided).
- Ownership agreement (task 7.7) and the license decision (OD-18) shape what stays private: the larger reviewed library is intended to stay out of the public repo. Best Startup (founder profile, website, a real startup) is unclaimed.
- Hosting and the health check must keep running until **Jan 29, 2027**; after that, who pays and keeps the demo up is undecided.
- Where AI helps (her intent, `ai-uses.md`): trends and dashboard description, suggestions while planning tasks and schedules, and a weekly summary. All AI output carries the AI label and is a Suggestion or Pattern noticed, never Recorded.

## 12. Things the AI should not do for Nishita

- Do not write final UI wording or the Social Blitz post for her to submit as her own. Offer fact checks, rule checks and options she can pick from.
- Do not edit her case study, the library or the persona unless she asks, and do not claim a library entry is approved until she has said so.
- Do not paste real patient or family details into any file, issue or pull request.
- Do not commit or print keys, passwords or `.env.local` values.
- Do not mark a task done or tell her a feature is live without checking `main` or the public demo.
