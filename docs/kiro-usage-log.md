# Kiro Usage Log

Running record of how we use Kiro to build Project Resilience. It is the source for the "how Kiro was used" write-up that Kiroween 2026 requires (requirement HC-7). Judges score Technological Implementation on how well and how variedly we use Kiro, so we record what we did, what worked, and what did not.

Rules for this file:
- Add an entry when you use a Kiro feature in a meaningful way, or when Kiro changes a decision. Short is fine.
- Be accurate. Record non-use and failures too. Do not claim a feature we did not use.
- **From 2026-11-24, each new entry is its own file in [`docs/kiro-usage-log/`](kiro-usage-log/README.md)**, so pull requests stop conflicting. Use the date (YYYY-MM-DD) and your name. The Log section below keeps the entries written before then. `npm run log:build` prints everything in order.
- Do not paste patient data, credentials or API keys.

## Coverage checklist

Update the status as we go. The write-up needs one paragraph per topic, including topics we did not use.

| Topic | Status | Notes |
|---|---|---|
| Kiro IDE | Used | Main environment so far. |
| Kiro CLI | Not used yet | |
| Kiro Web | Not used yet | |
| Kiro Crew | Not used yet | |
| Spec-driven development (requirements, design, tasks) | Used | Requirements, design and `tasks.md` written and checked; tasks built one at a time from the spec, each with a done-when and a status line. See log. |
| Vibe coding (for comparison) | Not used yet | Note where we choose vibe over spec, and why. |
| Steering docs | Used | Four always-on files: usage log, product safety, terminology and copy, tech stack and workflow. All in `.kiro/steering/`. |
| Agent hooks | Used | Kiro commit guard (task 0.10, fired live and blocked agent commands). Suchith's usage-log reminder (Stop hook, PR #3). See log. |
| Custom agents | Used | `safety-reviewer` (task 0.13), a read-only wording and safety check. Built-in sub-agents were also used. See log. |
| MCP | Used | Local Supabase MCP server, read-only, kept for schema and policy checks (task 0.14). Playwright MCP added 2026-11-27 for 360 px screenshots and in-page UI checks (task 0.17). See log. |
| Property-based testing | Used | fast-check: properties 2, 9, 12 and 13 (task 1.9), including a model-based test of membership changes. No bug in the current code; planted faults were found; one weak generator was found and fixed. See log. |
| Kiro powers | Used | Supabase Local Development power tried (task 0.15), then uninstalled on 2026-11-24, because its schema-first advice conflicts with our migration-first design. Limited value. See log. |

## Log

### 2026-11-18 · Yash · Spec-driven requirements first
- Started with a requirements-first spec instead of code. The approved R&D case study was the source of truth, and the spec records what it says and what it does not.
- Kiro read the full case study from the `docs` branch, checked it against the Downloads copy (identical), then drafted `.kiro/specs/mvp-requirements/requirements.md`: 12 requirements with acceptance criteria, safety, privacy and accessibility rules, user journeys, and a traceability table back to the case study.
- Took 16 open decisions to the team one at a time (OD-1 to OD-16) and recorded the answers in the spec.
- What worked: forcing every open question into a numbered decision with a proposed default made team review fast.

### 2026-11-18 · Yash · Format validation and a built-in sub-agent
- The spec format validator rejected the first draft (missing title, Introduction, Requirements and Glossary headings).
- Used Kiro's built-in requirements workflow sub-agent to restructure the file without changing content. It also added user stories for R11 and R12, which the team still needs to review.
- Lesson: draft in the Kiro spec structure from the start. It avoids a restructuring pass.

### 2026-11-18 · Yash · Web research inside the workflow
- Used Kiro's web search and fetch to read the official Kiroween 2026 rules and to find candidate knowledge-library sources.
- The rules changed our plan: public repo with license, `/.kiro` committed, working app available until Jan 29 2027, under-3-minute video, and a Kiro usage write-up. These became requirements HC-1 to HC-12 in the spec.

### 2026-11-19 · Yash · Decisions and steering
- Team chose the Frankenstein category (OD-17) and Yash confirmed the HC owner assignments.
- Added this log and the steering rule `.kiro/steering/kiro-usage-log.md` so Kiro reminds us to add entries (HC-7).
- Property-based testing candidates, for when design is done: task status and support level stay independent (R4.5); a user can only read records in their own care circle (R2.2); an unacknowledged handoff cannot be marked acknowledged without viewing pending items (R5.9); no guidance response is produced without an approved source (R7.3, R7.4); suggestions never change the profile or clinician instructions without a recorded human confirmation (R3.7, S-6).

### 2026-11-19 · Yash · Steering files for safety, language and workflow
- Turned the safety and privacy rules from the R&D case study and the spec into an always-on steering file (`product-safety.md`), so every future Kiro session starts with the same limits: no diagnosis, no medication decisions, no silent plan changes, fictional data only.
- Added `terminology-and-copy.md` (one term per concept, wording to avoid, standard disclaimer text) and `tech-stack-and-workflow.md`.
- Deliberately recorded the tech stack as "proposed, not decided" and told Kiro not to scaffold code before `design.md` is approved. This keeps steering from locking in a decision the team has not made.
- Not yet tested: whether these rules change Kiro's output in later sessions. We will note concrete effects here once we have code and guidance content.

### 2026-11-19 · Yash · Design document drafted
- Kiro read `requirements.md`, the four steering files and this log, then drafted `.kiro/specs/mvp-requirements/design.md`: architecture, RLS authorization model, data model, guidance design, 16 correctness properties for property-based and database tests, deployment, risks and traceability.
- It listed 19 gaps and conflicts in `requirements.md` (section "Gaps and Conflicts Found") without editing the requirements.
- The spec format validator accepted the structure. It still warns on 11 of 16 property entries for a "Validates" reference, even though every property has one. The cause is not found yet.
- Not yet reviewed by the team. The steering file `tech-stack-and-workflow.md` was out of date at this point and is fixed in the next entry.

### 2026-11-19 · Yash · Stack decision backed by research, and spec cleanup
- Before writing the design, Kiro's web search checked facts that affect hackathon requirements: free Supabase projects pause after about a week of low activity (a risk for HC-4, which needs the app up until Jan 29, 2027), Row Level Security also covers pgvector searches, and Vercel's Hobby plan is for non-commercial use. The team then chose the proposed stack with a keep-alive job (OD-16). The Vercel terms check is still open.
- Kiro listed alternatives (Firebase, plain Postgres with Auth.js, Fly.io or Railway, SvelteKit or Remix) and why they fit less well. It also suggested Kiro features for the write-up (hooks, a custom safety-reviewer agent, a Supabase MCP server, property-based tests). These are planned, not done.
- A built-in sub-agent that worked earlier for spec edits was not found when we tried to use it for the design. We switched to the general-purpose sub-agent for `design.md`. Lesson: do not depend on one sub-agent name being available.
- Used the design's gap list to fix clerical errors in `requirements.md` (decision counts, OD-16, the "medication declined" tag) and updated the stack steering file. The remaining gaps need team decisions.
- A usage-log steering rule exists, but it reminds only when Kiro is active. This entry was added after Yash asked whether the log was current.
### 2026-11-20 · Nishita · Open-decision review begins (OD-1, OD-2)
- Nishita reviewed the open decisions one by one with Kiro explaining each in plain language. Rule agreed: after she approves a decision, Kiro lists the files it would change and waits for her approval before editing.
- Independent evidence check: Kiro searched PubMed directly (NCBI E-utilities) for systematic reviews, meta-analyses and trials. It did not use Consensus. It read abstracts of 9 papers and found no studies for the pre-handoff preparation idea. A brief for Suchith is in `docs/research/literature-review-brief.md`.
- OD-1 decided: the family caregiver is first user. A primary care physician contributes plan items. P0: the caregiver enters the item with a "Recommended by" label. P1: the clinician has an invited login (fictional account in the demo). Edits made to the case study (new section 5.3), requirements (R13, roles, matrix), design (`clinician_recommendations` table, marked draft for Yash), and two steering files.
- Medication wording changed with Nishita's approval to "never changes medications on its own; shows clinician-entered items after caregiver confirmation".
- OD-2 decided: keep the two scenarios. The in-the-moment incident (for example, distress during bathing) is a mechanism inside scenario (b), and details go into the ABC record. File edits for OD-2 are pending her approval.
- Correction: the team is not eligible for Best Student Project (all members are recent graduates). The requirements bonus list was updated.
- New property-based test candidate: a proposed or declined clinician recommendation never appears in the active daily plan (R13.3).
### 2026-11-20 · Nishita · SEAT replaced by dementia-specific checks; behavior bar designed
- Nishita pointed out that SEAT was made for children. Kiro searched PubMed for dementia-specific frameworks, read the abstracts of the DICE review (Kales, BMJ 2015) and a 2026 meta-analysis of Need-Driven Dementia-Compromised Behavior (NDB) interventions, and proposed "four checks" (their body, what they may need, their surroundings, how the moment was going). SEAT stays in the case study as a one-line inspiration.
- Nishita approved the flow. She approved DICE and NDB as the foundation only after Suchith confirms the supporting data. This became open decision OD-21, so the foundation is provisional.
- New requirement R14 (behavior bar and "right now" screen, inspired by the behavior buttons in CentralReach's web app), journey J7, and design tables `abc_cause_checks` and `circle_bar_buttons` (draft for Yash). R6.9 and R1.4 now describe the four checks.
- A tap on a behavior button opens the "right now" screen, and a "just log it" button saves without it (Nishita's choice).
- Appendix B of the case study now has section B.2 with Nishita's raw notes. The original notes are unchanged.
- New property-based test candidates: a tip is never shown above the escalation notice (R14.6); a quick-logged observation always has a non-blank behavior and appears in the handoff "to finish" list (R14.4, R14.10).
### 2026-11-20 · Nishita · All open decisions answered; case study updated
- Kiro built a click-to-select review form for the 26 decisions (a single HTML file with a notes box under each question). Nishita answered them and Kiro applied the answers to the case study, requirements, design and steering files.
- Case study changes: required onboarding with info points, intake form and suggested day or week plans, "What got in the way?" for non-completed tasks, next-caregiver reminder and card, "Help now", trend-based progress, wearables moved to the roadmap, forum as a built-last preview, interface section (night view, color), future directions (newborns and new mothers), privacy default, and answered product decisions. Appendix B now has sections B.2 and B.3 with Nishita's raw notes.
- Requirements: new R15 (intake and suggested routine), R16 (handoff preparation), R17 (night view, color, info points). New open items OD-14, OD-18, OD-21 and OD-24.
- Design: an appendix lists the changes for Yash to fold into the sections above. The case study tables had blank lines between rows, which stopped them rendering as tables. Those were removed with no change to the text.
- Kiro produced three palette mockups with computed contrast ratios (all pass WCAG AA for text) and a document comparing tools and Kiro features against the judging criteria.
- Issues Kiro flagged: OD-17 and OD-25 point in different directions (Frankenstein versus a second app for Skeleton Crew), the reminder in OD-22 only works while the app is open, required onboarding could block judges (HC-4), and Best Startup and Best Kiro Crew App have conditions the team must meet.
- Nishita chose palette D (Soft lavender) from six mockups after asking for a simpler layout and more options. Color values are recorded in the design appendix (OD-24 decided).

### 2026-11-20 · Yash · Kiro Crew research and branch review
- Asked Kiro's documentation sub-agent how Kiro Crew differs from the IDE, because Nishita was choosing which to install. It read the kiro.dev Crew pages. Findings: Crew is an open-source personal agent that runs on your own machine, its file-event hooks do not fire, and the docs say nothing about pushing to GitHub or reading a repo's `.kiro/specs/`. Based on that, Nishita uses the IDE. This is documentation research only. We have not run Crew, so the checklist row stays "Not used yet".
- Used Kiro to read Suchith's literature review (`docs/research/Project_Resilience_Literature_Review_Answers.md`, branch `dev-sp`) against the brief. Not yet merged into `main`.
- A git credential failure stopped a fetch mid-session. We used a per-command token instead. This is a workflow problem, not a Kiro feature.

### 2026-11-21 · Yash · Folding Nishita's design changes into design.md, one item at a time
- Nishita's Kiro session left a change list (an appendix) and some draft tables in `design.md`, marked "draft for Yash's review". Yash worked through them with Kiro one item at a time: Kiro read the current design, wrote a review (problems, a proposed change), and applied the edit only after Yash said yes. Items: required onboarding, "What got in the way", trend labels, wearables removed, intake and suggested plans, handoff preparation, night view, then the R13 and R14 draft tables.
- Kiro found real problems in the drafts: a duplicate note column, a one-tap save that would break a NOT NULL rule, no draft state for pre-filled intake data, no non-text contrast token, and undefined trend areas. Each fix is in the design. Kiro also computed the palette contrast ratios and found Suchith's night-view figures correct.
- Kiro found that making the repo public would still expose the full case study through git history, even after the file is moved. This is recorded as OI-21 for the team.
- A sub-agent was asked to do the whole update first. Its report said the design and this log were updated, and neither was. Kiro caught it by checking the files (`git status` showed no change). Lesson: verify a sub-agent's claims against the files before relying on them.
- Questions that are product or privacy decisions were assigned to Nishita on GitHub issue 1 with safe defaults, so the design stays safe until she answers.

### 2026-11-21 · Yash · Reviewing Suchith's second literature review
- Kiro fetched the new commit on `dev-sp`, read the 424-line V2 against the brief and against Kiro's own review of V1, and posted a GitHub commit comment with the findings.
- Kiro recomputed the palette contrast ratios and found one wrong claim in V2: it said body text meets WCAG AAA, but secondary and label text is 6.4 to 6.8 to 1, so only primary text meets AAA and every pair meets AA.
- A first attempt to post the comment failed because Kiro used a guessed commit hash. The error was visible and nothing was posted. The second try used the real hash.
- The V2 finding that the four checks are untested expert consensus changed the design: the checks now always show a fixed "contact the clinician for a new or sudden change" step.

### 2026-11-21 · Yash · License and ownership options for Nishita
- Nishita wants to protect her idea and our code, while the hackathon requires a public repo with an open-source license. Kiro compared AGPL-3.0, Apache-2.0 and MIT against the official rules text and wrote a plain-language decision page for her, with an answer sheet. The page is kept privately.
- Kiro searched for Kiro's terms on who owns generated code and found only secondary articles, so the page lists it as a question to verify and does not claim an answer.
- Two search calls first went out with no query because the search tool had to be loaded before use. They failed visibly and were repeated correctly.

### 2026-11-21 · Yash and Nishita · Handoff decision (OD-27)
- Nishita was present for a walk through her open decisions, one at a time. Kiro gave context and a concrete example for each. On the first one (who confirms a handoff), Nishita changed the question: the purpose of a handoff is that missed work gets finished and new information reaches the next caregiver, not that a different person confirms it.
- Kiro split her idea into three sub-questions with options and a recommendation (what carries forward, how information reaches the profile, whether to keep a read step). Nishita answered each. Kiro raised that declined tasks must carry forward as information only (not as a to-do that pushes against the person's choice) and that medication items must never carry forward as "give later".
- Following the rule agreed in Nishita's earlier session, Kiro listed every file it would change and waited for approval before editing. Files changed: requirements (R5.8 to R5.10, new R5.14, J1, J3, OD-27), design (handoff tables, carry-forward, read receipt, profile notes, Property 4, API, components, seed), steering definition of "handoff", and Nishita's case study (section 7.1 and the tables), at her request.
- A new tick-to-profile path is safe by design: owner or family caregiver saves directly, a helper's note needs one tap, and medication wording is refused and sent to Care instructions.

### 2026-11-21 · Yash and Nishita · Decisions 2 to 7 applied
- Nishita answered six more design questions with Kiro giving context and a concrete example for each: care circles and invites, consent and guidance, support level on more statuses, doctor visits and clinician accounts, progress trends, and who approves a suggested plan. The answers are OD-28 to OD-33.
- Nishita changed two of Kiro's proposals. On consent she preferred that guidance cards use the profile, because everyone in a care circle is already approved, and Kiro revised its recommendation (B+) after checking HIPAA and the FTC Health Breach Notification Rule. On trends she wanted task independence included and neutral, positive wording, and Kiro adjusted its earlier choice to leave support level out. Kiro added guardrails: positive wording must not hide a real change, and the escalation notice still comes first.
- Kiro also asked what "responses" meant in her requirement instead of guessing. It meant support level, which is now its own area, "How tasks were done".
- Rule from her earlier session kept: Kiro listed the files it would change and waited for approval before editing. Files: requirements (R2, R4, R7, R8, R9, R13, R15, OD-28 to OD-33), design, two steering files, this log, and GitHub issue 1.
- Not verified: Kiro could not re-run the spec format validator in this session. References were checked by search.

### 2026-11-21 · Yash · Hosting research (Vercel, Supabase, Netlify)
- Kiro read the official Vercel Terms of Service, the Hobby plan page, Supabase's pricing page and Netlify's pricing and credit pages before the team chose hosting. It found that Vercel Hobby is non-commercial only and can be disabled without notice, that Supabase Free pauses after a week of inactivity, and that Netlify Free pauses every project when its 300 credits run out.
- Kiro changed its own advice twice. It first recommended Vercel Pro and Supabase Pro. After Yash picked Netlify Free, it checked Netlify's current pages and reported the credit and deploy-block risks instead of recording the choice. The decision is logged as OD-34 and is still open.
- Kiro says what it did not verify: checkout prices, Netlify's current commercial-use terms, and whether the reported false deploy blocks are fixed.
- Housekeeping: Yash is moving to a new MacBook, so everything was pushed to `main` first.

### 2026-11-23 · Yash and Nishita · Scope walk-through (OD-35)
- Kiro walked the team through five scope-cut options one at a time, with the context and a video example for each. Nishita answered the first two cuts and the last, and Yash answered the other two.
- Nishita turned a plain "customization" option into a better design. She pointed out that the behavior bar belongs to the person, not each caregiver, and asked whether the app could suggest bar tags from the intake. Kiro separated what is safe (suggestions that only reflect what the caregiver reported, through a lookup table she writes) from what is not (predicting behaviors from the profile or condition). She chose the safe version and asked for it to update as the person uses the app, which became live add and hide cards that the owner confirms.
- Kiro flagged two things it would not do silently. Cutting the progress tiles to status counts would have made a checklist count the headline, which R8.4 forbids. Choosing "all five tiles" means "choices offered" needs a definition, so it was assigned to Nishita.
- Because the team kept almost everything in P0, Kiro asked for a fallback order and a Dec 1 checkpoint instead of overriding the choices.
- The scope is recorded as OD-35 in the requirements, with the decisions table in the design. New: a lookup table of bar-tag hints, evaluation of bar flags on read (no background job), and Property 27.
- Not verified: Kiro could not re-run the spec format validator in this session. Counts and numbering were checked by search.

### 2026-11-23 · Yash · tasks.md written and checked against the requirements
- Kiro wrote `.kiro/specs/mvp-requirements/tasks.md` directly (not through a sub-agent, after an earlier sub-agent reported edits that were not in the files): 8 groups, 63 sub-tasks, each with an owner, a "Done when" check and requirement references, plus fallback tags for the order agreed in OD-35 and a Dec 1 checkpoint.
- Kiro checked coverage with a script. The first run of the script was wrong (it skipped the requirement lines and mishandled IDs ending in an underscore), which made it report everything as missing. After fixing the script, it found real gaps: the reading-level check, the privacy and "no silent change" rules, the browser smoke test, and a few criteria. They were added to the tasks. P-5 and P-6 are left out on purpose because the forum and wearables are not built.
- Not verified: Kiro could not run the spec format validator in this session. The plan follows Kiro's task format (numbered checkboxes, nested sub-tasks, requirement references, `*` for optional tests), but that was not machine-checked.

### 2026-11-23 · Yash · Task 0.1 done, plan extended for Kiro features and bonus prizes
- Task 0.1 (toolchain) ran with Kiro: it found that Node 26 is now the current LTS and that Next.js 16.4.6 needs only Node 20.9 or later, so the installed Node works and `.nvmrc` pins major 26. It found the Docker daemon was not running (Docker here runs through Colima), started Colima with 4 CPUs and 6 GB, and installed the Supabase CLI 3.3.0 from Homebrew. All three "Done when" checks passed.
- Asked whether we cover every point and bonus prize, Kiro compared `tasks.md` with the rules and Nishita's judging notes and found gaps: the custom safety-reviewer agent, the MCP test, the powers check and a CLI, Web and Crew comparison were in the design but had no tasks, and all property tests were marked optional even though property-based testing is a judged topic. Tasks 0.13 to 0.15, 6.9 and a bonus-prize group were added, and the access property tests (1.9) became required.
- Kiro noted two things we should not do just to look complete: write the social post with AI (it is judged on original thinking), and claim Best Startup without a real startup and website. It also said it does not know what counts as a Kiro Crew app and that Crew is not yet tested here, so the Crew bonus has a go or no-go at the Dec 1 checkpoint.

### 2026-11-23 · Yash · Task 0.2: scaffolding the app
- Kiro scaffolded Next.js in a temporary folder first, not in the repo, so nothing already there could be overwritten, then reviewed every generated file before copying.
- The generated `AGENTS.md` tells coding agents to read the Next.js docs that ship inside `node_modules` before writing code. Kiro treated it as a workspace rule and read those docs. They showed that `cacheComponents` (turned on by the generator) is opt-in in Next 16 and adds rules for reading a signed-in session, so Kiro switched it and `partialPrefetching` off for this build. The same docs explained a failing type check: route types such as `LayoutProps` are generated by `next dev`, `next build` or `next typegen`, so the `typecheck` script now runs `next typegen` first.
- Kiro also removed the generator's automatic dark mode, because the night view is not allowed to appear before the Dec 1 checkpoint, replaced Google-hosted fonts with system fonts (no external request, works offline), and fixed `.gitignore` so `.env.example` is committed but `.env*` is not.
- It checked the page in headless Chrome at 360 px wide and viewed the screenshot. Its first type check failed because it ran before the types existed. This was a script-ordering mistake, found and fixed by testing from a clean state.

### 2026-11-23 · Suchith · First agent hook: usage-log reminder on Stop
- Suchith asked for a hook that logs Kiro usage to docs/kiro-usage-log.md after each session's work, following the kiro-usage-log steering. Used the introspect sub-agent and the createHook tool schema to confirm the available triggers and actions from kiro.dev before writing anything.
- Chose a `command` action on the `Stop` trigger, not an `agent` prompt action. The docs say command actions are faster and cost no credits, and a Stop hook that injects a prompt every turn risks an infinite loop (each Stop re-prompts), so the hook runs a shell helper instead.
- First version had a path bug: it computed the repo root one level too deep, so the log path pointed at a file that did not exist and the hook fired on every Stop. The misfire on a fresh log surfaced it. Fixed the path and replaced a 90s mtime window with a small state file that nags at most once between log writes (it resets whenever the log is updated). Tested against the real path with no env overrides; it nags once on a no-log turn then stays quiet, so it cannot loop.
- The createHook tool said the hook is active on the next session start, but it fired in this session too, which is how the path bug was caught. Edits to the shell helper take effect on the next Stop with no restart, since the hook runs the script fresh each time. The author name was inferred from git config (suchithpinreddy) and flagged to Suchith to confirm or correct.

### 2026-11-23 · Suchith · tasks.md updated with dependency graph and property annotations
- Used the feature-requirements-first-workflow sub-agent (tasks preset) to update `.kiro/specs/mvp-requirements/tasks.md` and create the missing `.config.kiro` (workflowType: requirements-first, specType: feature). The orchestrator dispatched the sub-agent; it read the existing tasks, requirements and design before editing.
- What the sub-agent did: added an Overview section, a Notes section, and a Task Dependency Graph (32 execution waves covering 72 incomplete leaf tasks); annotated every property-test task with its design property number and letter (A to Z, AA) with a one-line description; added task 5.3 (optional property tests for progress and patterns, covering properties J, N and W). Tasks 0.1 and 0.2 stay complete; all existing descriptions, owners and requirement references are unchanged.
- What worked: `validate_spec_format` reports no issues after the update. The sub-agent completed the full update in one pass.
- The author name was inferred from git config (suchithpinreddy) and flagged to confirm or correct.

### 2026-11-23 · Yash · Task 0.3: local database, and two things Kiro found on the way
- `supabase init` with Postgres 17, with the services P0 does not use switched off (realtime, storage, edge runtime, analytics) and the SQL seed disabled, because our seed is a script. Folders for migrations, tests, `seed/` and `content/library/`, the `db:*` scripts, and a placeholder pgTAP smoke test.
- The first `supabase start` failed with "No space left on device". Kiro traced it to the Docker VM's own disk, which was full of Yash's other projects (101 images, 70 volumes), not to the Mac, which had plenty of room. Kiro did not delete or prune anything, because some images were built locally and some volumes may hold databases, and asked first. Yash chose a separate Colima VM for this project.
- Kiro's first attempt to create it was interrupted, so it checked the actual state before repeating anything: the new VM was already running and the old one had not stopped. It stopped the old one (not deleted) and confirmed the new one was empty with 56 GB free.
- Security finding: the local database, API and Studio listen on every network interface. Kiro confirmed it by connecting to the Mac's own network address, with the firewall off. It set Docker's default publish address to localhost for this VM and tested it. That had no effect, because the Supabase CLI and Colima's generated forwarding rules both bind to `0.0.0.0`, and Colima rewrites its config at each start. Kiro did not turn on any system firewall setting. The risk and the mitigation (stop the stack or enable the macOS firewall on untrusted networks) are in the README. All data is fictional.
- Kiro's first guess was that a Docker setting would fix the exposure. It tested the guess and it was wrong.

### 2026-11-23 · Yash · Task 0.4: shared standard texts
- Kiro collected the exact wording already in the requirements and steering (the disclaimer from section 8.1, the escalation notice from S-3, and the rest from individual requirements and decisions) and wrote `src/content/standard-texts.ts` with every text marked as a draft and its source named. It invented no safety wording. The few labels that had no source (such as the prompt for judgmental words) are marked as drafts for Nishita.
- Kiro wrote a review script that prints each text with its source and a reading grade, writes a page Nishita can read on GitHub, and fails if any text is copied into other code. It tested the check by planting a copy: the script exited 1, then 0 after the copy was removed.
- Reading level: two safety texts and two support-level descriptions score above grade 8. Kiro tried plainer wording for each. The support-level descriptions improve a lot, but the escalation notice and the disclaimer stay at about 10 or above because words like "emergency", "injury" and "medical advice" cannot be dropped. Kiro left the requirement wording as it was and put the choice to Nishita.
- Disclosure: after the first run, Kiro raised the minimum for grading from 5 to 8 words, because a six-word banner scored 11.1 only from word length. That removed one flagged text, and the report says that short texts are not graded. Task 0.4 stays unticked until Nishita decides.

### 2026-11-23 · Yash · Task 0.9: CI checks, tested on GitHub
- Kiro built a GitHub Actions workflow with two jobs (checks, and a secret scan over the full git history), a banned-wording scan, a dependency-license scan, a unit-test runner (Vitest) and a gitleaks config with our own rules. Actions are pinned to full commits, and the gitleaks download is verified against its published checksum.
- Testing found three of Kiro's own mistakes before CI did. (1) Its first custom secret rule matched across a line break and flagged empty `DEMO_PASSWORD_*=` lines in `.env.example` as secrets, found by scanning the git history as a baseline; the rule was fixed. (2) A first planted-secret test did not catch a fake key made of sequential text, because gitleaks ignores obvious placeholders; Kiro confirmed random-looking values are caught and used a custom-rule fake for the real test. (3) A command that ran `rm -rf ./*` in a temporary folder stopped at a zsh confirmation prompt; the folder was new and empty, so nothing was lost, and Kiro stopped using that pattern.
- It also stopped a hang and a dependency conflict: `npx` waiting for a prompt, and Vitest 5 needing newer Node types than the generator's `@types/node` 20. Kiro matched the types to the Node 26 runtime instead of forcing the install.
- The done-when test ran on GitHub. A clean pull request passed both jobs. A second pull request with a fake secret and a banned phrase failed the secret scan and the wording scan, and was closed and deleted.
- Not solved: the repository is private on a free plan, so GitHub cannot require these checks before merging. Kiro said so in the plan, README and task notes.
- Kiro reviewed Suchith's pull request #3 and checked his usage-log hook against Kiro's documentation through the documentation sub-agent. The hook format and the `Stop` trigger are documented. Kiro's first reading of the pull request's `design.md` diff was wrong (it looked like testing items were deleted); it checked the file and found they had only moved, so nothing was lost.

### 2026-11-23 · Yash · Repository layout decision (OD-36)
- Yash asked whether to split the repo into `frontend/` and `backend/` folders. Kiro checked the design first and found there is no standalone backend server (browser to Next.js to Supabase with the user's token), so a second project would mean a second host, an API and another login path. It recommended one app organized by owner, with a `CODEOWNERS` file and a `src/server` folder guarded by `server-only`. Yash accepted, and the decision was recorded in the requirements, design, steering, README and CODEOWNERS.
- Kiro tested the guard instead of assuming it. Its first probe passed when it should have failed, because Next.js treats folders that start with an underscore as private and never built the probe route. Kiro caught that, renamed the folder and reran: a Client Component importing server code now fails the build, and a Server Component importing it builds.
- A related catch: the real `server-only` package throws outside the Next.js build, so Vitest would fail on any server module. Kiro added a test stand-in and checked it with a temporary test.
- A mistake of Kiro's own: it wrote the first version of the documentation edits in an unquoted shell heredoc, so the shell tried to run every backtick-quoted name as a command. All of those commands failed harmlessly, but the backticked words were dropped from the text. Kiro noticed the empty table cells in the output, discarded the five damaged files and redid the edits with a quoted heredoc.
### 2026-11-23 · Nishita · Evidence wording, hackathon-rules research, legal drafts
- Kiro read the status, gate decision and claims sections of Suchith's second literature review (not the whole 424 lines) and changed the case study to match: the four checks are our own untested list with a fixed "contact the clinician" reminder, no DICE name, "soft palette" instead of "calm palette", night-view readability marked untested, and a short summary of what the review found.
- Kiro fetched the official Kiroween rules to answer licence and ownership questions in plain language. The rules say entries stay the entrants' property, with a licence to the sponsor for judging and a right to promote entries and use names and likenesses for three years.
- Kiro drafted the files in `docs/legal/`: a protection checklist, the official AGPL-3.0 text (downloaded from gnu.org), notices wording, and a team agreement outline. These are drafts for the team and a lawyer, not legal advice. OD-18 stays open until all three agree.
- Kiro made PDF and Word copies of the case study. The first Word conversion silently dropped every table. Kiro noticed by counting tables in the file, then rebuilt it. The PDF vanished from the Desktop once and was regenerated.
- Kiro built the six-palette mockup page after Nishita said the first one was too wordy. It computed contrast ratios for each pair rather than estimating them.

### 2026-11-23 · Yash · Task 0.8: safe logger and error references
- Kiro read P-4, E-8 and the design's logging rule, then built a logger where each field has its own pattern (ids must be UUIDs, `route` must look like a path, `code` must be upper-case letters). A value that does not match is replaced with `[redacted]`, and a field not on the list is dropped, so there is no field that can carry a note.
- The error helper returns a reference and never reads the error's message or stack, because database errors can contain row values. Kiro left the on-screen sentence out of server code so the wording stays in the shared texts file that Nishita owns.
- Kiro added an ESLint rule against `console` in `src/` and tested it with a probe file that failed lint, then removed the probe. Seven tests include a sentence about a person's bath and ring, put into every field and the event name, and none of it reaches the output.
- Suchith's review found a gap Kiro's tests missed: the `route` pattern let a space-free path such as `/people/margaret-bath-ring` through, because the sample note had spaces. Kiro replaced the patterns for routes, codes and events with fixed lists, added space-free sentinels with a distinctive token, and checked that the old pattern fails the new tests.

### 2026-11-23 · Yash · Why Kiro blocked a pull request approval
- Yash said "approve" for Suchith's PR #3, but Kiro's own permission check blocked `gh pr review --approve`, and a later attempt to read a Kiro settings file. Kiro did not try to get around it. It asked the documentation sub-agent, which traced the block to the "Approve for me" permission mode: a model judges actions not covered by a rule, and an approval that posts to GitHub in Yash's name was judged unsafe. The docs do not say whether a chat message counts as permission.
- Yash switched the chat to Supervised mode, approved the command when prompted, and the approval was posted. This works as a second confirmation for every GitHub action.
- Yash also asked to protect `main`. Kiro checked again: GitHub refuses branch protection and rulesets on a private repository on a free plan (HTTP 403), even though it shows the "isn't protected" banner. Yash chose to keep the current setup (the red "Review rule" check as a stop sign) rather than pay for GitHub Pro.

### 2026-11-23 · Yash · Task 0.11: five-person security-rule harness
- There were no app tables yet, and task 1.1's done-when depends on this harness, so each task waited on the other. Kiro showed Yash two options. He chose a temporary fixture that exists only during the test run, so 1.1 stays its own task.
- Kiro built a harness that creates the owner, family caregiver, professional helper, non-member and removed member, signs each in through the real Auth API, and reads keys only from `supabase status`, refusing any URL that is not local. A pgTAP check fails if any table has row-level security off. A new CI job runs both against a local database in the runner.
- Kiro tested that the tests can fail. A planted table without row-level security failed the pgTAP check, and an open policy made the non-member and removed-member reads fail. It also checked that no test users or tables were left behind.
### 2026-11-23 · Suchith · Design refreshed for consistency with tasks.md
- Used the feature-requirements-first workflow sub-agent (design phase) to update `.kiro/specs/mvp-requirements/design.md` so it stays consistent with the latest `requirements.md` (OD-27 to OD-35) and the updated `tasks.md` (dependency graph, property annotations, phases 7 and 8).
- What changed: updated the header status and OD range to OD-35; removed the resolved G1 steering note; aligned the Suggested P0 Build Order with `tasks.md` phases, dates and task numbers (added a Tasks column and phases 7 and 8); added a property-to-task mapping table to Testing Strategy (27 properties mapped to their implementing tasks); updated the Kiro Usage Plan with task references and current status (hooks used, sub-agents used, others not yet); made the Deployment section host-agnostic since OD-34 is open (chosen direction: Netlify Free with Supabase Pro, not Vercel); updated risk R-2 title and the architecture diagram label; replaced Vercel-specific references with host-neutral ones throughout.
- `validate_spec_format` reports 18 warnings (not errors) — the same false-positive "missing Validates" warnings documented on 2026-11-19. Every property has a `**Validates:**` line; the validator does not detect it even after adding a blank line before each `**Validates:**` line to make it a separate paragraph. The cause remains unresolved; the warnings are accepted as known false positives.
- The author name was inferred from git config (suchithpinreddy). Flag to confirm or correct.

### 2026-11-23 · Suchith · Requirements refreshed for consistency with design and tasks
- Used the feature-requirements-first workflow sub-agent (requirements phase) to update `.kiro/specs/mvp-requirements/requirements.md` so it stays consistent with the refreshed `design.md` (OD-27 to OD-35, 27 correctness properties) and the updated `tasks.md` (32-wave dependency graph, property annotations, tasks 0.1 and 0.2 done).
- What changed: updated the status block to reflect that design and tasks exist and implementation has started; updated the section-10 decided/open summary to include OD-27 to OD-35 and list OD-34 (hosting) as open alongside OD-18 and OD-21; clarified R6.2 so "What happened" applies to the form while a bar-saved observation may have an empty behavior until finished (resolves design gap G20); added the safety framing to R1.4 and R6.9 that the four checks are informed by expert consensus and not validated or effective, plus a fixed non-switchable clinician-contact step; updated the next-steps and review-checklist sections to reflect completed work and remaining open items.
- `validate_spec_format` reports no issues after the update.
- The author name was inferred from git config (suchithpinreddy). Flag to confirm or correct.


### 2026-11-23 · Suchith · Fixes for review comments on pull request #3
- Kiro read Yash's review on pull request #3 and applied the three requested fixes: merged `main` into `dev-sp` and kept both sets of usage-log entries, changed the "2026-11-24" refresh dates to 2026-11-23 in the design, requirements and usage log, and updated the stale task-status statements (done: 0.1, 0.2, 0.3, 0.9; 0.4 built and waiting for Nishita's wording).
- The task 0.3 and 0.9 entries moved out of wave 0 in the dependency graph. Wave 0 now lists 0.4, 0.5, 0.8 and 0.15.

### 2026-11-24 · Suchith · Usage-log hook follows the new per-entry folder
- PR #14 moves new usage-log entries into `docs/kiro-usage-log/`. The Stop hook from PR #3 only watched the mtime of `docs/kiro-usage-log.md`, so after that merge it would have nagged every turn or sent the agent to the old file.
- Kiro changed `usage-log-reminder.sh` to watch the newest mtime of the old file and every `*.md` in the folder (if it exists), and reworded the reminder to say "a new file in the folder if it exists, otherwise append". It works before and after #14 merges.
- Kiro tested it with temporary paths: a new entry file resets the state, a quiet turn nags once, then stays quiet, and the nag output parses as JSON. A first test of mine failed because of its own setup, not the script.
