# Kiro Usage Log

Running record of how we use Kiro to build Project Resilience. It is the source for the "how Kiro was used" write-up that Kiroween 2026 requires (requirement HC-7). Judges score Technological Implementation on how well and how variedly we use Kiro, so we record what we did, what worked, and what did not.

Rules for this file:
- Add an entry when you use a Kiro feature in a meaningful way, or when Kiro changes a decision. Short is fine.
- Be accurate. Record non-use and failures too. Do not claim a feature we did not use.
- Newest entries go at the bottom of the Log section. Use the date (YYYY-MM-DD) and your name.
- Do not paste patient data, credentials or API keys.

## Coverage checklist

Update the status as we go. The write-up needs one paragraph per topic, including topics we did not use.

| Topic | Status | Notes |
|---|---|---|
| Kiro IDE | Used | Main environment so far. |
| Kiro CLI | Not used yet | |
| Kiro Web | Not used yet | |
| Kiro Crew | Not used yet | |
| Spec-driven development (requirements, design, tasks) | In progress | Requirements and design drafted (design not yet reviewed by the team). Tasks to come. |
| Vibe coding (for comparison) | Not used yet | Note where we choose vibe over spec, and why. |
| Steering docs | Used | Four always-on files: usage log, product safety, terminology and copy, tech stack and workflow. All in `.kiro/steering/`. |
| Agent hooks | Not used yet | |
| Custom agents | Not used yet | Sub-agents built into Kiro were used. See log. |
| MCP | Not used yet | |
| Property-based testing | Not used yet | Candidate properties are listed in the log entry of 2026-11-19. |
| Kiro powers | Not used yet | |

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
