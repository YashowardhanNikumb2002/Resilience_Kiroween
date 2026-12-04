# Design Document

Thistled Hearth, MVP design. Spec: `mvp-requirements`. Requirements source: `requirements.md` in this folder (R1 to R17, NFR-*, S-*, A-*, P-*, E-*, HC-*, journeys J1 to J7, OD-1 to OD-26). Status: DRAFT for team review. No code, schema file or `tasks.md` exists yet. Table and column names below are design names, not final migrations.

Reading guide: sections 1 to 8 are the design. Section 9 (Correctness Properties) and section 11 (Testing Strategy) are the test basis. Section 17 maps every requirement to a design element. Open items are in section 16 and gaps found in `requirements.md` are in section 18.

---

## Overview

### Goals
1. Deliver the P0 core demo end to end (journey J1, with J2 as the pitch highlight) on a mobile-width installable web app.
2. Enforce authorization, history and audit in the database, so a UI bug cannot leak or change a record (R2, NFR-6).
3. Keep guidance grounded: every guidance response comes from an approved library entry, with uncertainty and escalation text (R7, S-2, S-3, S-7).
4. Keep facts, patterns and suggestions visibly separate (S-5), and keep clinician instructions separate from anything software writes (R3.5, S-10).
5. Stay inside the hackathon rules: public repo, `.kiro/` committed, working free app until Jan 29, 2027, fictional data only (HC-1 to HC-12).

### Stack decision (resolves OD-16)
Decided by the team on 2026-11-19: Next.js (App Router), TypeScript, Tailwind CSS, Supabase (Postgres, Auth, Row Level Security), and Netlify for hosting (Vercel until OD-34 was decided on 2026-11-25). Installable web app through a web manifest. Mobile-first at 360 px.

| Requirement driving the choice | How the stack meets it |
|---|---|
| R2, NFR-6: authorization at the data layer | Postgres Row Level Security (RLS) policies evaluated for the signed-in user's JWT. |
| R2.8, NFR-8: audit not controlled by the client | Database triggers and SECURITY DEFINER functions write `audit_log`. |
| R7, NFR-9: retrieval and provenance | Approved library lives in Postgres next to the data. Guidance runs in server code. |
| NFR-4: 3 s usable, 2 s save | Server components, few queries per screen, Netlify functions and Supabase in the same region (to verify at setup). |
| NFR-1, NFR-13: mobile web | Tailwind, responsive layout, web manifest. |
| Short window (about 13 days remain as of 2026-11-21) | One repo, one language, managed auth and database, no servers to run. |

The steering file `.kiro/steering/tech-stack-and-workflow.md` still says "proposed, not decided". It needs updating once this design is approved (gap G1).

### Scope tiers (RD §15.1, requirements section 6)

| Tier | Design coverage |
|---|---|
| P0 | Auth, care circle, roles, consent, audit (R2). Profile (R3). Required onboarding (R1). Tasks with "What got in the way" (R4). Shifts and handoffs (R5). ABC (R6). Scenario-card guidance with red-flag rules (R7 core). Basic progress (R8 basic) and the AI week summary (R8.14 to R8.28, OD-46). Demo data (R12). Clinician-recommended items entered by a caregiver (R13). Log a moment: the record, the safety notice and the tips on one screen (R14, OD-44). Intake and editable routine (R15). Night view, color and info points (R17). The team may move some of these to P1 (see the scope options in the build order). |
| P1 (order from requirements) | Live AI guidance over the approved library, then pattern cards (R8.8), trend labels (R8.11), suggested day or week plans (R15.3), profile proposals (R3.7), manual doctor-visit records (R9), clinician login (R13.9), caregiver self-report (R8.10). |
| P2 | Read-only forum preview (R10), seeded and flagged as sample, built last and cut if behind (OD-11). Wearables (R11) are on the roadmap and are not built (OD-12). A future version needs an opt-in iOS companion app, because a browser cannot read HealthKit (RD §11.2). |

Tables for P1 and P2 are described here so the schema leaves room, but they are built only after P0 works end to end (steering rule).

### Assumptions
- A1. One hosted environment serves the demo. Local development uses the Supabase CLI local stack.
- A2. The demo has one seeded fictional care circle. Circle creation by new users is not in P0 (gap G13).
- A3. Sign-up is email and password, and only together with a valid invite code (OD-39). Invitations are a code or link the owner shares by hand, because notifications are out of scope (section 1.4 of requirements).
- A4. Progress, patterns and guidance run as server code on request. There are no background jobs, except the keep-alive and health-check jobs in section 13.
- A5. English only (HC-11). Reading level is checked by review, not by tooling.
- A6. Times are stored in UTC and shown in the circle's time zone (`care_circles.time_zone`).
- A7. The AI provider is OpenAI with `gpt-6-luna` (OD-43, closes OI-6). The AI card-match path (R7.16 to R7.18) is behind a flag that is off by default. Nothing else in P0 depends on it, and the cards work without it. The AI week summary (OD-46) uses the same provider behind its own flag, and the Trends screen works without it.

---

## Architecture

### System diagram

```mermaid
flowchart LR
  subgraph Browser["Browser (installable web app, 360 px first)"]
    UI["React UI + Tailwind"]
    Draft["Local draft store (IndexedDB)"]
    Static["Static safety content bundle: disclaimer, escalation text, keyword red-flag rules"]
  end

  subgraph Netlify["Netlify (Next.js App Router via OpenNext)"]
    SC["Server components (reads)"]
    RH["Route handlers (writes, guidance, ack)"]
    GD["Guidance module (cards, red flags, P1 AI adapter)"]
    LOG["Safe logger (allow-listed fields only)"]
  end

  subgraph Supabase["Supabase project"]
    AUTH["Auth (JWT)"]
    PG[("Postgres + RLS")]
    FN["SECURITY DEFINER functions + triggers"]
    LIB[("Approved knowledge library: knowledge_sources, scenario_cards")]
    AUD[("audit_log (append-only)")]
  end

  Scripts["Seed / reset / maintenance scripts (run by Yash, local or CI)"]
  AI["P1 only: AI model provider (not decided)"]

  UI --> SC
  UI --> RH
  UI -. "keeps drafts" .-> Draft
  UI -. "renders safety text without server" .-> Static
  SC -->|"user JWT from cookie"| PG
  RH -->|"user JWT from cookie"| PG
  RH --> GD
  GD -->|"select approved only"| LIB
  GD -.->|"P1, consent required, minimal context"| AI
  PG --- FN
  FN --> AUD
  UI --> AUTH
  Scripts -->|"service-role key, never in browser or Netlify runtime"| PG
```

Key rules shown in the diagram:
- Browser and server code talk to Supabase with the **signed-in user's JWT**, so RLS applies to every query. The browser holds only the public (anon/publishable) key.
- The **service-role key is used only by scripts** (seed, reset, library import). It is not set as a Netlify environment variable and not present in any `NEXT_PUBLIC_*` variable.
- **Audit entries come from triggers and SECURITY DEFINER functions**, never from client-supplied rows. `authenticated` has no INSERT, UPDATE or DELETE right on `audit_log`.
- Guidance runs in a server module. It reads only `approved` library rows (R7.3) and never reads forum tables (R7.5).

### Guidance request flow, including fallback and P1 AI

```mermaid
flowchart TD
  A["Caregiver taps Log a moment (one tap from any screen); the safety notice is at the top"] --> B["Moment button tapped or a few words typed; the record is saved first"]
  B --> RF1["Client: keyword red-flag rules from static bundle"]
  RF1 --> N1["Safety notice always at the top; turns urgent orange if matched (S-3, R14.6)"]
  B --> S1["POST /api/guidance"]
  S1 --> RF2["Server: keyword rules + record-based rules (fail closed)"]
  RF2 --> C{"Any confirmed field usable for guidance?"}
  C -- "no" --> M1["Deterministic card match, library text only. Label: General guidance only (no field marked usable, or consent revoked)"]
  C -- "yes" --> M2["Deterministic card match + personalization from profile fields. Show Context used"]
  M1 --> Z{"P1: AI enabled and AI opt-in present?"}
  M2 --> Z
  Z -- "no (all of P0)" --> OUT["Render card response (R7.2)"]
  Z -- "yes (P1)" --> AI1["Build minimal prompt: approved source summaries + minimal context"]
  AI1 --> AI2["Model call with timeout"]
  AI2 --> V{"Output validator passes?"}
  V -- "yes" --> OUT2["Render AI response, label Suggestion, every option cites an approved source"]
  V -- "no, timeout or error" --> FB["Fallback: card response + note that live guidance is unavailable (R7.13)"]
  OUT --> P["record_guidance_request() provenance row + audit entry (R7.12)"]
  OUT2 --> P
  FB --> P
  P --> ABC["Offer: record what happened as an ABC entry (R7.11)"]
```

If no approved card matches, the module returns the general safety and escalation card (R7.4). It never builds an ungrounded answer.

### Key design trade-offs

| Decision | Chosen | Alternative | Reason and cost |
|---|---|---|---|
| Authorization location | RLS in Postgres, plus UI hiding for usability | Checks only in Next.js code | R2.2 and NFR-6 require enforcement at the data layer. RLS survives a forgotten check in a route. Cost: policies are harder to write and debug, and need their own tests (section 11). UI checks stay as convenience, not as the control. |
| Role source | Look up `memberships` on every query (inside `is_member` and `has_role`) | Put roles in JWT claims | A JWT is valid until it expires, so a removed member would keep access. A live lookup ends access at once (R2.5). Cost: one indexed lookup per policy check. |
| Guidance order | Scenario cards first (P0), AI over the same library later (P1) | AI first | Cards are deterministic, testable and reviewable by Nishita. The provider is undecided and its terms are unverified (HC-9). Cards are also the R7.13 fallback, so they must exist anyway. Cost: less flexible wording until P1. |
| Audit store | Relational append-only `audit_log` table | Event log as the source of truth (event sourcing) | The owner needs a readable audit list (R2.9). Event sourcing would force every read model to be rebuilt from events, which is too much for the time left. Cost: audit and data can in theory diverge. Triggers in the same transaction prevent that. |
| History | Generic `record_versions` table with JSON snapshots | A `_history` table per entity | One trigger function covers all tables. Cost: weaker typing in history, and history rows must carry `circle_id` for RLS. Section 4 gives details. |
| Vector search | Not used in P0. pgvector only if P1 needs it | pgvector from the start | The library is 8 to 15 entries (R7.14). Scenario keys and keyword matching are enough. For P1, all approved entries for the matched scenario can be placed in the prompt. Embeddings add an extension, an embedding provider and a retrieval-quality problem for no P0 benefit. |
| Reads from the browser | Server components read data. Client components call route handlers for writes | Browser calls Supabase directly for everything | Keeps validation, idempotency and error mapping in one place, and keeps logging rules (P-4) easy to apply. RLS still protects every call. Cost: more route handlers. |
| Helper limited access | Row-level flag plus column-limited views | Separate tables for helpers | A `helper_visible` flag on profile fields works with plain RLS. Views with `security_invoker` hide columns. Cost: each view must be tested (property C). |

---

## Components and Interfaces

### Repository layout (OD-36)

One Next.js app organized by owner. There is no standalone backend server, because the browser talks to Next.js and Next.js talks to Supabase with the signed-in user's token. The "backend" is the database in `supabase/`, the server code in `src/server` and the scripts. Splitting them into two deployable projects would add a second host to keep alive until Jan 29 (HC-4), an API between the two, and a second login path.

| Folder | Contents | Owner |
|---|---|---|
| `src/app`, `src/components` | Screens, routes, interface parts | Suchith |
| `src/server` | Guidance module, red-flag rules, audit helpers, safe logger, data access. Every module starts with `import "server-only";` | Yash |
| `src/content` | Standard texts and labels | Nishita approves, Yash and Suchith edit |
| `supabase/` | Migrations, security rules, database tests | Yash |
| `scripts/`, `.github/` | Seed, import, scan scripts, CI | Yash |
| `content/`, `seed/` | Guidance library, fictional demo data | Nishita |

The boundary is enforced by the build: a Client Component that imports a `server-only` module fails `next build` (tested 2026-11-23). Unit tests import server modules through a no-op stand-in for `server-only` (`scripts/lib/server-only-stub.mjs`). The service-role key is read only by scripts, never by `src/server`.

### Authorization model (R2, section 1.5 and 1.6 of requirements)

**Roles.** `owner`, `family_caregiver`, `professional_helper`, and `clinician` (enum `circle_role`; the `clinician` login is P1, see R13.9). The person receiving care has no login (OD-3).

**Membership table.** `memberships(circle_id, user_id, role, can_verify_medication, status, invited_by, created_at, removed_at, removed_by)`. A member is active when `removed_at is null`. One active membership per user and circle. `can_verify_medication` is the owner's grant (matrix row "Verify medication administration"; gap G7). It is always true for the owner.

**Access settings per member (R20, OD-44).** Three more owner switches on `memberships`: `can_edit_plan`, `can_see_trends`, `can_see_other_shifts` (booleans, default false), next to `can_verify_medication` (default true for a family caregiver, false for a helper; it is now switchable for family caregivers too). Handoff parts become per member in `member_handoff_sections(circle_id, user_id, section)`, with `section` one of `task_summary`, `good_moments`, `incident_details`, which replaces the circle-wide helper setting of `set_handoff_sharing()`; its rows are copied from the role defaults when the member joins. Only `set_member_access(circle_id, user_id, changes)` writes them: owner only, one audit entry `member_access_changed` with the old and new values. A helper function `has_access(circle_id, switch)` reads the caller's live membership, like `has_role()`. Access is the role plus these switches only; nothing is scoped by the task being done (option A).

**Helper functions** (SQL, `STABLE`, `SECURITY DEFINER`, fixed `search_path`, read `memberships` only so they cannot recurse through RLS):
- `is_member(circle_id)`: true when `auth.uid()` has an active membership.
- `has_role(circle_id, roles[])`: true when the active membership role is in the list.
- `can_verify_med(circle_id)`: owner or family caregiver, or helper with the grant.
- `is_author(created_by)`: `created_by = auth.uid()`.

Policies call these as `(select auth.uid())` style subqueries so Postgres can cache them per statement (performance). `memberships(user_id) where removed_at is null` and `memberships(circle_id, user_id)` are indexed.

**Deny by default.** RLS is enabled with `FORCE` on every table that holds circle data. A table with no matching policy returns zero rows and rejects writes. `anon` has no grants on circle tables.

**No existence leak (E-3).**
- RLS filters rows, so a read of an id outside the user's circle returns zero rows, the same as an id that does not exist.
- Updates on invisible rows affect zero rows and return the same "no access" result as missing rows.
- Route handlers map "zero rows" to one response (`404` with the plain-language "You don't have access" message, R2.3). They never return `403` for one case and `404` for the other.
- Ids are random UUIDs, so they cannot be enumerated.
- Database errors that could echo values (for example unique violations) are mapped to fixed codes. The raw error text is not returned.

**Removal ends access at once (R2.5).** Removal sets `removed_at`. Because every policy looks up `memberships` live, the next query returns nothing. Earlier entries keep `created_by` and stay attributed. The removed user's session may still exist, but it grants nothing.

**Permission matrix mapped to RLS** (R = select, C = insert, E = update, A = approve/confirm; matrix from requirements 1.6). "own" means `created_by = auth.uid()`.

| Capability (table) | Owner | Family caregiver | Professional helper | Policy notes |
|---|---|---|---|---|
| Invite, remove, roles, consent (`memberships`, `invitations`, `consents`) | R, C, E | R (own membership, member list names) | R (own membership) | Writes only through functions that check `has_role(owner)` and write the audit event. |
| Person profile (`person_profiles`, `profile_fields`) | R, E, A | R, E (versioned) | R where `helper_visible` | Helper policy adds `helper_visible = true`. Every edit writes a version row (R3.3). |
| Clinician instructions (`clinician_instructions`) | R, E, A | R | R | Insert and update only through `save_clinician_instruction()`, which requires owner. |
| Clinician-recommended items (`clinician_recommendations`, R13) | R, C, A | R, C (not medication references) | R where `status = confirmed` | Writes only through `add_clinician_recommendation()` and `decide_clinician_recommendation()`. A P1 `clinician` member reads only rows where `clinician_user_id = auth.uid()`. |
| Verify medication administration (`task_entries` with `med_entry_type = administration_verified`) | C | C if `can_verify_medication` (default on) | C if `can_verify_medication` | Insert policy and trigger check `can_verify_med`. |
| Routine template (`routine_templates`, `task_definitions`) | R, E, A | R; ask to add one task if `can_edit_plan` (R4.19 proposed, row below); suggest | R (tasks of own shifts); suggest | Explicit save through `save_routine_template()` (R4.14), which checks `has_role(circle_id, owner)` once `plan_task_requests` exists (R4.19 proposed, task 2.13). Until R4.19 is approved and the table is deployed, it checks owner or `has_access(circle_id, 'edit_plan')` (OD-44, matches OD-42). |
| Task entries (`task_entries`) | R, C, E | R, C, E | R, C, E own | Helper update policy adds `created_by = auth.uid()`. |
| ABC observations (`abc_observations`, `abc_observation_tags`) | R, C, E | R, C, E | R, C, E own | Same pattern as task entries. |
| Caregiver check-ins (`caregiver_checkins`, R18) | own only | own only | own only | `select` policy `user_id = auth.uid()`. No role reads another person's rows. |
| Shifts and schedule (`shifts`, `shift_assignments`, `shift_tasks`, R19) | R, C, E | R time blocks of all shifts; tasks of own shifts, or all if `can_see_other_shifts`; suggest | Same as family caregiver | Only the owner writes, through `save_shift()` (OD-44: family caregivers no longer create shifts). Time blocks (who, start, end) are readable by every member. `shift_tasks` rows are readable for own shifts, or all with `can_see_other_shifts`. |
| Task requests (`plan_task_requests`, R4.19 proposed) | R, decide | R, C own if `can_edit_plan` | R, C own if `can_edit_plan` | A request to add one task. It changes nothing until the owner adds it (as asked or changed) or does not add it. Through `request_plan_task()` and `decide_plan_task_request()`, one audit entry each, no task name. Since task 2.13 `save_routine_template()` is the owner's only. |
| Schedule suggestions (`schedule_suggestions`, R19.6) | R, close | R, C own | R, C own | A short note to the owner about a shift or task. It changes nothing; the owner makes the change herself and closes the note. Insert through `suggest_schedule_change()`, one audit entry each. |
| Member access (`memberships` switches, `member_handoff_sections`, R20) | R, E | R own | R own | Writes only through `set_member_access()` (owner). |
| Handoffs (`handoffs`, `handoff_items`, `handoff_addenda`, `handoff_reads`, `carried_over_items`, `handoff_profile_notes`) | R, C, mark read, close items, add profile note | R, C, mark read, close items, add profile note | R, C, mark read, close items from own shifts, propose profile note, limited fields | Helper reads only through `read_handoff()`, which applies OI-3 (3.7). Only someone on the shift, an owner or a family caregiver writes a shift's handoff. Writes only through the functions below. |
| Guidance (`guidance_requests`) | Use | Use | Use | Insert only through `record_guidance_request()`. A user reads their own requests. The owner reads all in the circle. |
| Progress overview (views) | R | R if `can_see_trends` | R summary only, if `can_see_trends` | Every progress view checks owner or `has_access(circle_id, 'trends')` (R8.13). Helper reads `progress_summary_counts()` (aggregates, no per-entry notes, no names or ids). |
| Accept profile or routine suggestions (`suggestions`) | A | none | none | Through `decide_suggestion()` which requires owner. |
| Audit log (`audit_log`) | R | none | none | Select policy: `has_role(circle_id, owner)`. |
| Doctor visits (`doctor_visits`, `follow_ups`), P1 | R, C, E, A | R, C, E, A | R open follow-ups only | Decided (OD-31). A professional helper reads open follow-up items through a column-limited view and never the summary. A P1 clinician account reads and writes only its own entries plus anything the owner shares, and proposes only: it cannot confirm its own proposal, edit the profile, or change a medication reference. |
| Library (`knowledge_sources`, `scenario_cards`) | R approved | R approved | R approved | Global tables. Select policy `status = 'approved'`. No write policy for any app role. |
| Previews (`preview_*`) | R | R | R | Select only. |
| Intake (`intake_forms`, R15) | R, C, E, A | none | none | Owner only (OD-46, R15.10). `save_intake_section()` and `submit_intake()` check `has_role(circle_id, owner)`, and the select policy does too. Autosave updates one row per section. `submit_intake()` writes draft profile fields and an inactive routine. The owner confirms. |
| Caregiver availability (`caregiver_availability`, R15) | R all, own edit | R, E own only | R, E own only | Row-level policy `member_id = auth.uid()` for edit. The owner reads all rows. |
| Plan suggestions (`plan_suggestions`, P1) | R, A | R, A if `can_edit_plan`; otherwise suggest edits | R, A if `can_edit_plan`; otherwise suggest edits | Only `approve_plan_suggestion()` applies one. OD-42 replaces OD-33's away and 24-hour fallback. |
| Handoff preparation (`shift_prep_tasks`, P0 since OD-44) | R, C, E | R, E for own shifts; suggest | R, E for own shifts; suggest | The owner adds the task in the schedule (R16.1) with `set_shift_prep()`; the owner or a caregiver on the shift updates it with `update_shift_prep()`. Who is next comes from `next_caregiver_card()` (task 3.12). |
| Log a moment buttons shown first (`circle_bar_buttons`; the table keeps its name, OD-44) | R, E through `save_bar_buttons()` | R | R | No direct write policy. |
| Four checks (`abc_cause_checks`) | R, C, E | R, C, E | R, C, E own | Same pattern as `abc_observations`. |
| Onboarding (`onboarding_progress`) | R own, C, E own | R own, C, E own | R own, C, E own | Each user reads and writes only their own rows. Access to circle data never depends on it. |

**Limited helper visibility (R5.12; gap G5).** RLS filters rows, not columns. Two mechanisms:
1. Row flag. `profile_fields.helper_visible` (default false for sensitive groups such as past distress situations, set by owner). Helper select policy requires `helper_visible`.
2. Column-limited views with `security_invoker = true`, so RLS of the base table still applies. Handoffs are the exception: helpers read them only through `read_handoff()`, a SECURITY DEFINER function that applies the OI-3 rules (which handoffs, which sections), because those rules depend on the reader's shifts and the owner's sharing settings (3.7). Since OD-44 the sharing settings are per member (`member_handoff_sections`), and the note to the next caregiver and the tasks added to their shift are always returned to the next caregiver (R5.12). `progress_summary_helper_v` returns status counts and handoff continuity totals, without notes or author names. Direct SELECT on the base `handoffs` table for helpers is blocked by a policy that excludes the `professional_helper` role, so the view is the only path.

**Clinician instructions are protected (R3.5, S-10, S-6).** They live in their own table `clinician_instructions`, apart from `profile_fields`. They are written only by `save_clinician_instruction()` for owners, which sets `confirmed_by = auth.uid()` and `confirmed_at`. There is no INSERT or UPDATE policy on the table itself. `suggestions` has a CHECK that its target is `profile_fields` or `task_definitions`, never `clinician_instructions`. Limit: under a single user JWT, the database cannot tell "AI code" from "app code". The defence is layered: (1) the guidance module gets a restricted data client that allows only the library read and `record_guidance_request()`; (2) a lint rule forbids importing the general data client in `guidance/`; (3) the database requires a confirming owner on every write; (4) property F tests all three.

### Server components and route handlers (interfaces)

Reads are server components. Writes and guidance are route handlers under `/api`. Every handler: validates input (schema), uses the user-JWT client, applies the idempotency key (section 7), maps errors (section 9), and uses the safe logger.

| Interface | Purpose | Requirements |
|---|---|---|
| `POST /api/tasks/entries` | Create or update a task entry (with `client_id`, `expected_version`) | R4 |
| `POST /api/abc` | Create or update an ABC observation | R6 |
| `POST /api/handoffs` | Save draft (upsert by `client_id`) | R5.4, R5.13 |
| `POST /api/handoffs/:id/submit` | Validate (R5.6) and submit | R5.6 |
| `POST /api/handoffs/:id/read` | Call `mark_handoff_read()` (the "I've read this" tap; blocks nothing) | R5.9 |
| `POST /api/carried-over/:id/close` | Call `close_carried_over_item()` | R5.8, R5.10 |
| `POST /api/handoffs/:id/profile-note`, `POST /api/profile-notes/:id/decide` | Call `add_profile_note_from_handoff()` and `decide_profile_note()` | R5.14 |
| `POST /api/handoffs/:id/addenda` | Add an addendum | R5.11 |
| `POST /api/guidance` | Run guidance (section 6) | R7 |
| `POST /api/guidance/:id/outcome-link` | Start an ABC entry linked to a request and option | R7.11 |
| `POST /api/members/*`, `POST /api/consent` | Invite, remove, role change, consent (call functions) | R2 |
| `POST /api/auth/after-sign-in` | Calls `log_sign_in()` and reads onboarding state. Server middleware redirects any signed-in `owner`, `family_caregiver` or `professional_helper` to `/onboarding` until `onboarding_complete(user_id)` is true. Onboarding is a flow requirement, not an access rule: row-level security never depends on it | R2.8, R1.1 |
| `POST /api/bar/quick-log` | Call `quick_log_observation()` (one tap in Log a moment, saved before the tips show) | R14.3, R14.11 |
| `POST /api/intake/:section`, `POST /api/intake/submit` | Autosave a section, call `submit_intake()` | R15.1, R15.2 |
| `POST /api/recommendations`, `POST /api/recommendations/:id/decide` | Call `add_clinician_recommendation()` and `decide_clinician_recommendation()` | R13 |
| `POST /api/plan-suggestions/:id/approve` (P1) | Call `approve_plan_suggestion()` | R15.4 |
| `PUT /api/shifts/:id/prep` (P0 since OD-44) | Create or update the preparation task | R16 |
| `GET /api/health` | Keep-alive and health check (section 13) | HC-4 |

Database functions (SECURITY DEFINER, each checks `auth.uid()` and role inside, each writes audit): `log_sign_in`, `invite_member`, `accept_invitation`, `remove_member`, `change_role`, `save_consent`, `save_clinician_instruction`, `save_routine_template`, `submit_handoff`, `mark_handoff_read`, `close_carried_over_item`, `add_profile_note_from_handoff`, `decide_profile_note`, `record_guidance_request`, `decide_suggestion` (P1), `confirm_doctor_visit` (P1).

### Guidance module interface

`guidance/` is a plain TypeScript module with pure functions plus one thin adapter layer. Pure functions are the unit under property tests.

| Function | Input | Output |
|---|---|---|
| `evaluateRedFlags(text, recordSignals)` | Situation text, record-based signals | List of matched rule ids |
| `matchScenario(text, cards)` | Normalized text, approved cards | Card id or none |
| `buildCardResponse(card, contextFields, consent)` | Card, allowed profile fields | Response object (R7.2 structure) |
| `buildAiPrompt(sources, minimalContext)` (P1) | Approved sources only | Prompt payload |
| `validateAiOutput(output, allowedSourceIds)` (P1) | Model output | Pass or list of failure codes |
| `assembleResponse(parts)` | Escalation, response, disclaimer | Ordered render list (escalation first) |

---

## Data Models

### Conventions
- Primary keys are UUIDs. Times are `timestamptz`.
- **Provenance on every record (requirements 4.3):** `created_by`, `created_at`, `source_type` (enum `person`, `caregiver`, `shift_record`, `clinician_summary`, `clinician_recommendation`, `accepted_proposal`, `seed`), `updated_by`, `updated_at`, `version` (integer, starts at 1).
- **Circle scoping:** every circle table has `circle_id` (indexed first in composite indexes) so policies are one simple check.
- **Idempotency:** writable entry tables have `client_id uuid` with `unique(circle_id, client_id)`.
- **Optimistic locking (E-5):** an update must send `expected_version`. A trigger rejects the update if it differs from the stored `version`, then increments it.
- Terminology: the table names use `person` (not `patient`) where possible. `patient` is allowed in code names, not in UI text.

### Entity relationship diagram

```mermaid
erDiagram
  USER_PROFILES ||--o{ MEMBERSHIPS : "has"
  CARE_CIRCLES ||--o{ MEMBERSHIPS : "has"
  CARE_CIRCLES ||--o{ INVITATIONS : "issues"
  CARE_CIRCLES ||--o{ CONSENTS : "records"
  CARE_CIRCLES ||--|| PERSON_PROFILES : "describes"
  PERSON_PROFILES ||--o{ PROFILE_FIELDS : "holds"
  CARE_CIRCLES ||--o{ CLINICIAN_INSTRUCTIONS : "holds"
  CARE_CIRCLES ||--o{ ROUTINE_TEMPLATES : "has"
  ROUTINE_TEMPLATES ||--o{ TASK_DEFINITIONS : "lists"
  TASK_DEFINITIONS ||--o{ TASK_ENTRIES : "recorded as"
  CARE_CIRCLES ||--o{ SHIFTS : "schedules"
  SHIFTS ||--o{ SHIFT_ASSIGNMENTS : "staffed by"
  SHIFTS ||--o{ TASK_ENTRIES : "during"
  SHIFTS ||--o{ HANDOFFS : "ends with"
  HANDOFFS ||--o{ HANDOFF_ITEMS : "snapshots"
  HANDOFFS ||--o{ HANDOFF_ADDENDA : "corrected by"
  HANDOFFS ||--o{ HANDOFF_READS : "read by"
  HANDOFFS ||--o{ CARRIED_OVER_ITEMS : "carries forward"
  HANDOFFS ||--o{ HANDOFF_PROFILE_NOTES : "may add"
  CARE_CIRCLES ||--o{ ABC_OBSERVATIONS : "has"
  ABC_OBSERVATIONS }o--o{ BEHAVIOR_TAGS : "tagged"
  ABC_OBSERVATIONS }o--o| TASK_ENTRIES : "links"
  ABC_OBSERVATIONS }o--o| HANDOFFS : "links"
  ABC_OBSERVATIONS }o--o| GUIDANCE_REQUESTS : "follows"
  KNOWLEDGE_SOURCES ||--o{ SCENARIO_CARD_OPTIONS : "cited by"
  SCENARIO_CARDS ||--o{ SCENARIO_CARD_OPTIONS : "offers"
  CARE_CIRCLES ||--o{ GUIDANCE_REQUESTS : "logs"
  CARE_CIRCLES ||--o{ SUGGESTIONS : "proposes"
  CARE_CIRCLES ||--o{ REVIEW_FLAGS : "raises"
  CARE_CIRCLES ||--o{ DOCTOR_VISITS : "records"
  DOCTOR_VISITS ||--o{ FOLLOW_UPS : "lists"
  CARE_CIRCLES ||--o{ AUDIT_LOG : "audited in"
  CARE_CIRCLES ||--o{ RECORD_VERSIONS : "versions in"
```

### History approach and trade-off
- A trigger function `capture_version()` runs AFTER UPDATE and AFTER DELETE on editable tables (`profile_fields`, `person_profiles`, `task_entries`, `abc_observations`, `task_definitions`, `routine_templates`, `shifts`, `handoffs` (drafts only), `consents`, `clinician_instructions`, `doctor_visits`, `follow_ups`).
- It inserts into `record_versions(id, circle_id, table_name, record_id, version, data jsonb, changed_by, changed_at, change_kind)` the **old** row. The current row stays in the base table. "Previous value viewable" (R3.3, R4.11, R6.11) reads `record_versions`.
- `record_versions` has select policy `is_member(circle_id)` plus the helper rule for profile history (`helper_visible` stored in the snapshot is checked in a view). It has no write policy and a trigger blocks UPDATE and DELETE (same as audit).
- **Trade-off.** One generic table means one trigger and one UI component for all history. Cost: snapshots are JSON, so the schema is not enforced on old rows, and a column rename leaves old snapshots with old keys. A per-table history table keeps types but needs about 12 extra tables and triggers. For a 16-day build and a demo, the generic table wins. The history UI shows only fields listed in a per-table display list, so renamed keys do not break it.
- `audit_log` is separate. It answers "who did what" (R2.8). `record_versions` answers "what did it say before" (R3.3).

### Table definitions

Columns are described in plain terms. "Unique" and "Index" lines are the key constraints.

#### Identity and access

**user_profiles** (P0). One row per sign-in user.
- `id` (= auth user id), `display_name` (fictional), `created_at`.
- Select: own row, plus names of members in the same circle (via `is_member` on a shared circle).

**care_circles** (P0). `id`, `name`, `time_zone`, `is_demo` (true in MVP), `created_by`, `created_at`.
- CHECK `is_demo = true` while the product is fictional-only (R12.1). Removing it is a deliberate change (OD-15).

**memberships** (P0). As in the authorization model. `role` (circle_role), `can_verify_medication`, `is_away` (boolean; the owner can switch it on, and it lets a family caregiver approve a suggested plan, OD-33), `status`, `removed_at`, `removed_by`. Additions for R16 (P0 since OD-44, task 3.12): `preferred_name` and `relationship_to_person` (as the person knows this caregiver in this circle; a member edits their own, the owner can edit any), and `photo_placeholder_key` (points to a bundled fictional image; no photo upload exists in this build, so no real photos are stored, P-1). The caregiver's email is never shown on the card.
- Unique: one active row per `(circle_id, user_id)`. Index: `(user_id) where removed_at is null`.
- Last-owner rule: a trigger blocks removing or demoting the only active owner.

**invitations** (P0). `id`, `circle_id`, `role`, `code_hash`, `invited_by`, `created_at`, `expires_at`, `accepted_by`, `accepted_at`, `cancelled_at` (1.5), `claimed_by`, `claimed_at` (1.4: the first account created with the code, so one code creates at most one account, OD-39), `email_hash` (1.4: SHA-256 of the invitee's lower-cased email; sign-up and acceptance need a matching account email). There is no email column and the app sends no email (OD-28). The demo circle is created in seed data. The owner creates a one-time link, and the link expires.
- Code is random and stored only as a hash. `accept_invitation(code)` checks that the code is unused and not expired, creates the membership, and audits "invite accepted". Records who invited whom and when (R2.4). No open sign-up creates circles in this build.

**consents** (P0). `id`, `circle_id`, `given_by` (user), `decision_maker_type` (`person`, `legal_decision_maker`), `assent_status` (`given`, `declined`, `not_feasible`, `not_asked`), `consent_date`, `purpose_care_coordination` and `purpose_personalized_guidance` (both set at setup), `allow_ai_assistance` and `allow_deidentified_trends` (separate opt-ins, default false), `revoked_at`, plus provenance (OD-29).
- Current consent = latest row with `revoked_at is null`. Older rows stay (history). Index: `(circle_id, consent_date desc)`.
- Meets R2.6. Personalized cards are covered by `purpose_personalized_guidance`, so they use confirmed profile fields marked `usable_for_guidance`. Only `allow_ai_assistance` lets anything leave the app. Draft intake fields are never used. Revoking consent stops personalized cards and AI immediately.

**onboarding_progress** (P0). `user_id`, `part_key` (`understand_change`, `support_a_choice`, `notice_context`, `coordinate_care`), `completed_at`. Keyed by user, not by circle, so a person in two circles completes it once. There is no skip column (OD-13: required once per caregiver). The function `onboarding_complete(user_id)` is true when all four parts have a `completed_at`. Parts can be reopened at any time from the menu. A `clinician` account (P1) sees a short orientation instead.
- Unique `(user_id, circle_id, part_key)`. Meets R1.1, R1.6, R1.8. A user sees only their own rows.

#### Person and instructions

**person_profiles** (P0). `id`, `circle_id` (unique), `preferred_name`, `is_fictional` (CHECK true), plus provenance. No risk score column exists, by design (R3.2).

**profile_fields** (P0). One row per profile field so each change has its own author, time and source (R3.3).
- `person_id`, `circle_id`, `group` (`identity_connection`, `daily_support`, `known_context`, `strengths_goals`), `field_key`, `value_text`, `helper_visible`, `usable_for_guidance` (owner-controlled flag used by the "Context used" list), provenance.
- `what_matters_to_me` (R3.4) is a `field_key` in `identity_connection`.
- `review_status` (`draft_from_intake`, `confirmed`). Fields written by the intake (R15.2) start as `draft_from_intake`. Only `confirmed` fields can appear in the "Context used" list or feed guidance. The owner confirms them in the intake review step, and the confirmation is audited.
- Unique `(person_id, field_key)`. History through `record_versions`.
- "Care instructions" is **not** a group here. It is a different table.

**clinician_instructions** (P0). `id`, `circle_id`, `kind` (`medication_schedule_reference`, `appointment`, `dietary`, `care_contact`), `title`, `details`, `source_note` (default "Entered from clinician or care team"), `recommended_by`, `recommended_on` (who recommended it and when, required and shown with the item, product-safety and R13.4; added after Suchith's review of #27), `confirmed_by`, `confirmed_at`, provenance.
- NOT NULL on `confirmed_by` and `confirmed_at`. No direct write policy. Index: `(circle_id, kind)`.
- Stores references and contacts only. It holds no dose logic.

**clinician_recommendations** (P0; reviewed by Yash 2026-11-21; added for OD-1). `id`, `circle_id`, `kind` (`activity`, `exercise`, `routine_change`, `respite_session`, `medication_schedule_reference`), `title`, `details`, `clinician_name` (fictional), `clinician_user_id` (null in P0; set in P1 when a `clinician` member authored it), `recommended_on`, `status` (`proposed`, `confirmed`, `declined`), `entered_by`, `decided_by`, `decided_at`, `resulting_task_definition_id`, `resulting_instruction_id`, provenance.
- CHECK: `status in ('confirmed','declined')` requires `decided_by` and `decided_at`. CHECK: a `medication_schedule_reference` can only link to `resulting_instruction_id`, and other kinds only to `resulting_task_definition_id`.
- No direct INSERT or UPDATE policy. `add_clinician_recommendation()` inserts a `proposed` row. `decide_clinician_recommendation()` requires the owner for every kind (R13.3; decided by Yash on 2026-11-30, review on #114; migration `20261201073000_owner_decides_recommendations.sql`). On confirmation it creates the plan task, or for the medication kind calls `save_clinician_instruction()` with `source_note` "Recommended by <clinician>, <date>". Both functions write an audit entry (`clinician_recommendation_added`, `clinician_recommendation_decided`).
- The guidance and suggestion modules get no write access to this table (R13.7), enforced the same way as `clinician_instructions`.
- **Who may add (R13.1).** `add_clinician_recommendation()` is callable by the owner and family caregivers. Professional helpers cannot add items.
- **Owner's one-press add (R13.3).** When the owner adds an item, the screen calls `add_clinician_recommendation()` and then `decide_clinician_recommendation()`, so "Add to the plan" adds and confirms in one press. These are two calls, not one transaction: if the confirm fails, the item stays `proposed` and waits under "Waiting for a decision".
- **What confirming creates (R13.4).** The owner picks the time group, due time and optional dates in the confirm step, and `decide_clinician_recommendation()` takes those as arguments. The new `task_definitions` row has `origin = clinician_recommendation` and the label "Recommended by <clinician>, <date>" shown as text, not color alone (R13.6).
- **`routine_change` items.** Confirming creates a labeled task for the change. It does not edit any existing task, so a person makes the actual edit (S-6).
- **Medication kind (R13.5).** `details` is shown verbatim in Care instructions with the source note. The system never parses it and offers no dose, timing or missed-dose logic (R4.13, S-4).
- **P1 clinician login (R13.9).** The `clinician` role exists only in P1. A policy limits it to rows where `clinician_user_id = auth.uid()` plus the fields the owner shares through a view. Demo clinician accounts are fictional.
- **AI exclusion.** Safe default: guidance and AI prompts never read this table (data minimization). The owner and caregivers see it in the plan and in Care instructions only.
- **Medication entry is P1 (OD-35).** `add_clinician_recommendation()` rejects `medication_schedule_reference` while the setting `allow_medication_entry` is false, which is the P0 value. The demo shows one confirmed medication reference in Care instructions, created by the seed script (fictional data), labeled "Entered from clinician or care team". P1 turns the setting on, with owner-only confirmation as in R13.3. Tests: with the setting off, an insert of that kind is rejected for every role.
- Proposed new property: for any circle, no `proposed` or `declined` recommendation appears in the active daily plan (R13.3).

#### Plan and tasks

**routine_templates** (P0). `id`, `circle_id`, `name`, `is_active`, `last_saved_at` (2.2: set by every explicit save, so a tasks-only save still bumps the version and is audited), provenance. One active template per circle (partial unique index).

**intake_forms** (P0, R15.1). One row per `(circle_id, section)`. Sections: `identity_connection`, `daily_support`, `hearing_vision`, `stressful_situations`, `strengths_goals`, `care_instructions`. Columns: `answers` (JSON), `status` (`in_progress`, `submitted`, `reviewed`), `version` for optimistic locking, provenance. Autosave updates the row in place. Only the owner reads and writes it (OD-46, R15.10). Answers are patient free text and stay out of server logs (P-4). Essentials (R15.7, accepted by Yash 2026-11-25) are the first four sections: `identity_connection`, `daily_support`, `hearing_vision`, `stressful_situations`. `strengths_goals`, `care_instructions` and availability are Later. A function `intake_essentials_done(circle_id)` is true when the four Essentials sections are `submitted`. Nothing else is gated on Later. The reverse is gated (R15.11): the intake page lists the Later sections only once `intake_essentials_done(circle_id)` is true, and `/more/intake/[section]` sends a Later section back to the intake page until then.
- **Submit (R15.2).** `submit_intake()` pre-fills `profile_fields` with `review_status = draft_from_intake` and a draft `routine_templates` row with `is_active = false`. The owner reviews both, activates the routine and confirms the fields. Nothing is active or used for guidance before that.
- **Buttons step (R14.14, R14.15, OD-35, OD-44).** After the situations checklist, the intake shows which Log a moment buttons come first, with the default eight pre-selected. `suggest_bar_tags(circle_id)` reads the checked `stressful_situations` keys, looks them up in `bar_tag_hints`, and pre-selects the matching tags, always keeping at least three positive ones. Each pre-selected tag shows its reason as a **Suggestion**. The owner changes anything and saves through `save_bar_buttons()`. Nothing is predicted from the profile or the condition. The only inputs are what the caregiver reported and Nishita's lookup rows.
- **Care instructions section.** Medication schedule references from this section become `clinician_recommendations` rows with status `proposed`. They need the owner's confirmation (R13.3, R13.5). The intake never writes `clinician_instructions` directly.

**caregiver_availability** (P0, R15.1). `member_id`, `days_and_hours` (JSON), `limits` (free text with the hint "Please do not enter health details"), provenance. A member sees and edits only their own row. The owner sees all rows because plan fitting needs them. Nobody else sees any row.

**plan_suggestions** (P1, R15.3 to R15.5). `id`, `circle_id`, `period` (`day`, `week`), `period_start`, `content` (JSON list of items: task name, time group, reason, source id), `source_ids`, `uncertainty_text`, `status` (`proposed`, `approved`, `declined`), `decided_by`, `decided_at`, provenance. Label **Suggestion**.
- `approve_plan_suggestion(id)` is the only way to apply one. The owner is asked first. A family caregiver may call it only when the owner's `memberships.is_away` is true, or when at least 24 hours have passed since the suggestion was created without an owner decision (OD-33). A professional helper may read and suggest edits and may not approve. The approver may edit items first, and the owner may edit the plan afterward. The record shows who approved and when. Approval creates dated `task_definitions` rows with `origin = plan_suggestion`, `valid_from` and `valid_to` set to the period, and writes an audit entry (R15.4).
- No path writes `clinician_instructions` (same layers as R3.5). Items cannot target tasks with `is_medication_related = true`, and the `content` text passes the same medication-language validator used for guidance (dose words, "mg", "increase", "decrease", "stop taking"). There are no dose or timing fields (R15.5).
- It is never labeled a behavior-intervention plan or a clinical order. The shared constants file holds the label text.
- Kept separate from `suggestions` because a plan cites library sources and an uncertainty statement, while `suggestions` cites recorded entries. Both follow the same rule: nothing applies until a person decides, and every decision is audited (R3.7, S-6).

**task_definitions** (P0). `id`, `template_id`, `circle_id`, `name`, `time_group` (`morning`, `afternoon`, `evening`, `named_shift`), `shift_label`, `due_time`, `default_assignee`, `is_medication_related`, `sort_order`, `is_active`, `valid_from` and `valid_to` (nullable dates; both null means part of the routine), `origin` (`caregiver`, `clinician_recommendation`, `plan_suggestion`), `category` (`meal`, `personal_care`, `activity`, `rest`, `other`; added in 2.1 for the Meals tile, list to confirm), `details` (optional extra details, up to 2000 characters, shown with the task to every member including helpers; for every writer, a trigger refuses medication words and diagnosis or stage words (`mentions_diagnosis()`), and a medication task has no details at all (CHECK `task_definitions_no_medication_details`, S-4, review on #3); added 2026-11-29, Suchith, to confirm with Yash and Nishita), provenance. `template_id` is null for a dated task from an approved plan or a recommendation. The UI shows `origin` as a text label, never by color alone (R13.6). An approved plan or recommendation creates dated rows and never edits the routine template (R15.4).
- **No time on a medication task (S-4, decided by Yash 2026-11-27).** `is_medication_related` tasks always have `due_time` null: a trigger refuses it with hint `medication_time_not_allowed`, and a CHECK is the backstop, for every writer. A medication task is a reminder only; when to give the medicine stays with the care plan and the prescriber. The CHECK is added NOT VALID, so the migration cannot fail on old rows; a later migration validates it (tasks.md, 2.2).

**task_entries** (P0). What happened on one day for one task.
- Keys: `task_definition_id`, `circle_id`, `entry_date`, `shift_id` (nullable), `client_id`.
- `status` enum `task_status`: `completed`, `offered`, `declined`, `postponed`, `not_attempted`, `needs_follow_up` (exact values from R4.3).
- `support_level` enum `support_level` (nullable): `independent`, `verbal_cue_or_reassurance`, `visual_cue_or_setup`, `partial_physical_assistance`, `full_assistance` (exact values from R4.4).
- **CHECK `support_level is null or status in ('completed','needs_follow_up')`.** It enforces R4.6 as decided in OD-30. A `completed` or `needs_follow_up` entry with `support_level is null` means "not recorded" (R4.7). Offered, declined, postponed and not-attempted entries never carry one. The two columns are separate, so changing one never writes the other (R4.5). Support-level history and the pattern rule read only `completed` entries, so a partly done task never skews a trend.
- `med_entry_type` enum `medication_entry_type` (nullable): `scheduled_reminder`, `willingness_observation`, `administration_verified`. CHECK: not null only when the task definition is medication-related (trigger, because it needs a lookup). Only `administration_verified` counts as administered. Verified rows require `can_verify_med` and are audited (R4.12).
- `medication_concern` (boolean). When true the UI shows "Follow your care plan or contact the prescriber or pharmacist." and the care contacts (R4.13). The system stores nothing about what to do.
- Optional: `duration_minutes`, `comfort_or_preference_note`, `non_completion_reason`, `context_note`, `follow_up_flag`.
- **"What got in the way?" (R4.15).** `not_done_choices` is an optional list of up to three values of enum `not_done_choice`: `tired`, `in_pain`, `not_interested`, `confused_by_steps`, `too_noisy`, `other`. The free-text note is the existing `non_completion_reason` column, so there is no second note column. **CHECK `not_done_choices is null or status in ('declined','postponed','not_attempted','needs_follow_up')`** and a CHECK that the list has at most three items. It also applies to `needs_follow_up` tasks (OD-30), for example a bath that stopped because he was cold. The choices are selected by a caregiver and shown as **Recorded**. The system never infers a cause from them (R6.7). Labels live in the shared constants file and Nishita owns the wording (OI-13). Whether choosing `in_pain` shows an escalation prompt is part of the red-flag rules (OI-1). Until she decides, it triggers nothing. The note is patient free text and stays out of server logs (P-4).
- **P1 pattern (R4.15, R3.7).** When the same task has the same choice on at least 3 of the last 5 recorded days (the OD-14 shape, proposed here), the system may create a `suggestions` row labeled **Pattern noticed** that lists the underlying entries. It changes nothing until an authorized member confirms it, and the confirmation is audited.
- Provenance, `version`. Index: `(circle_id, entry_date)`, `(task_definition_id, entry_date desc)`, `(circle_id, follow_up_flag) where follow_up_flag`.
- Neutral wording: enum labels live in the shared constants file, so no label such as "refused" or "failed" exists (R4.10).
- View `medication_administrations` selects only `administration_verified` rows. Every "administered" display and count reads this view (property G).

#### Shifts and handoffs

**shifts** (P0). `id`, `circle_id`, `shift_date`, `starts_at`, `ends_at`, `label`, `started_at`, `started_by` (3.6: set once by `start_shift()`, which opens two hours before `starts_at` and closes at `ends_at`), provenance. CHECK `ends_at > starts_at`, and at most 24 hours. Audit actions (R2.8): `shift_saved` from `save_shift()`, `shift_started` from `start_shift()`. The start screen reads `shift_start_panel(shift_id)`, which runs as the caller and returns its sections carried-over first (3.6).

**shift_assignments** (P0). `shift_id`, `circle_id`, `user_id`. Unique `(shift_id, user_id)`.

**shift_tasks** (P0, R19, OD-44). `shift_id`, `circle_id`, `task_definition_id`, `added_from_handoff_id` (nullable: set when the task was added to this shift by a handoff choice, R5.8). Unique `(shift_id, task_definition_id)`. The owner picks a shift's tasks with `set_shift_tasks(circle, shift, task_ids)`, a separate call after `save_shift()` (owner only since OD-44; a family caregiver can no longer create a shift). It refuses a switched-off task, a task of another circle and more than 50, keeps tasks a handoff added, and writes one audit entry with counts and the task ids. Reads: `can_read_shift_tasks()` (owner, a caregiver on the shift, or a member with `can_see_other_shifts`). The screen pre-selects tasks whose `due_time` falls in the shift, and for tasks with no time (every medication task, S-4) those whose `time_group` matches the shift's part of the day; the owner may change the pick. A shift's task list is this table, so "the tasks of my shift" never depends on times alone.

**plan_task_requests** (proposed, R4.19, task 2.13). `id`, `circle_id`, the task fields of `task_definitions` (`name`, `time_group`, `shift_label`, `due_time`, `is_medication_related`, `category`, with the same checks and no time on a medication reminder), `status` (pending, approved, declined), `decided_by`, `decided_at`, `task_definition_id` (the task that was added, which may differ from the request if the owner changed it), provenance. The owner reads all; a requester reads their own.

**schedule_suggestions** (P0, R19.6). `id`, `circle_id`, `shift_id` or `task_definition_id` (one of them), `author_id`, `text` (at most 500 characters; patient-adjacent free text, kept out of server logs, P-4), `closed_by`, `closed_at`, provenance. The owner sees open suggestions on the Schedule tab.

**Time left and who is next (R16.7).** Computed on the shift screen from `shifts.ends_at` and the next shift in the schedule, in the circle's time zone. No table. The line reads in the terms of this shift only (S-13) and is highlighted from the prep task's lead time.

**shift_prep_tasks** (P0 since OD-44, R16). One optional row per shift (unique `shift_id`), created by the owner in the schedule (R16.1). `id`, `circle_id`, `shift_id`, `lead_minutes` (default 10, CHECK between 1 and 60; the caregiver or owner may change it, R16.2), `status` (`pending`, `done`, `not_needed`), `friendly_line` (short free text the caregiver can edit, R16.4; patient-adjacent free text, so it stays out of server logs, P-4), `completed_by`, `completed_at`, provenance. Readable by all circle members. Updatable by the owner and the caregiver assigned to that shift, through `update_shift_prep()` (task 3.12 follows the permission matrix row, "E for own shifts", for family caregivers too).
- **Reminder (R16.2).** A client-side check of `shifts.ends_at - lead_minutes` that highlights the task while the app is open. There is no push notification, and the UI says "Shown only while the app is open." Times are compared as `timestamptz` and displayed in the circle's time zone (shifts that cross midnight follow OI-16).
- **Next caregiver.** The function `next_caregiver_card(circle, shift)` (SECURITY DEFINER, members only; changed from a `security_invoker` view in task 3.12 because a helper reads only their own membership row, so a view would show a helper nothing) returns the preferred name, relationship and `photo_placeholder_key` of the person to show. It uses `handoffs.next_caregiver_id` when set. Otherwise it uses the earliest later shift in the circle that has an assigned caregiver other than the current one. If none exists, the card reads "No one is assigned yet".
- **Handoff (R16.5).** The handoff draft and the submitted handoff show the task as `pending`, `done` or `not_needed`. A `pending` task never blocks submission (same principle as R14.10).
- **Hypothesis label (R16.6).** The card and the task carry a shared constant: "This is an idea we are testing. No study has shown that it helps." Nishita approves the wording. The product makes no claim that it reduces anxiety.
- Dignity check: the default friendly line follows the copy rules (no baby talk, preferred names). Nishita approves the default.

**handoffs** (P0). `id`, `circle_id`, `shift_id`, `author_id`, `status` enum `handoff_status` (`draft`, `submitted`), `client_id`. There is no acknowledged state (OD-27).
- **Since OD-44 (R5.4 to R5.6):** `note` (the one note to the next caregiver, at most 2000 characters, optional), `signed_initials` (1 to 4 letters, required to submit), `signed_at`, plus `next_caregiver_id` (nullable, from the schedule). The shift summary is not stored as text: the screen builds it from the shift's `task_entries`, `abc_observations` and good moments, and `handoff_items` freezes the task rows at submit (R5.7).
- **Built in task 3.10:** the draft keeps the choices in `handoffs.carry_choices` while it autosaves; `handoff_items.status` is null for a planned task nobody recorded. The functions are `handoff_summary(shift)` (who may write the shift's handoff), `save_handoff_signoff()`, `submit_handoff(handoff, version, initials)` and `handoff_signoff(handoff)` (note, initials and added tasks for every reader, R5.12). They sit beside `read_handoff()` instead of changing it.
- Kept for handoffs written before OD-44 and not used by the new form: the coverage columns, `completed_care`, `exceptions`, `observation_highlights`, `incidents_response`, `next_shift_priorities`, `confirmed_nothing_in_exceptions`, `confirmed_nothing_in_priorities`. `submitted_at`, `version` as before.
- The handoff draft and the submitted handoff list the shift's `abc_observations` with `needs_finishing = true` as "to finish" (R14.10). They never block submission.
- Submit rule (function and CHECK-style trigger), since OD-44: `signed_initials` required, and every unfinished task of the shift has a `carry_choice` (R5.6). No other confirmation.
- **Immutability trigger (R5.11).** BEFORE UPDATE: if `OLD.status <> 'draft'`, reject any change to content columns. No change is allowed after submit, except through addenda. Reads, carried-over items and profile notes live in their own tables, so a read tap never edits the handoff. DELETE of a non-draft is rejected.
- Index: `(circle_id, status)`, `(shift_id)`.

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> draft: autosave (version check)
  draft --> submitted: submit (R5.6 checks)
  submitted --> submitted: addendum added, read tap, carried-over item closed (separate tables)
```

**handoff_items** (P0). Frozen copy taken at submit so the handoff shows each task's status and support level as handed over (R5.7). `handoff_id`, `task_definition_id`, `task_name`, `status`, `support_level`, `note`, `source_task_entry_id`, `carry_choice` (`add`, `dont_add`, null for completed tasks; OD-44). No update or delete after the handoff leaves `draft`.

**handoff_addenda** (P0). `id`, `handoff_id`, `circle_id`, `author_id`, `created_at`, `text`. Insert only. Shown with author and time (R5.11), to everyone who may read the handoff, helpers included, whatever the sharing settings (decided 2026-11-26, review on #50).

**carried_over_items** (P0, R5.8, R5.10; OD-44 replaces the automatic rule of OD-27). Created by `submit_handoff()` (SECURITY DEFINER), never by client writes, only for `handoff_items` rows with `carry_choice = 'add'`. The screen pre-selects `add` for `postponed`, `not_attempted` and `needs_follow_up`, and `dont_add` for `declined`, `offered` and not recorded (OD-27's rules as defaults). For each added row:
- The item gets `kind = 'todo'` and `state = 'open'`, and the task is added to the next shift's `shift_tasks` with `added_from_handoff_id`.
- A `declined` task that the caregiver added reads "offer again" with the recorded reason, never as a failure (dignity and choice). A task not added is visible only in the handoff summary.
- A task with `is_medication_related = true` that was added creates an item with `kind = 'medication_check'` and `state = 'open'`. It shows "Follow your care plan or contact the prescriber or pharmacist" and never says to give anything later (R4.13, S-4). It stays open until a person closes it.
- Adding a task this way is not a plan edit and needs no owner approval (R5.8).
- Columns: `id`, `circle_id`, `handoff_id`, `handoff_item_id`, `task_definition_id`, `kind`, `state` (`open`, `shown`, `completed`, `closed`), `from_shift_id`, `closed_by`, `closed_at`, `close_reason`. Carried-over to-dos stay open across shifts until closed. No direct write policy.
- `close_carried_over_item(id, how, reason)` sets `state = 'completed'` (the task was done) or `'closed'` (not done, with a reason). Any caregiver who completes an item may close it. The owner may close any item with a short reason. A professional helper may close only items whose `from_shift_id` shift they were assigned to. Each call writes an audit entry and records who and when.
- The view `carried_over_items_v` (`security_invoker`) feeds the shift-start screen, the owner's overview and the progress tile "carried-over items closed".

**handoff_reads** (P0, R5.9, OD-27). `handoff_id`, `user_id`, `read_at`, unique `(handoff_id, user_id)`. `mark_handoff_read(handoff_id)` can be called by any active circle member who sees the handoff. It never blocks any other action, no rule or policy reads this table to allow or deny anything, and it needs no specific person. It exists so the writer can see that the update was seen.

**handoff_profile_notes** (P0, R5.14, OD-27). `id`, `circle_id`, `handoff_id`, `author_id`, `group` (`daily_support`, `known_context`, `strengths_goals`, `identity_connection`), `text`, `status` (`saved`, `proposed`, `confirmed`, `declined`), `decided_by`, `decided_at`, `resulting_profile_field_id`, provenance.
- `add_profile_note_from_handoff()` by an owner or family caregiver saves the note straight into `profile_fields` (`field_key` = `handoff_note:<id>`, `source_type = 'handoff'`, `review_status = 'confirmed'`, versioned and audited). By a professional helper it creates a `proposed` row. `decide_profile_note()` lets an owner or family caregiver confirm (writes the profile field) or decline with one tap.
- The text goes through the medication-language validator used for guidance (dose words, "mg", "increase", "decrease", "stop taking"). If it matches, the save is refused with "Medication information belongs in Care instructions, entered from the care team." This path never writes `clinician_instructions` or `clinician_recommendations`, and never changes a safety threshold (R3.8, S-6).
- The shift-start screen lists recent confirmed profile notes from handoffs ("Recent updates").
- Pattern-based profile suggestions are the separate P1 `suggestions` table (R3.7).

#### Observations

**abc_observations** (P0). `id`, `circle_id`, `shift_id`, `client_id`, `observed_at`.
- `source` enum (`form`, `bar`). `antecedent` (optional), `behavior` (**required** and non-blank when `source = 'form'`, R6.2), `consequence` (optional). **CHECK `source = 'bar' or btrim(behavior) <> ''`.** A moment-button tap in Log a moment has no text yet, so a `bar` row may have an empty `behavior`, and the UI shows the tag label until a person describes what they saw or heard.
- **Quick log (R14.3, R14.11).** `quick_log_observation(tag_key, shift_id, task_entry_id)` inserts a `source = 'bar'` row with the tag, time, caregiver, shift and current task. For a concern tag it sets `needs_finishing = true`. For a positive tag it sets `needs_finishing = false`, and the optional "What helped?" note goes in `consequence`. It accepts any tag on the list, not only the buttons shown first, because every tag stays available under "More" (R14.2; task 3.3, hint `tag_unknown`). The write completes before Log a moment shows its tips, so nothing is lost if the screen fails. Words typed in Log a moment with no button save as a `source = 'form'` row whose `behavior` is those words (R6.2, R6.12).
- Possible causes checked: stored in `abc_cause_checks` (below), not as a column. This replaces `context_flags`.
- `needs_finishing` (boolean, default false). True for a quick log until the caregiver saves the full record (R14.4, R14.10).
- `outcome` enum (`more_comfortable`, `still_distressed`, `declined_help`, `needs_follow_up`), optional.
- Links (R6.8): `task_entry_id`, `handoff_id`, `guidance_request_id`, `guidance_option_id`. Reverse direction is a query (task and handoff screens list linked observations).
- The four checks (R6.9) are rows in `abc_cause_checks`. The UI shows them under the heading "Things to check" and saves them as "Things I checked", with the helper line "Ideas that could help. Tick any that fit, or add your own." No column holds a computed "function" or cause (R6.7).
- `escalation_shown` (boolean, true when the S-3 notice was in its urgent orange state at save: a red-flag rule matched, rule evaluation failed, or the answer to "Is anyone in danger?" was yes). Since OD-44 the notice is always on screen in its cream state, which does not count, so the record flag (OI-1, part A) and R5.12 only pick up urgent moments.
- Provenance, `version`. Index: `(circle_id, observed_at desc)`, `(task_entry_id)`, `(handoff_id)`.

**behavior_tags** (P0 seed table). `key`, `polarity` (`concern`, `positive`, `neutral`), `sort_order`, `on_default_bar`. Labels are not a column: they live in `BEHAVIOR_TAGS` in `src/content/standard-texts.ts` (3.1, one home for wording). Seeded from R6.4: concern tags (agitation, repeated questions, wandering or exit-seeking, distress during hygiene, sleep or late-day changes, communication frustration, medication-related, changes around meals or preferred activities), plus positive and neutral tags (successful reassurance, enjoyable activity). Read-only to apps. The label for the medication tag is a copy question (gap G10). Proposed 2026-11-25 (R14.18, accepted by Yash 2026-11-25): add the positive tags `shared_a_laugh` and `felt_close`. The default bar is five concern and three positive tags (`successful_reassurance`, `enjoyable_activity`, `shared_a_laugh`; Nishita swapped `felt_close` for `shared_a_laugh` on 2026-12-02). Labels are Nishita's (OI-13).

**abc_cause_checks** (P0; reviewed by Yash 2026-11-21; added for R6.9 and R14). `id`, `observation_id`, `circle_id`, `area` (`body`, `needs`, `surroundings`, `approach`), `item_key` (from a fixed list in shared constants, or `other`), `note` (optional), provenance.
- Unique `(observation_id, area, item_key)`. Same RLS pattern as `abc_observations`. No computed cause or function column exists, by design (R6.7, R14.12).
- The four area keys are this product's own. The four checks are a prompt informed by expert consensus (DICE and the Need-Driven Dementia-Compromised Behavior model are cited as sources, never reused) and are labeled untested. The UI, constants and code identifiers never use the DICE name, and nothing calls the checks validated or effective (literature review, OD-21). The item wording belongs to Nishita.

**circle_bar_buttons** (P0; reviewed by Yash 2026-11-21). Since OD-44 there is no separate bar: these rows are the moment buttons Log a moment shows first, and every other tag stays in the full list on the same screen. The names `bar`, `circle_bar_buttons`, `save_bar_buttons()` and `abc_observations.source = 'bar'` (a moment-button tap) are kept, so no migration is needed. `circle_id`, `tag_key` (foreign key to `behavior_tags`), `sort_order`. At most eight rows per circle and at least three with positive polarity, enforced in `save_bar_buttons(circle_id, tag_keys[])`. The numbers live in `bar_rules()` (3.2). Every new circle starts with the default bar (`behavior_tags.on_default_bar`), and a button keeps its `created_at` when the bar is saved again, so the 30-day hide rule counts from when it was added. The function requires owner and writes an audit entry (R14.2). A default set is seeded. The table has no direct write policy, so the function is the only writer. A constraint trigger repeats the limit of eight rows and the three-positive rule as a backstop, and `(circle_id, tag_key)` is unique. The default set and its labels are Nishita's (OI-13).
**bar_tag_hints** (P0 seed table, R14.15). `situation_key`, `tag_key` (foreign key to `behavior_tags`), `reason_text` (shown to the owner, for example "Suggested because you told us bath time is hard"), `sort_order`. About ten rows, written by Nishita and read-only to apps. The `situation_key` values are the options of the intake checklist, kept in the shared constants file. Wording is Nishita's (OI-13).
- **Live updates (R14.16, OD-35).** `evaluate_bar_flags(circle_id)` runs when the owner opens Today, so there is no background job. It creates a `bar_add` card when a tag not on the bar has at least 4 `abc_observations` in the last 7 days, and a `bar_hide` card when a tag on the bar has none in the last 30 days. The thresholds live in `app_settings` (proposals). A dismissed card for the same tag does not reappear for 14 days (proposal). Accepting a card (`decide_bar_flag()`) goes through the same limits as `save_bar_buttons()` (at most eight, at least three positive) and writes `bar_buttons_saved` and `bar_flag_decided`, and nothing changes without the owner.
- Cards are labeled **Pattern noticed**, list the underlying entries, and use neutral text ("hasn't been logged in 30 days"). They never say the person improved. Hiding a button deletes nothing: past observations stay, trends still count them, and the ABC form lists every tag.

**abc_observation_tags** (P0). `abc_id`, `tag_key`. Unique pair. Written only by `quick_log_observation()` and `save_abc_observation()`, which also keep a copy of the list in `abc_observations.tag_keys`, so a tag change bumps the observation's version and shows in its history (3.2). The UI shows "Tags organize notes. They are not diagnoses." (R6.5).
**good_moments_v** (P0 view, accepted by Yash 2026-11-25; R14.11, R5.15). A `security_invoker` view over `abc_observations` joined to `abc_observation_tags` where the tag polarity is `positive`. Columns: `id`, `circle_id`, `shift_id`, `observed_at`, `tag_key`, `note`, `author_id`. Same RLS as `abc_observations`, so a professional helper reads only their own rows. The shift-start and handoff screens read the previous shift's rows for "Good moments today", and the Good moments list reads the circle's rows. Text only: there is no photo column.
**caregiver_checkins** (P0 if time allows after J1 works, otherwise P1; accepted by Yash 2026-11-25; R18). `id`, `user_id`, `circle_id`, `shift_id` (nullable), `prepared` smallint CHECK 1 to 4, `stretched` smallint CHECK 1 to 4, `created_at`. RLS: select, insert and delete only where `user_id = auth.uid()`. The owner and every other role read nothing. No update policy. The table is left out of every view, the handoff, progress, exports and guidance context, and the safe logger never logs its values. Test: any other role reading the table gets no rows. The "Support for you" card is a constant in `src/content`, not a table.

#### Knowledge library and guidance

**knowledge_sources** (P0). Global, not per circle (R7.3 fields).
- `id`, `title`, `publisher`, `url_or_citation`, `published_or_reviewed_on`, `paraphrased_summary` (own words, never copied publisher text, HC-9), `applicability`, `limitations`, `reviewer`, `approved_on`, `version`, `terms_check_note` (HC-9), `status` enum (`draft`, `approved`, `retired`).
- CHECK: when `status = 'approved'`, all of reviewer, approved_on, applicability, limitations, summary and terms note are non-blank.
- Select policy for apps: `status = 'approved'`. Writes: none for app roles. Content comes from `content/library/*.json` via the import script (section 8).
- CHECK `knowledge_sources_not_forum` (4.1): `url_or_citation` may not point at a forum or social site (product safety: no user-generated content). `slug` is the stable key the import script uses.

**scenario_cards** (P0). `id`, `scenario_key` (`outing_conflict`, `declined_task`, `general_safety`), `slug`, `title`, `plain_explanation`, `uncertainty_statement`, `seek_help_text`, `match_keywords` (array of keyword groups), `priority`, `status` (same enum), `reviewer`, `approved_on`, `version`.
- `general_safety` is the card shown when nothing matches (R7.4).
- CHECK: approved cards need reviewer, approved_on, uncertainty and seek-help text.

**scenario_card_options** (P0). `card_id`, `position` (1 to 3, CHECK, so at most three options, R7.2), `option_text`, `source_id` (**NOT NULL**, foreign key to `knowledge_sources`), `preference_template` (text with placeholders such as `{preferred_name}`, `{hearing_note}`, used only when consent allows).
- Trigger: a card cannot become `approved` unless every option's source is `approved`. A source cannot move to `retired` while an approved card depends on it, unless the card is also moved off `approved` in the same transaction.
- Option texts must pass the same wording check as the AI validator (property E, and a content check in CI).

**red_flag_rules** (P0). `id`, `slug`, `category`, `kind` (`keyword`, `record`, `answer` for the "Is anyone in danger?" answer), `pattern_or_params` (JSON), `status`, `approved_by` (Nishita), `approved_on`. Also exported to the static bundle (keyword rules only) at build time. See section 6.

**guidance_requests** (P0). Provenance row (R7.12). `id`, `circle_id`, `user_id`, `created_at`, `input_mode` (`free_text`, `scenario_card`), `question_text`, `matched_card_id` (nullable), `response_mode` (`card`, `ai`, `fallback_card`, `no_match`), `red_flag_rule_ids` (array), `source_ids` (array), `context_refs` (JSON list of `{table, id, field}`, ids only), `consent_in_effect` (boolean at the time), `output_snapshot` (JSON of what was shown), `uncertainty_statement`, `disclaimer_version`, `ai_model_id` (nullable), `latency_ms`.
- Insert only through `record_guidance_request()`. No update or delete policy. Select: own rows, or all rows in the circle for the owner. The function reads the circle's consent itself (never from the caller), accepts only approved cards, sources and rules, accepts context entries only for confirmed profile fields marked `usable_for_guidance` that the caller may see (none without consent), and refuses `response_mode = ai` until a provider is chosen (OI-6). A code guard (`scripts/lib/guidance-sources-guard.mjs`) keeps guidance code to the library, profile fields and this log (4.1).
- The `question_text` is patient-related free text, so it lives in the database under RLS and never in server logs (P-4).

**suggestions** (P1). `id`, `circle_id`, `kind` (`profile_note`, `routine_note`), `target_table` (CHECK in `profile_fields`, `task_definitions`), `target_ref`, `proposed_change` (JSON), `evidence` (JSON list of entry references, CHECK non-empty so a proposal always shows its underlying entries), `status` (`pending`, `accepted`, `rejected`), `decided_by`, `decided_at`, provenance (`source_type = 'accepted_proposal'` on the resulting change).
- `decide_suggestion(id, decision)` requires owner. On accept it writes the target change, links the suggestion id and confirming user, and audits both. Nothing else may apply a suggestion (R3.7, S-6).

**review_flags** (P0 for the `bar_add` and `bar_hide` kinds, P1 for `support_pattern`). Pattern cards. `id`, `circle_id`, `kind` (`support_pattern`, `bar_add`, `bar_hide`), `task_definition_id` (nullable, used by `support_pattern`), `tag_key` (nullable, used by the bar kinds, foreign key to `behavior_tags`), `window_days`, `threshold`, `evidence` (entry ids), `created_at`, `dismissed_by`, `dismissed_at`, `accepted_by`, `accepted_at`. Unique open card per `(circle_id, kind, tag_key)`. Not a diagnosis, and the card text is fixed.

#### P1 and P2 content

**doctor_visits** (P1). `id`, `circle_id`, `visit_date`, `provider_name` (fictional), `summary_text`, `attachment_ref` (fictional demo file, optional), `status` (`awaiting_confirmation`, `confirmed`), `confirmed_by`, `confirmed_at`, provenance.
**follow_ups** (P1). `id`, `visit_id`, `circle_id`, `text`, `status` (`open`, `closed`), `closed_by`, `closed_at`.
- A view `care_instruction_followups` lists follow-ups of confirmed visits with source text "Visit on <date>" in the Care instructions section (R9.3). It does not write to `clinician_instructions`, and no code parses the summary for medication changes. A medication mention only shows the fixed prompt in R9.4.

**preview_forum_posts** (P2). `id`, `category`, `title`, `body`, `reviewed_by`, `is_sample` (CHECK true). Select only for authenticated users. No wearable table exists (R11 is roadmap, OD-12). No insert path exists (R10.3). The `preview_` tables are never referenced by guidance code, views or functions (R7.5, property E).

#### Audit

**audit_log** (P0). `id` (identity, ascending), `circle_id` (nullable for sign-in), `actor_id`, `action`, `record_table`, `record_id`, `occurred_at`, `metadata` (JSON of ids and field names, **no free text**).
- Actions (R2.8): `sign_in`, `member_invited`, `member_removed`, `role_changed`, `consent_changed`, `profile_edited`, `clinician_instruction_edited`, `medication_administration_verified`, `medication_verification_removed` (2.2), `handoff_submitted`, `handoff_read`, `carried_over_closed`, `handoff_profile_note_saved`, `handoff_profile_note_decided`, `guidance_requested`, `suggestion_accepted`, `suggestion_rejected`. Also logged: `invite_accepted`, `routine_template_saved` (R4.14), `doctor_visit_confirmed` (P1).
- Writers: row triggers on source tables, and the SECURITY DEFINER functions listed above. `authenticated` has no INSERT, UPDATE, DELETE or TRUNCATE right. A BEFORE UPDATE OR DELETE trigger and a TRUNCATE trigger raise an error for every role. There is no exception: the demo reset never deletes audit entries (OI-9, option B, decided by Yash 2026-11-25). It recreates the demo circle under a new id, so old entries belong to a circle that no longer exists and nobody can read them.
- Select: owner only (`has_role(circle_id, owner)`). Rows with `circle_id is null` (sign-in) are readable by the actor.
- Index: `(circle_id, occurred_at desc)`, `(circle_id, action)`.

#### Index and performance notes (NFR-4)
- Every policy column (`circle_id`, `user_id`, `created_by`) is the leading column of an index.
- Progress views read bounded windows (default 7 days) with indexes on `(circle_id, entry_date)`.
- The library is tiny, so it is read in one query and cached in memory per request.

---

## Guidance Design

### Scenario-card matching (P0, deterministic)

Scope: the two MVP scenarios from OD-2: `outing_conflict` ("Stroll & Purpose") and `declined_task` (for example a declined bath). A third card, `general_safety`, covers "no match".

1. The caregiver taps a moment button in Log a moment (matched through `match_tags`) and may type a few words (OD-44). There is no card picker.
2. For typed text the module lowercases, strips punctuation, and splits on whitespace. It scores each approved card as the number of its `match_keywords` groups that have at least one hit (a group is a list of synonyms, for example `walk, stroll, outing, bank, go out`).
3. The highest score wins if the score is at least 1. Ties go to the lower `priority` number, then to the lower `slug`. Same text always gives the same card (property E, testable).
4. Score 0, or a failed lookup, returns `general_safety`, with the text "No approved guidance matches this situation" and general safety and escalation information (R7.4).
5. The same input and library version always produce the same response. No randomness, no model call.

### Response structure (R7.2)

| Part | Source | Notes |
|---|---|---|
| Escalation notice | Static constant | Always at the top of Log a moment; urgent orange when any red-flag rule matched (R7.9, R14.6). |
| Plain-language explanation | `scenario_cards.plain_explanation` | Short, no cause stated (S-2). |
| Up to three options | `scenario_card_options` | Each shows source title, publisher, review date, link. |
| Relation to recorded preferences | `preference_template` filled from profile fields | Only from confirmed fields marked usable for guidance. Otherwise omitted, with the line "General guidance only". |
| Uncertainty statement | `scenario_cards.uncertainty_statement` | Always present (S-7). |
| When to seek professional help | `scenario_cards.seek_help_text` | Always present. |
| Disclaimer (section 8.1 text) | Static constant | Always present (R7.10). |
| Context used | `context_refs` | Opened by the caregiver (R7.8). |
| Label | Static | Options carry **Suggestion**. Profile facts quoted carry **Recorded**. |

The label for personalized lines shows the recorded fact and who recorded it, so a caregiver can see why a line appears.

### Red-flag rules (R7.9, S-3, J4)

Transparent rules, no model. Stored in `red_flag_rules` and mirrored to a static JSON file at build time. **All categories, keywords and thresholds are proposals for Nishita to approve (OI-1).** Matching only decides whether to show the escalation notice first. It never states a cause.

| Category (proposed) | Kind | Examples of what a rule looks for (to be approved) |
|---|---|---|
| Sudden change from baseline | keyword | "suddenly", "all of a sudden", "out of the blue", "not like him/her" |
| Fall or injury | keyword | "fell", "fall", "hit head", "bleeding", "injured" |
| New confusion | keyword | "new confusion", "doesn't recognize", "can't tell where" |
| Medication concern | keyword | "missed dose", "double dose", "took twice", "wrong pill", "unsure if taken" |
| Unsafe exit | keyword | "left the house", "out the door alone", "can't find", "wandered off" |
| Immediate danger | keyword | "emergency", "can't breathe", "unconscious", "choking" |
| Concerning physical symptoms | keyword | "chest pain", "severe pain", "fever" |
| Repeatedly unresolved tasks | record | Same task not completed on N consecutive recorded days (N proposed 3) |
| Escalating support needs | record | The R8.8 pattern rule has fired for any task in the last 7 days |
| Record flag | record | Any ABC entry in the last 24 h that tagged sudden change, fall, or medication issue |
| Safety check answered yes | answer | The caregiver answers yes to "Is anyone in danger?" in Log a moment (R14.6). Always shows the escalation notice first. |

Behavior:
- Keyword rules run in the **browser** (from the static bundle) before the request, and again on the **server**. The notice can appear even if the network call fails (E-7).
- Record rules run on the server only.
- **Fail closed.** If rule evaluation throws, the escalation notice is shown.
- The escalation text is the S-3 sentence from a shared constant. It is a prompt, not an automatic call.
- Property K: whenever any rule matches, the first item in the render list is the escalation notice, above every suggestion.
- Matches are stored in `guidance_requests.red_flag_rule_ids`, and an ABC save that matches also sets `escalation_shown` (R6.10).
- Rules are word-based, so they will miss some phrasing and match some harmless text. That is a known limit. The disclaimer and "when to seek help" text stay on every response.

### Context used and consent (R7.8, R2.6, R2.7)
- The server reads the current consent. When consent is revoked or no field is confirmed and flagged `usable_for_guidance`, it reads no profile fields for guidance, builds no `context_refs`, and the response shows "General guidance only". No AI call is made.
- Otherwise only profile fields that are `confirmed` and flagged `usable_for_guidance` (preferred name, communication and sensory needs, enjoyed activities, stated preferences) are read. `context_refs` lists exactly those, and the caregiver can open the list. Draft intake fields, ABC free text, handoff text and instructions are not used in P0.

### Library content model and approval workflow (R7.14, OD-9, HC-9)
1. Content lives in the repo as `content/library/*.json` (sources, cards, options, red-flag rules). Nishita writes and edits it by pull request. Each source holds a link and a paraphrase.
2. Statuses: `draft` to `approved` to `retired`. A reviewer and date are set only by Nishita's commit (CODEOWNERS style rule in the repo, to be set by Yash).
3. The import script loads the files into Postgres with the service role. It refuses to mark an entry `approved` if required fields are blank (same checks as the database CHECKs).
4. Target library size is 8 to 15 entries, covering both OD-2 scenarios. Candidate sources are in requirements 10.1. None is approved yet.
5. A CI check scans card text for banned patterns (section below) and fails the build on a match.

### Log a moment: the record, the safety notice and the tips (R14, R7, OD-4, OD-44)
Since OD-44 this is the only logging and guidance path. A text button "Log a moment" (no icon) floats above the navigation bar on every screen and opens one sheet. A moment-button tap or saved words create the record first (Property T); there is no separate bar, "right now" screen or `/guidance` flow. The sheet shows, from the top: (1) the safety notice, (2) the line "Save a hard moment or a good one. You can add more later.", (3) "Is anyone in danger?" for a hard moment, (4) the moment buttons (the owner's first choices, then "More") and a box for a few words, (5) up to three tips beside them, which update as the choice or the words change, and (6) the optional details: before, after, the four checks, "I tried this" and "Did it help?". The heading "What happened?" is not used (R6.12). Closing the sheet keeps the record; with no details it is marked "to finish".
- **The safety notice is always shown (R14.6).** Both S-3 lines sit at the top in `--accent` text on `--accentbg` (contrast about 6.4 to 1). When a red-flag rule matches (R7.9), rule evaluation fails, or the answer to "Is anyone in danger?" is yes, it switches to `--urgent` on `--urgentbg` (about 4.7 to 1), adds the word "Urgent" with a warning icon (R17.4), pulses twice over about one second, and stays orange. The pulse is a CSS animation of the notice only, never repeated, below three flashes per second (WCAG 2.3.1), and `prefers-reduced-motion` removes it. It is above every tip in the visual and the reading order (Property K). A yes, or a red-flag match on the moment's own typed words, sets `escalation_shown` on the record, so the record flag (OI-1, part A) and R5.12 pick it up. Red that comes only from the record signals (for example a recent marked moment) or from failed rule evaluation turns the notice orange but does not mark the new moment, so one marked moment does not mark every moment of the next 24 hours (task 3.3).
- **Tips come from approved cards only.** The matcher selects scenario cards by the tapped tag and the words typed. A tag counts as one keyword group through `scenario_cards.match_tags` (a list of `behavior_tags` keys, added in task 3.3, imported from `library.json` like `match_keywords`). Proposed mapping, for Nishita to see before it ships: `distress_during_hygiene` to "A declined task", `wandering_or_exit_seeking` to "Wants to go out", `repeated_questions` to "Asks the same question again", `sleep_or_late_day_changes` to "Restless late in the day". Each tip shows its source, review date and an uncertainty statement. With no approved match, the screen says so and shows general safety information (R7.4). The intent in OD-4 is a "Help now" answer that is better than a web search because it uses only approved sources. It is informational. Every action is the caregiver's decision.
- **The four checks.** They are our own list (`body`, `needs`, `surroundings`, `approach`) and are shown under the heading "Things to check" and saved as "Things I checked", with the helper line "Ideas that could help. Tick any that fit, or add your own." They are a prompt informed by expert consensus and are labeled untested (literature review V2, OD-21 gate). They are not DICE and are never called evidence-based, validated or effective. **A fixed step is always shown with the four checks:** "A new or sudden change means contacting the person's clinician." The step is a shared constant (wording approved by Nishita) and is not part of any rule that can be switched off. They support asking a clinician when the body check applies (S-3). They never produce a cause (R6.7).
- **Danger guidance.** When a caregiver reports a physically dangerous situation, the content is limited to: keep a safe distance, remove hazards, call emergency services and tell them the person has dementia, and contact the clinician. It contains no restraint advice (R14.7) and no medication advice. It does not repeat the research statement that medication may come first for aggression that risks harm, because the product never makes or suggests medication decisions (S-4).
- **"I tried this" and "Did it help?".** The tip links through `guidance_option_id` and the answer fills `outcome` (calmer is stored as `more_comfortable`, plus `about_the_same`, `more_upset` and `not_sure`, task 3.3). The screen never states or implies that the tip caused the result (R7.11, R14.8).
- **De-escalation tips are consensus, not trial results.** The literature review found no trial support for de-escalation steps at home. The cards say "some caregivers find" and keep the uncertainty statement.
- **Positive buttons skip the danger question and the tips (R14.11, R14.20).** They save the moment and offer an optional "What helped?" note. The safety notice stays at the top in its cream state.

### P0 AI card matching (OD-43, R7.16 to R7.18)
The model never writes text the caregiver sees. It only picks one approved card when the keyword matcher finds none.
1. **Order.** Red-flag rules run on the typed text first (R7.9). The keyword matcher runs next. The model is called only when the matcher finds no card, the circle's `allow_ai_assistance` is on and `AI_GUIDANCE_ENABLED` is `true`. Otherwise nothing leaves the app.
2. **Request.** One call through the `GuidanceModel` adapter (one file for the OpenAI client). The prompt holds the typed text and the list of approved card ids with titles. No profile fields, names, records or other circle data. Reasoning is set as low as the model allows and the output is capped at a few tokens, so a call stays near $0.0002.
3. **Output.** A JSON object `{"card_id": "<id>" | null}`. The validator accepts only an id from the supplied list. Anything else is treated as "none". Free-form text is discarded.
4. **Display.** The existing card renderer shows the card's approved wording, labeled **Suggestion** with "closest saved guidance" (draft wording, Nishita approves) and the disclaimer. The caregiver can pick another card from the list.
5. **Fallback.** Error, timeout (`AI_TIMEOUT_MS`, proposed 5 s), "none" or an unknown id: the existing no-match response (R7.4). Nothing is shown about the failure beyond that.
6. **Provenance.** `record_guidance_request()` allows `response_mode = 'ai'` only when `matched_card_id` is an approved card, the circle's opt-in is on and the flag row is on. The row stores `ai_model_id` and the card id. The typed text follows the same rules as today and is never written to server logs (S-8).
7. **Code guard.** The OpenAI client lives only in `src/server/guidance/` and is covered by `scripts/lib/guidance-sources-guard.mjs`. Guidance code still cannot import the general data client. Since OD-46, `src/server/trends/` may call the adapter's `summarizeWeek` method and nothing else in `src/server/guidance/`. The guard allows that one import.
8. **Weekly summary.** Replaced by the AI week summary (OD-46), which uses the same adapter. See "AI week summary" under Progress and Pattern Design.
### P1 AI path (live guidance over the approved library)

Not started until P0 works. Provider is open (OI-6). Amazon Bedrock is a candidate because AWS sponsors the hackathon. Its availability, cost, regional limits and terms are unverified (HC-9), and this design claims nothing about it. The provider sits behind a `GuidanceModel` adapter with one method, so switching providers changes one file.

Steps and controls:
1. **Gate.** Run only if `allow_ai_assistance` is on and the feature flag is on (R2.6, R2.7). Otherwise cards only, with no patient data in any AI request. Even the caregiver's typed question is withheld from the model without the AI opt-in, because it describes the person.
2. **Retrieval.** Limited to `approved` sources and cards for the matched scenario. With 8 to 15 entries, all approved entries of that scenario can go in the prompt. Forum and other user-generated content are not reachable by this code (separate tables, import boundary).
3. **Minimization.** The prompt holds the situation text, approved source summaries with ids, and only the `usable_for_guidance` fields. It uses "the person", not the name, unless the preferred name is needed for a phrase. No ABC history, handoffs, instructions, or other identifiers.
4. **Constrained output.** The model must return JSON: up to three options, each with `source_id` from the supplied list, an uncertainty statement and a seek-help statement. Free-form output without a source is rejected (R7.4).
5. **Output validation (`validateAiOutput`).** All checks must pass:
   - JSON matches the schema, at most three options.
   - Every option cites a supplied source id. No unknown id.
   - Uncertainty statement and seek-help statement are present and non-empty.
   - No diagnosis or staging language (for example "diagnos", "stage of", "caused by the disease", "progression").
   - No medication language (dose words, "mg", "increase", "decrease", "skip", "stop taking", "extra", and the like).
   - No outcome promises ("will work", "guaranteed", "will calm", "will stop").
   - No deception or coercion patterns ("tell him that it", "pretend", "lie", "trick", "make him", "force", "punish", "say it is closed").
   - Pattern lists live in one file, are approved by Nishita, and are shared with the card CI check.
6. **Fallback.** Any validation failure, model error, or timeout (configurable, proposed 8 s) returns the card response and the line "Live guidance is unavailable. Showing saved guidance." The failure code is stored in `guidance_requests`.
7. **Limit.** Pattern lists are a safety net, not proof of safe text. They need a reviewed test corpus from Nishita, and the output stays labelled **Suggestion** with the disclaimer.
8. **Provenance.** Same `guidance_requests` row with `response_mode = ai`, model id, sources and context refs (R7.12).
9. **Terms.** Provider and model terms are checked and logged before use (HC-9).

### Turning guidance into an ABC entry without implying cause (R7.11)
- After a response, the screen offers "Record what happened". It opens the ABC form with `guidance_request_id` and `guidance_option_id` set.
- The form shows "You tried: <option text>" as a separate read-only line. The fields keep the neutral prompts ("What did you see or hear afterwards?"). No field or tag is named "result", "worked" or "effective".
- The saved record shows the link both ways. The system never counts how often an option "worked", and no view aggregates outcome by option.
- If the caregiver skips this step nothing is recorded.

---

## Progress and Pattern Design

All progress views are `security_invoker` views over RLS-protected tables, so a user only sees their own circle. Every number links to the underlying entries (R8.2). Each shows who recorded the entries (R8.7).

### Indicators (R8.1), default period 7 days

| Indicator | Query (plain terms) | Label |
|---|---|---|
| Support-level history per task | Per task and day, the latest `support_level` of completed entries | Recorded |
| Status counts | Count of `task_entries` grouped by `status` in the period | Recorded |
| Positive and comfort observations | ABC rows with a positive or neutral tag, or `outcome = more_comfortable` | Recorded |
| Handoff continuity | Count of handoffs submitted and read, and carried-over items closed in the period (a closed follow-up is a closed carried-over item) | Recorded |
| Support-level pattern card (P1) | Rule below | Pattern noticed |

- No incident count or checklist completion is the headline (R8.4). The first tile is "Comfort and participation".
- No score, stage or "decline" ranking exists in any view or column (R8.5). A higher support level is shown as plain text with the neutral label.
- The page states "Trends are based on what caregivers recorded. They do not diagnose or explain why something changed." (R8.6, shared constant, approved 2026-11-25).
- Helpers read counts only, through `progress_summary_counts(circle_id, from, to)` (5.1). It is a function, not the view `progress_summary_helper_v` first planned, because it counts rows a helper cannot read one by one and every view in `public` runs as the caller. The detailed views (`progress_task_support_v`, `progress_status_counts_v`, `progress_comfort_observations_v`, `progress_handoff_continuity_v`) return rows only to owners and family caregivers.
- Each tile has an evidence drawer: the list of entries with recorder name, time and link.

### Trend labels (R8.11, R8.12, OD-32), P1
The view `progress_trends_v` (a `security_invoker` view) compares the selected period with the previous period of the same length. It labels each area "More independence this week" (`up`), "About the same as last week" (`same`) or "More support used this week" (`more_support`). The labels describe the recorded entries. They do not describe the person's condition, and the page says so, followed by the R8.6 line. Each label is **Pattern noticed**, has an evidence drawer, and shows who recorded the entries (R8.7).
- **Rates, not counts.** Each area compares a rate (matching entries divided by all entries in that area), because shifts and days vary.
- **"About the same" band.** A change of less than 10 percentage points is `same` (OD-32, OD-14).
- **Minimums.** If either period has fewer than the minimum entries (OI-8), the area shows "Not enough entries to show a trend" (R8.9). No interpolation.
- **Support level is included per task.** The "How tasks were done" area reads the `support_level` of `completed` entries, one row per task, never added into one overall number (R4.9). Neutral wording is mandatory (R8.5). The schema has no column for a total, a stage or a ranking.
- **Helpers.** They read counts only and see no trend labels (OI-3).
- **Schema guard.** A test fails if the view or any progress view has a column whose name contains `score`, `stage`, `decline`, `severity_rank` or `risk`.
- **Tone (R8.12).** When an area shows more support used, the card states it neutrally and factually. It may add one gentle **Suggestion** drawn from an approved library entry or from the caregiver's own recorded pattern (for example "mornings have gone more independently"), and the line "Consider mentioning this to the care team if it continues". With no approved match, the card shows only the neutral observation and the care-team line. The tone is never allowed to hide a real change. If a red-flag rule (R7.9) matches, the escalation notice renders above the card. Nishita approves the exact wording of the labels and the care-team line.

Areas (decided by Nishita, OD-32):

| Area | Recorded entries used | `up` means |
|---|---|---|
| Comfort | Comfort taps, ABC outcomes and positive tags | A higher share of `more_comfortable` outcomes and positive entries |
| Relationships | Positive and neutral ABC tags | A higher share of positive interactions |
| Meals | Meal-related tasks (needs a task category field on `task_definitions`), including support level | A higher share `completed` or `offered`, or lower support used |
| How tasks were done | `support_level` of completed tasks, per task | Lower support used on the same task |
| Participation | Task status across all tasks | A higher share `completed` or `offered` |
| Continuity | Handoffs and carried-over items | A higher share of carried-over items closed |

### Pattern rule (R8.8, OD-14), P1
Implemented once as a pure function `detectSupportPattern(entries, windowSize = 5, threshold = 3)` over a task's recorded entries. Query code only fetches the data. Parameters are stored in `app_settings` so they can be configured.

1. Take completed entries with a recorded `support_level` for one task. Use the latest entry per day.
2. Take the most recent `windowSize` recorded days (the window). The recorded day just before the window is the reference day.
3. A window day counts when its level is higher than the reference day's level (rank: independent < verbal cue < visual cue < partial physical < full).
4. The rule fires **exactly when** the count is at least `threshold`. At 2 it does not fire. At 3 it does.
5. Fewer than `windowSize + 1` recorded days gives "Not enough entries to show a trend" and no card.
6. The baseline in step 2 is this design's proposal. The requirement does not define "higher than what" (gap G4, OI-2).

The card is labelled **Pattern noticed**, lists the entries, offers "Consider discussing this with the care team if appropriate", and has a dismiss action (stored in `review_flags`). It states no cause.

### Little data (R8.9)
Each tile has a minimum entry count (proposed 3 entries in the period, OI-8). Below it the tile shows "Not enough entries to show a trend". The code never interpolates or fills gaps.
### AI week summary (R8.14 to R8.28, OD-46)
Mockup: `docs/decisions/images/progress-trends-ai-mockup.png` (fictional data, draft wording). Only the owner and members with `can_see_trends` other than helpers see it. Helpers keep the counts view.

**Screen order.** (1) The escalation notice, if a red-flag rule matched an entry in the period. (2) "The week in short". (3) "What went well". (4) "What might need a change". (5) "Times of day". (6) The guidance disclaimer and the R8.6 trend note. Every section has "See the entries" (R8.2). The section titles are drafts for Nishita.

**Pipeline, on request.** All of it lives in `src/server/trends/` (`server-only`).
1. **Facts.** A pure function `buildWeekFacts(rows)` turns the period's rows from the 5.1 views, `task_entries` and `abc_observations` into one structured object: per task the statuses and the latest support level per day, carried-over items and whether they are still open, "What got in the way" choices, moments with tag polarity, time group and outcome, and the tips tried (`guidance_option_id`). Every fact keeps its entry ids. No free text, no names (the person appears as "the person"), no check-ins. The facts may keep who recorded each entry for the fixed version and the evidence drawers, but that field never goes into the request (step 4).
2. **Time groups.** A task uses its `time_group`. A moment uses its local time in the circle's time zone: morning before 12:00, afternoon 12:00 to 17:00, evening from 17:00 (proposed, Nishita confirms). `named_shift` tasks go to the group of their due time.
3. **Selection rules (rule-based).** "What might need a change" items are picked by code, not by AI: a task not done on at least 3 days, or a carried-over item still open at the end of the period. Clinician-recommended and medication tasks are marked `no_suggestion`. AI only words the items it is given.
4. **AI call.** Only when `allow_ai_assistance` is on and `AI_TRENDS_ENABLED` is `true`. One call through `GuidanceModel.summarizeWeek(facts, approvedCards)` with `store: false`. The request is built field by field from the facts and carries no free text, no names, no `recorded_by` and no caregiver role keys, so the model cannot compare or name caregivers (R8.20, R8.25). The prompt carries the wording rules (no cause, condition, stage, medication, judgment or support-level counts; declined is a choice; tip outcomes are "seen together").
5. **Output schema.** JSON: `summary` (at most 80 words); `went_well` and `needs_change` (at most 4 each), each with `title`, `text` and `entry_ids`; an optional `suggestion` on a `needs_change` item with `text` and `source` (an approved card id or `own_pattern`); `times_of_day` with `text`; `inferences` (at most 4), each with `section`, `text`, `claim` and `entry_ids` (see "Patterns and inferences" below).
6. **Validator (`validateTrendOutput`).** Every `entry_ids` value comes from the facts. Every `needs_change` item matches a selected item, at most once. A suggestion appears only on an item without `no_suggestion`, and its source is a supplied card id or `own_pattern`. All text passes the `validateAiOutput` pattern lists plus a trends list (for example "sundown", "irritab", "agitat", "worked", "caused", "because of", "due to", "declin", "worse", "better"), with at most one number and at most two task names in a sentence. **All or nothing (R8.19, Suchith, 2026-12-02).** The output is accepted only when all four sections pass: the summary, "Times of day", and in "What went well" and "What might need a change" at least one passing item each when the facts give that section candidates, with AI text for every rule-selected "What might need a change" item. No item falls back to a fixed sentence inside an AI screen. Inferences are checked separately by `verifyClaim` and the text checks below; a failing inference is dropped with no replacement and does not fail the screen.
   **Repair call (optional, one at most).** When the first output fails, the server may make one more `summarizeWeek` call that carries the original request unchanged, the failed parts only (section and item key, with the failed text), and the codes of the rules each part broke (for example `form_word`, `pronoun`, `two_numbers`). It adds no data beyond the original request, uses `store: false`, and counts as the second call within the same `AI_TIMEOUT_MS` budget as the first. Passing parts of the first output are kept; the repaired parts replace the failed ones, and the merged output goes through the whole validator again. There is no third call.
7. **Version without AI.** The same four sections from fixed sentence templates over the same facts (the H1 to H5 drafts in the decision record), labeled **Pattern noticed** without the AI label. Used for the whole screen when AI is off, the opt-in is off, the call fails or times out, or the output still fails after the repair call. The screen never mixes AI text and fixed sentences. Every rule-selected "What might need a change" item shows in either version, never hidden (R8.16). The version without AI has no inferences.
8. **Names.** The server puts the preferred name and caregivers' display names into the text after validation, from placeholders such as `{person}`. The provider never sees a name.
9. **Cache.** Table `trend_summaries` (`circle_id`, `period_start`, `period_end`, `facts_hash`, `output` JSON, `ai_model_id`, `created_at`). RLS: read for the owner and members with `can_see_trends` other than helpers. Written only by a SECURITY DEFINER function called from the server. A new call happens only when `facts_hash` changes. A cached output, inferences included, is validated and verified again when read. The output is labeled AI-generated and is never shown as Recorded. After a failed call or an output that still fails after the repair call, the same `facts_hash` waits 10 minutes before the next call (an in-memory backoff per server instance, review on #11, 2026-12-03).
   **Known limit (review on #11, 2026-12-03, open for the team and Nishita).** `save_trend_summary` is granted to `authenticated` and accepts any JSON, so a member with "Can see trends" could call it from the browser and store text that passes the validator; it would show as "Written by AI". The server does not sign the stored output. The AI is off unless `AI_TRENDS_ENABLED=true` and the circle's AI opt-in is on. A server-only signature over `output`, checked on read, would close this.
10. **Suggestion action.** "Try this in the plan" opens the routine editor (`/more/routine`) with the task selected. Nothing changes until the owner saves, and saving is audited as today (S-6). Plan suggestions in Schedule (R15.3) stay P1.
11. **Logs.** No facts, prompts or outputs in server logs (S-8). Failures log only a code.

#### Patterns and inferences (R8.22 to R8.27)
Option A (Suchith, 2026-12-02, draft for Nishita). The model finds its own patterns, with no fixed list of pattern types. The server shows a pattern only after it has checked the pattern against the data.

**Flow.** The server sends the same structured facts as step 4: no free text, no names, no `recorded_by` and no caregiver role keys (R8.20, R8.25). The model returns `inferences[]` (at most 4). Each inference has `section` (`summary`, `went_well`, `needs_change` or `times_of_day`, R8.27), `text` (plain words, hedged, for example "Afternoons may be a tiring time for {person}"), `claim` (below) and `entry_ids`.

**Claim format.** A small, closed filter language that the server can evaluate. The model may choose any combination of conditions, which is what lets it find patterns nobody listed in advance.
- `subject`: `task_entries` or `moments`.
- `where`: a list of conditions over the sent fields only: `time_group`, `task` (a task key), `status` (one or more task statuses), `not_done_choice` (a "What got in the way" choice), `moment_polarity`, `moment_tag`, `outcome`, `tip_tried`, `weekday`, and `after` (an entry of a given kind earlier the same day, in the circle's time zone).
- `count` (optional): the number of matching entries the claim states.
- `compare` (optional): the same filter applied to the rest of the period, so a contrast is stated as two counts (for example 4 hard moments in the afternoon against 1 in the rest of the day).

**Verification (`verifyClaim`, pure, in `src/server/trends/`).**
1. A claim with an unknown subject, field or value fails.
2. Evaluate the filter over the facts.
3. The cited `entry_ids` must be exactly the matching entries, or a subset of them when the claim states a count.
4. At least 3 entries must match (the OI-8 minimum).
5. Every stated count must equal the computed count.
6. With `compare`, both counts must equal the computed counts and the contrast must hold in the stated direction.

A failing inference is dropped, and nothing is shown in its place (R8.23).

**Placement check (`checkPlacement`, pure, in `src/server/trends/`, R8.27).** Runs after `verifyClaim`, on the claim's `where` conditions.
- `went_well`: only when the claim selects tasks that went ahead (`status` `completed` or `own_choice`), good moments (`moment_polarity` `good`) or calmer outcomes (`outcome` `more_comfortable`), and has no not-done condition (no `status` `not_done` and no `not_done_choice`).
- `needs_change`: only when the claim selects `status` `not_done` (tasks that did not happen or were put off).
- `times_of_day`: only when the claim has a `time_group` condition.
- `summary`: accepts any verified claim.

A misfit is dropped, with nothing in its place. At most 2 inferences are kept per section, in the model's order, so a positive pattern cannot push out one about a real change (R8.12).

**Text checks (R8.24, R8.26).** The `validateAiOutput` pattern lists, the trends list and the per-sentence rules (for example pronouns, form words, one number per sentence) apply to each inference. A word that describes the person's state (for example "tired") must come from a "What got in the way" choice or a moment tag recorded in the cited entries, or from that choice's or tag's entry in the paraphrase list `INFERENCE_STATE_WORDS` in `src/content/ai-output-patterns.ts` (draft for Nishita, R8.24; for example "Tired" allows "tired" and "worn out", "Did not want to right now" allows "not in the mood" and "did not feel like it"). Any other state word, and any condition word, fails. An inference may not tell the caregiver what to do: words such as "try", "should", "make sure" or "consider" fail. Advice stays a **Suggestion** in "What might need a change" (R8.16).

**Tone and names (R8.28, draft for Nishita).** The prompt asks for a caring colleague describing the week: warm, plain, short sentences at about an 8th-grade reading level, using `{person}`, with no form labels ("Tired was chosen"), no lists of data, no task status words and no judgment of the person or a caregiver. The validator keeps the form-word and status-word checks. Pronouns: the profile has no pronouns field today, so the AI text uses `{person}` only and the pronoun check stays. If a pronouns field is added to the profile, the request carries only a pronoun set key (no name), the prompt allows that set, and the pronoun check accepts only that set.

**Display.** Each inference shows in its own section, under that section's AI text, with "See the entries" (R8.2). In "What might need a change" an inference never carries a **Suggestion**; suggestions stay on the rule-selected items (step 3, R8.26). Each inference and is labeled **Pattern noticed** with the AI label "This is suggestive and AI generated, not medical advice". Names are filled in after the checks (step 8). A professional helper never sees them (R8.21). With AI off, the opt-in off or the call failed, there are no inferences.

**Cache.** The output with its inferences is stored in `trend_summaries` and verified again on read, like the rest of the output (step 9).

**Data option B (open, OD-46).** If the team allows notes, they are added to the facts only after the opt-in, the consent text says notes go to OpenAI, and the HC-9 check is updated.

---

## Frontend Design

### Route and screen map

| Route (under `/c/[circleId]` unless noted) | Screen | Req |
|---|---|---|
| `/sign-in` (no circle) | Sign in, with demo banner | R2.1 |
| `/onboarding/[stage]` | Orientation in two stages (`your-role`, `how-to-use`; R1.2, R1.9 to R1.11, #51), each saving two of the four parts, required once, progress saved, reopen anytime from the menu. The escalation notice and the care contacts stay reachable on every orientation screen (E-7) | R1 |
| `/today` | Today: plan summary, shift status, carried-over items, recent profile updates, open follow-ups | R4.2, R5.2, R5.8 |
| `/profile` | Person profile (preferred name first), "What matters to me", separate "Entered from clinician or care team" section, history view | R3 |
| `/tasks` | Today's plan grouped Morning, Afternoon, Evening, shift. Tapping a task opens the entry sheet as a popup on this screen (status, then support level). There is no separate entry page | R4 |
| `/shift` | Redirects to `/today` (tabs from six to five, 2026-12-02). The shift start section is the top of Today, above the plan summary: latest handoff, changes, tasks carried over, follow-ups, relevant profile notes, then the thought for today) and in-shift actions. `/shift/handoff` stays, opened from the "End of shift" link, and the Today tab shows as current on it. Thought for today (R5.16 to R5.18): the approved lines are a constant in `src/content`; the screen keeps a per-device deck in `localStorage` (the ids already shown, plus the dismissed shift ids), picks the next unshown line, and starts a new deck once all are shown. No table, so nothing about it reaches the database (Yash, #51 option a; option b, a per-user order from the shift count, would need a query on every shift) | R5.1 to R5.3, R5.16 to R5.18 |
| `/abc/[id]` | A saved moment: detail, finishing it later, and its links | R6, R14.9 |
| Log a moment sheet (opened from the floating button on every screen; replaces `/guidance` and `/abc/new`) | The record, the safety notice, the moment buttons and words, the tips, and the optional details on one screen (OD-44) | R6, R7, R14 |
| `/handoff/draft`, `/handoff/[id]` | Shift summary from the records, a pre-selected "Add to the next shift" or "Don't add" per unfinished task, one note, initials, submit; then view, carried-over list, "I've read this", add to profile, addendum (OD-44) | R5 |
| `/progress` | Trends: the AI week summary and its sections, or the same sections without AI, with evidence drawers (OD-46). Shown to the owner, and to members with `can_see_trends`; helpers see counts only | R8, R8.13, R8.14 to R8.28 |
| `/schedule` | Shifts as time blocks by day. The owner opens and edits any shift and its tasks, and sees availability and open suggestions. Others open only their own shifts ("Your shift") and can send a suggestion | R19 |
| `/setup` | The owner's first-time setup: circle, profile and intake Essentials, caregivers and invite links, then schedule and access. Can be left and resumed. Each step is read from the records by `owner_setup_progress()` (owner only), so nothing about a step is stored; `finish_owner_setup()` sets `care_circles.setup_finished_at` once the four required steps are done (access is optional). A circle with a `demo_key` skips it (task 1.13) | R15.8 |
| `/more/members/[memberId]/access` | The owner's access switches for one member | R20 |
| `/settings/members`, `/settings/consent`, `/settings/audit` | Owner screens | R2 |
| `/previews/forum` | Labelled read-only preview (P2, built last) | R10 |
| `/visits` | Doctor visit record and confirmation (P1) | R9 |

- Navigation: bottom bar with Today, Tasks, Shift, Schedule, Trends, More (Schedule from R19.1, task 3.11; Trends from OD-45, the route stays `/progress`) (44 px targets, labels with icons). The "Log a moment" text button floats above it on every screen (OD-44). Proposed for OD-44, for Suchith to decide: Today, Schedule, Shift, Trends (shown only to the owner and members with `can_see_trends`), More, with Tasks reached from Shift and Schedule.
- Joiner onboarding (R15.9) adds an availability step after the two orientation stages, which can be skipped and edited later from More. Log a moment is one tap away on every screen, and its tips need no second step (R7.1, R14.1).
- Access errors render the same plain "You don't have access" screen for every blocked case (E-3).

### Mobile and accessibility (NFR-1, NFR-2, A-1 to A-7)
- Single column, no horizontal scroll at 360 px. Test viewports 360, 390 and 768 px.
- Tap targets at least 44 by 44 px (a shared Tailwind class, plus an automated size check in end-to-end tests).
- Status and support level use text plus an icon, never color alone (A-3). Contrast at least 4.5:1 (token palette checked once).
- Visible labels, inline errors, entered data kept on error (A-6, E-2). Error text is linked with `aria-describedby`.
- Logical focus order and focus move to the heading after navigation. Headings and landmarks on every screen (A-2). Chips and tags are real buttons with names.
- Zoom to 200% without loss (A-4). Reduced-motion preference respected, with no animation required to understand state (A-5). No timeouts on guidance or handoff.
- Guidance flow: one primary action per screen, short sentences, no jargon (A-7).
- axe runs on every P0 screen in the end-to-end suite (section 11). Axe does not catch everything, so Suchith also does a keyboard and screen-reader pass on J1.

### Drafts, retry and idempotency (R5.13, NFR-5, E-4)
- Forms with free text (task note, ABC, handoff, guidance question) write to IndexedDB on every change, keyed by a stable `client_id` generated when the draft starts.
- Handoff drafts are also saved to the server as `status = draft` on a short debounce, so another device can resume.
- The save indicator reads "Saved" or "Not saved yet". On a failed save the client retries with backoff and the same `client_id`. The server upserts on `unique(circle_id, client_id)`, so a retry never makes a duplicate. A completed save removes the local draft.
- If the page reloads after a failure, the draft is restored and the retry continues.
- Expired session (E-9): the route handler returns a "session expired" code. The client keeps the draft, redirects to sign-in with a `returnTo`, and restores the draft and route after sign-in.

### Conflict handling (E-5)
- Every editable record carries `version`. The client sends `expected_version`. A mismatch returns a conflict code and the current record.
- The conflict dialog shows "Your version" and "Latest version" side by side, with "Keep mine as a new edit" and "Use latest". The earlier version stays in `record_versions`. Nothing is overwritten silently.

### Theme, night view and info points (R17, OD-23, OD-24)
**Tier (OD-35).** P0 builds every screen on these tokens from the first day, with the day palette and the info points. The night values, the three-way switch and the head boot script are added at a Dec 1 checkpoint if the screens are stable, and otherwise move to P1. The night view is not claimed as accessible or calming until it is tested with older caregivers (R-15).

**Tokens.** Colors are CSS variables on `:root` (day) and `[data-theme="night"]` (night), mapped in the Tailwind configuration, so the layout is identical in both views. Palette: Soft lavender (OD-24). Contrast ratios below were recomputed on 2026-11-21: every text pair is at least 4.7 to 1 (AA needs 4.5 to 1). Palette change 2026-12-04: the yellowish brown became teal and red became clay orange; the night values below are proposals, to be checked when the night view is built.

| Token | Day | Night | Use |
|---|---|---|---|
| `bg` | `#F6F4F9` | `#1D1A23` | Page |
| `surface` | `#FFFFFF` | `#27232E` | Cards |
| `ink` | `#28232F` | `#E8E4EE` | Text |
| `muted` | `#5A5266` | `#B3ABC0` | Secondary text |
| `primary` | `#5B4B8A` | `#BFB1EA` | Actions, links, focus ring |
| `onprimary` | `#FFFFFF` | `#1E1738` | Text on `primary` |
| `accent` | `#0B5F61` | `#8FD6D3` | Calm label text (teal) |
| `accentbg` | `#E4F3F2` | `#143432` | Calm label tint |
| `accentfill` | `#1F8A8C` | `#4FB5B3` | Graphics only: chart bars and rings (3 to 1 or more against the surfaces, not for text) |
| `urgent` | `#B14A1B` | `#F4A97F` | Escalation notice and alerts (clay orange, never red) |
| `urgentbg` | `#FDEBDD` | `#3A2417` | Escalation notice tint |
| `border` (new, proposed) | `#857C93` | `#847C91` | Field outlines, card edges, icon buttons (3 to 1 or more) |

- **Non-text contrast.** `border` is 3.3 to 4.3 to 1 against `bg`, `surface`, `accentbg` and `urgentbg` in both views. The focus ring reuses `primary` (6.8 to 8.7 to 1 against the surfaces). WCAG needs 3 to 1 for these (R17.2).
- **No flash of the wrong theme.** A small inline script in the page head sets `data-theme` before the first paint, so a night-shift caregiver never sees a bright flash. Two `theme-color` meta tags with `prefers-color-scheme` conditions match the phone status bar. The manifest holds one default.
- **Switch (R17.1).** A three-way control on the shift screen: Auto, Day, Night. Auto follows `prefers-color-scheme`. Day and Night override it. The choice is stored in `localStorage` on the device. There is no `user_preferences` row because nothing needs cross-device sync.
- **Motion.** No flashing and no large animated areas. The one exception is the two slow pulses of the urgent notice in Log a moment (R14.6, R17.2). `prefers-reduced-motion` turns off remaining transitions and that pulse.
- **Color never carries meaning alone (R17.4).** Task status, support level, tag polarity, `origin` and urgency each have a text label or icon. `urgent` is used only by the escalation notice.
- **Allowed pairs.** A unit test reads the token file and checks an explicit list of allowed pairs: text pairs at least 4.5 to 1 (ink and muted on `bg` and `surface`; `primary` on `bg` and `surface`; `onprimary` on `primary`; `accent` on `accentbg` and `surface`; `urgent` on `urgentbg` and `surface`) and `border` and focus pairs at least 3 to 1. Components combine tokens only from that list.
- **Info point (R17.5).** `InfoPoint` is a button with `aria-expanded` and `aria-controls`. It opens on tap or keyboard activation (Enter or Space), not on hover and not merely on focus. It stays open until dismissed by a close button, a tap outside, or Escape, and focus returns to the button. There is no hover-only behavior. Interpretation to confirm with Nishita: "keyboard focus" in R17.5 means keyboard activation.
- **Evidence limit.** Light text on a dark screen in a dark room was the least legible setup in the research (literature review, Q8). The night view is therefore tested with older caregivers before the team calls it accessible (Testing Strategy item 4). "Lavender is calming" is a hypothesis and appears nowhere in the UI or the video.

### Typography and look (decided 2026-11-27)
Yash, Nishita and Suchith chose the look on a call, from four mockups compared at 360 px (Option A layout with the fonts below). Day theme only. If task 6.2 ships the night view, the gradient, shadows and tints need night values.
- **Fonts.** Figtree is the text font on every screen. Fraunces italic (weight 600) is used only for the "Thistled Hearth" wordmark in the header and never for sentences. No third font. Both load through `next/font/google`, so they are self-hosted at build time and the browser makes no request to Google. Both are listed on Google Fonts under the SIL Open Font License. Confirm the license in task 6.3 before the repo goes public.
- **Sizes.** Body text is 16 px or larger. Page titles are 28 px, section headings 24 px and sub-headings 18 px, all bold. Secondary labels are at least 13 px.
- **Background.** A soft lavender gradient from the top of the page into `bg`, built from `primary` with `color-mix`, so no new color is added.
- **Cards and buttons.** `card-surface` (24 px corners, a soft lavender shadow) and `btn-primary` (gradient, 48 px tall, pressed state) are defined once in `src/app/globals.css`. Every screen uses them, so the app looks the same everywhere.
- **Navigation.** Five tabs: Today, Tasks, Schedule, Trends and More (Schedule from task 3.11; Trends from OD-45). The Shift tab was folded into Today on 2026-12-02 to keep five tabs: the shift start section is the top of Today. The current tab shows a lavender pill and bold text. It never relies on color alone (R17.4). The sign-in, sign-up, invite, onboarding and safety screens have no tab bar.
- **Motion.** Only short transitions on press and color change. `prefers-reduced-motion` turns them off (see Motion above).
- **Contrast.** The allowed-pairs test covers `bg` and `surface`. Since 2026-12-02 it also checks `ink`, `muted` and `primary` text (4.5 to 1) and `border` and the focus ring (3 to 1) on each lavender stop of the gradient, read from `globals.css`: the 18% stop `#DFDDEA` and the 8% stop `#F1F0F6`. All pass except `border` on the 18% stop (2.96 to 1). That gap is marked as a known failure in the test until the team picks a fix: `border` `#837A91` (3.04 to 1) or a 16% top stop (3.07 to 1).

### Shared constants (standard texts)
One file (planned path `src/content/standard-texts.ts`) holds the exact approved wording of: guidance disclaimer, escalation notice, demo banner, tags note, trend note, medication-uncertainty message, "General guidance only", "Not enough entries to show a trend", "Not saved yet", enum labels for task status and support level, fixed prompts for judgmental words. Components import these constants and never inline them. A test fails if the disclaimer or escalation text appears as a string literal elsewhere. Nishita approves the file's wording (requirements section 8.1).

### Label components
`<InfoLabel kind="recorded | pattern | suggestion" />` renders the visible word and an icon. Every list item and card in the app that shows data takes a required `kind` prop (TypeScript makes it impossible to omit). `Recorded` items also show the recorder and time. `Suggestion` items also show source and uncertainty. `Pattern noticed` items show the evidence link.

### Component inventory (for Suchith)

| Group | Components |
|---|---|
| Shell | AppShell, BottomNav, GuidanceButton, DemoBanner, PreviewBadge |
| Safety | EscalationNotice, Disclaimer, InfoLabel, SourceCitation, ContextUsedList |
| Tasks | TaskCard, TaskEntrySheet, StatusPicker, SupportLevelPicker (hidden unless completed), MedicationEntryTypePicker, MedicationUncertaintyNotice |
| Log a moment and ABC (OD-44) | LogMomentButton, LogMomentSheet, SafetyNotice (cream and urgent states), DangerQuestion, MomentButtons, TipsPanel, FourChecks, FinishLaterList, GoodMomentsList, AbcDetail, TagPicker, JudgmentalWordPrompt |
| Guidance (inside Log a moment) | GuidanceResponse, OptionCard, SourceCitation, ContextUsedList. ScenarioCardPicker and SituationInput are not used since OD-44 |
| Shifts and handoffs | ShiftStartPanel, HandoffForm (OD-44: ShiftSummary, CarryChoiceList, HandoffNote, InitialsField), CarriedOverList, CarriedOverItem, MarkReadButton, AddToProfileToggle, RecentUpdates, AddendumForm |
| Progress | ProgressTile, EvidenceDrawer, PatternCard, NotEnoughEntries, TrendRow (P1, label Pattern noticed) |
| Owner | MemberList, InviteForm, ConsentForm, AuditTable |
| Resilience | DraftSaveIndicator, ConflictDialog, ErrorState (shows reference ID), AccessDenied |
| Onboarding | OnboardingStepper, ScenarioExample, ReplayOrientationLink |
| Theme and help | ThemeSwitch (Auto, Day, Night), ThemeBootScript (inline, in the page head), InfoPoint |
| Clinician items (R13) | RecommendationForm, RecommendationCard, ConfirmRecommendationSheet, OriginLabel (text label for caregiver, clinician and suggestion origin) |
| Intake (R15) | IntakeSection, IntakeReview, AvailabilityForm |
| Caregiver support (R18) | CaregiverCheckIn, SupportForYouCard |
| Plan suggestions (P1) | PlanSuggestionCard (label Suggestion), PlanApprovalSheet |
| Handoff preparation (P0 since OD-44) | PrepTaskCard, WhoIsNextCard, FriendlyLineEditor, TimeLeftLine |
| Schedule and access (OD-44) | ScheduleDay, ShiftBlock, ShiftEditor (tasks and availability), SuggestChangeSheet, MemberAccessForm (joiner onboarding reuses AvailabilityForm) |

---

## Seed Data and Demo

- **Content files.** `seed/` holds the fictional person, caregivers, routine, history and sample previews as JSON. Kiro drafts a fictional composite person that is not Nishita's family (OD-7). Nishita edits and approves it, and Yash converts it where needed. The structure below is fixed so content can be written now.
- **Persona structure.** One person (placeholder name): profile fields for all four groups, with "what matters to me"; hearing and heat notes; a routine of about 8 tasks across Morning, Afternoon, Evening (one medication-related, using reminder entries only); Caregiver A, Caregiver B, an owner, and a helper; two past shifts with one submitted handoff for J3 with a postponed walk (carried over as a to-do), a declined bath (shown as information), and a note ticked "add to profile"; a few task entries with mixed statuses and support levels (enough to show history and one "Not enough entries" state); a few ABC entries including positive tags; consent already recorded for care coordination and personalized guidance, with the AI opt-in off, plus a second circle where no profile field is marked usable for a "General guidance only" check; the knowledge library; sample forum posts flagged as sample; one confirmed, read-only medication schedule reference in Care instructions, labeled as entered from the care team; a bar chosen at intake with suggestions and reasons; and one live `bar_add` card (for example "Restless") for the demo.
- **Reset (R12.3).** `npm run demo:reset` (built in task 1.10). The script refuses any host not on `DEMO_RESET_ALLOWED_HOSTS` before making a request, creates or updates the demo accounts through the Auth API with passwords from the `DEMO_PASSWORD_*` variables, then calls `reset_demo(seed, user_ids)`, which in one transaction deletes the demo circle (everything in it cascades), creates it again under a new id from `seed/demo-v1.json`, and writes one `demo_seeded` audit marker. It never deletes audit or history entries (OI-9, option B). Only the service role may call `reset_demo()`. Run by Yash only. Running it twice gives the same state. The library is re-imported here once task 4.2 exists.
- **Demo banner (R12.4).** `DemoBanner` is rendered by `AppShell` on every authenticated screen and on sign-in. It shows "Fictional demo data. Not medical advice." (shared constant). The profile screen also shows the "Fictional demo data" banner required by R3.6, using the same component. A test checks that no screen that shows person data renders without it.
- **Judge credentials plan (HC-4).** Seed creates named judge accounts in the demo circle: one for each role needed by J1 (Caregiver A, Caregiver B), plus an owner account for the settings screens. Passwords are generated at seed time from environment variable names listed in section 13, and the values go only into the submission form, never into the repo, README, or video. A short "How to test" text in the submission lists the steps of J1. The URL and accounts are tested from a signed-out browser before submission. The accounts are rotated after judging ends. Seeded judge accounts start with onboarding marked complete (OD-13, proposed; the team confirms) and the menu has a "Replay orientation" link so judges can still see it. A fictional clinician account (P1) starts with its short orientation complete.
- **Data hygiene.** Seed files contain fictional names only. The secret and fictional-data scan (section 11) runs on `seed/` and `content/` as well.

---

## Error Handling

Mapping of E-1 to E-9 to mechanisms. Plain wording is shared constants (E-1).

| ID | Mechanism |
|---|---|
| E-1 | Every error maps to a code, then to a shared message that says what happened and what to do next, with no blame ("We couldn't save this yet. Your note is kept. We'll try again."). Messages come from the constants file and are reviewed with the copy rules. |
| E-2 | Server validation returns field-level errors. Forms re-render with every entered value kept. Drafts persist in IndexedDB. |
| E-3 | RLS gives zero rows for both missing and forbidden records. One response shape for both. DB error text is never returned. Audit records the attempt without revealing the record. |
| E-4 | Local draft, "Not saved yet" indicator, retry with backoff, `client_id` idempotency key with a unique index. Retries never create duplicates. |
| E-5 | `version` column and `expected_version` check in a trigger. Mismatch returns a conflict code with the latest version. The conflict dialog lets the user choose. Old values remain in `record_versions`. |
| E-6 | The guidance adapter catches provider errors, timeouts and validation failures and returns the card response with the "live guidance is unavailable" line (R7.13). Library read failure falls back to a small set of cards embedded in the build. |
| E-7 | `EscalationNotice` and `Disclaimer` are static components with constant text, outside any data fetch. They sit in a layout slot that renders even when child data fails to load. Keyword red-flag rules run in the browser. Rule errors fail closed (show the notice). |
| E-8 | A global error boundary and route error handling generate a reference ID, log only the ID, route name, code and timestamp, and show "Something went wrong. Reference: <id>." No stack trace reaches the browser. |
| E-9 | Middleware refreshes the session. When the session has expired, the client keeps the draft, goes to sign-in with `returnTo`, and restores the draft afterwards. |

**Logging rule (P-4).** A single `safeLog(event, fields)` function accepts only allow-listed field names (ids, route, code, status, latency). The ESLint rule `no-console` and a ban on direct logger imports keep other logging out. Database errors are never logged with `detail` or `message` fields, since those can contain row values. Property L tests the logger with sentinel strings. Netlify and Supabase platform logs are checked once during the test pass for patient-text leaks.

---

## Correctness Properties

Properties are numbered 1 to 27. Other sections refer to them by the short letter names A to Z and then AA (Property 1 is Property A, Property 26 is Z, Property 27 is AA).

Format: "For any ..., the system shall ...". Each property lists requirement IDs and the test layer. **DB** means a database-level test against a local Supabase with RLS (sign in as each persona). **PBT** means a property-based test (fast-check suggested) on pure code. **E2E** means an end-to-end test.

### Property 1: Status and support level are independent

Short name: Property A.

For any task entry and any sequence of edits to `status` and `support_level`, the system shall store them as separate fields, shall change only the field that was edited, shall reject any row where `support_level` is not null and `status` is not `completed` or `needs_follow_up`, shall accept those two statuses with a null support level (not recorded), and shall accept only the five support-level values and six status values.
**Validates: Requirements 4.3, 4.4, 4.5, 4.6, 4.7**

Tests: DB (CHECK, enums), PBT (form model: choosing a non-completed status clears and hides the support level, editing one field leaves the other unchanged).

### Property 2: Outsiders read nothing

Short name: Property B.

For any table that holds circle data, any row, and any user who is not an active member of that row's circle (never a member, or removed), the system shall return zero rows for reads, shall affect zero rows for writes, and shall return a response that is identical for existing and non-existing ids.
**Validates: Requirements 2.2, 2.3, 2.5, E-3**

Tests: DB (iterate every table and the helper views; compare the response for existing and random ids; remove a member and re-query in the same session). PBT drives the choice of table, record and persona.

### Property 3: Helpers stay inside the matrix

Short name: Property C.

For any professional helper, any table or view, and any row in their circle, the system shall expose only the columns and rows allowed by the permission matrix: profile rows only when `helper_visible`, handoffs only through `read_handoff()` and only those relevant to their shift (OI-3), progress only as aggregates, no clinician-instruction writes, no audit rows, no suggestion decisions, and writes to entries only for rows they authored. A helper without `can_verify_medication` cannot insert a verified administration.
**Validates: Requirements 5.12, section 1.6, 4.12**

Tests: DB.

### Property 4: Work carries forward, reading blocks nothing, submitted handoffs are frozen
Short name: Property D.
For any submitted handoff, every item with `carry_choice = 'add'` shall appear exactly once as an open item on the next shift's start screen and in its task list until it is completed or closed with who and when, and no item with `dont_add` shall appear (OD-44). A medication-related item shall never appear as a to-do to do later, and shall show the care-plan message. The "I've read this" tap shall record who and when and shall never block, allow or deny any other action. Closing shall be allowed to any caregiver who completes the item, to the owner with a reason, and to a helper only for items from shifts they were assigned to. For any handoff whose status is not `draft`, the system shall reject any change to its content, items and coverage and shall accept corrections only as addenda with author and time.
**Validates: Requirements 5.8, 5.9, 5.10, 5.11, 5.14, 4.13, S-4**
Tests: DB (submit handoffs with each status mix and check the created items, close items as each persona, try updates and deletes on submitted rows, check that no policy depends on `handoff_reads`), PBT (sequences of actions in a state-machine model of handoffs and carried-over items).

### Property 5: Guidance is grounded

Short name: Property E.

For any situation text and any state of the library, the system shall return either a response in which every option cites an `approved` source, or the `general_safety` response. It shall never read rows whose status is not `approved`, never read `preview_*` or any user-generated table, and shall return the same response for the same normalized text and library version. For any scenario card, the system shall show at most three options.
**Validates: Requirements 7.2, 7.3, 7.4, 7.5**

Tests: PBT (random text, random library with mixed statuses), DB (select policy and retrieval function only see approved rows), static test (guidance module does not import forum code).

### Property 6: Software cannot change instructions or the profile unconfirmed

Short name: Property F.

For any code path in the guidance, suggestion and pattern modules, the system shall not insert into or update `clinician_instructions`, and shall not change `profile_fields` or `task_definitions` unless an owner confirmed it, with `confirmed_by`, `confirmed_at` and an audit entry in the same transaction. For any suggestion, accepting it shall record the proposal id and confirming user, and rejecting or ignoring it shall change nothing.
**Validates: Requirements 3.5, 3.7, 3.8, 13.7, 15.5, 15.6, S-6, S-10**

Tests: DB (write attempts as each role, no direct policy, `decide_suggestion` as non-owner fails, CHECK on suggestion target), unit (restricted data client exposes only allowed operations), lint (import boundary).

### Property 7: Only verified entries count as administered

Short name: Property G.

For any set of medication-related entries, the system shall count a dose as administered only for `administration_verified` entries made by a member allowed to verify. For any `scheduled_reminder` entry, including a dismissed one, and any `willingness_observation`, the administered count shall not change.
**Validates: Requirements 4.12, S-4**

Tests: DB (view `medication_administrations`, insert policy), PBT (random entry mixes, compare view count to model).

### Property 8: Every guidance request leaves provenance

Short name: Property H.

For any guidance request that returns a response (card, AI, fallback or no match), the system shall store exactly one `guidance_requests` row with time, user, question, sources, patient records used, output shown and uncertainty statement, plus one audit entry.
**Validates: Requirements 7.12, NFR-9, 2.8**

Tests: DB, E2E (including provider failure and no match).

### Property 9: The audit log is append-only

Short name: Property I.

For any role, including the table owner outside reset, the system shall reject UPDATE, DELETE and TRUNCATE on `audit_log` and shall reject direct INSERT by app roles. For any audited action in R2.8, the system shall write one entry with actor, action, record and time, and no free-text content.
**Validates: Requirements 2.8, 2.9, NFR-8**

Tests: DB.

### Property 10: The pattern rule fires exactly at its threshold

Short name: Property J.

For any sequence of recorded daily support levels and any window and threshold, the system shall fire the pattern if and only if at least `threshold` of the last `window` recorded days have a level higher than the reference day, shall not fire with fewer than `window + 1` recorded days, and shall show "Not enough entries to show a trend" in that case.
**Validates: Requirements 8.8, 8.9, OD-14**

Tests: PBT (compare to a simple model, boundary at 2, 3, 4 of 5).

### Property 11: Escalation comes first

Short name: Property K.

For any situation text, record state and library, when at least one red-flag rule matches or rule evaluation fails, the system shall place the escalation notice before every suggestion and tip in the rendered response (including Log a moment, where the notice is always present and a yes to "Is anyone in danger?" counts as a match that turns it red) and in the accessibility order, and shall render it even if the library or model call fails.
**Validates: Requirements 7.9, 14.5, 14.6, 14.7, S-3, E-7, 6.10**

Tests: PBT (random texts with and without trigger phrases, response assembly order), E2E (J4, simulated server failure).

### Property 12: No patient identifiers in logs

Short name: Property L.

For any request, error or guidance call carrying patient free text or names, the system shall write no such text to server logs, error reports or response headers.
**Validates: Requirements P-4, E-8**

Tests: PBT or unit with sentinel strings through `safeLog` and the error boundary. Manual check of platform logs.

### Property 13: Removal is immediate and non-destructive

Short name: Property M.

For any member removal, the system shall deny that user's next request to the circle's data and shall keep their earlier entries attributed to them.
**Validates: Requirements 2.5**

Tests: DB.

### Property 14: No judgment or score output

Short name: Property N.

For any task, ABC or progress screen model, the system shall produce no field named or labelled as a risk score, disease stage, independence score or decline ranking, and system-provided labels shall not contain the banned words list.
**Validates: Requirements 3.2, 4.9, 4.10, 8.5, S-2**

Tests: unit (constants and view columns checked against the banned list), PBT (label rendering over all enum values).

### Property 15: Handoff submit rules

Short name: Property O.

For any draft, the system shall reject submit when the initials are empty or any unfinished task has no carry choice, and shall accept it otherwise, with no other confirmation (OD-44).
**Validates: Requirements 5.6, 5.8**

Tests: PBT (random field subsets), DB.

### Property 16: Idempotent saves

Short name: Property P.

For any write with a `client_id`, repeating it any number of times shall leave exactly one row. For any two edits with the same `expected_version`, exactly one shall succeed.
**Validates: Requirements E-4, E-5, NFR-5**

Tests: DB, PBT.

Layer summary: **DB-level required** for A (CHECK), B, C, D (ack and immutability), F, G (view), H, I, M, P. **PBT or unit** for A (form model), D (state model), E, J, K, L, N, O. Several have both.


### Property 17: Only confirmed recommendations reach the plan
Short name: Property Q.
For any clinician recommendation, the system shall show it in the active daily plan or in Care instructions only when its status is `confirmed`. It shall let only the owner confirm a `medication_schedule_reference`, shall create no dose, timing or missed-dose logic from it, and shall accept no write to it from guidance, suggestion or plan-suggestion code. A `proposed` or `declined` item shall never appear in the active plan. Test layer: DB and PBT.
**Validates: Requirements 13.1, 13.3, 13.4, 13.5, 13.7, 13.8, S-4, S-10**

### Property 18: Plan suggestions wait for approval
Short name: Property R.
For any plan suggestion whose status is not `approved`, no `task_definitions` row with `origin = 'plan_suggestion'` shall exist for it. Approval shall be possible only through `approve_plan_suggestion()` by the owner, or by a family caregiver only when the owner is marked away or 24 hours have passed without an owner decision (OD-33), shall write an audit entry, and shall create only dated rows that leave the routine template unchanged. Suggestion content shall contain no medication language and shall target no `is_medication_related` task. Test layer: DB and PBT.
**Validates: Requirements 15.3, 15.4, 15.5, 15.6, S-4, S-6**

### Property 19: Intake output is inactive until confirmed
Short name: Property S.
For any intake submission, every pre-filled profile field shall have `review_status = draft_from_intake` and the pre-filled routine shall have `is_active = false` until the owner confirms. A field in draft shall never appear in the "Context used" list or in any input to guidance. Medication schedule references from the intake shall appear only as `proposed` recommendations. Test layer: DB and PBT.
**Validates: Requirements 15.1, 15.2, 13.3, 13.5, S-6**

### Property 20: A moment-button tap is saved first and never blocks a handoff
Short name: Property T.
For any moment-button tap in Log a moment, the system shall save the observation (with tag, time, caregiver, shift and current task) before Log a moment shows its tips. A `bar` observation may have an empty `behavior`, and a `form` observation shall not. A concern tap shall set `needs_finishing`, a positive tap shall not. For any handoff, observations with `needs_finishing` shall be listed and shall never block submission. Test layer: DB, PBT and E2E.
**Validates: Requirements 14.3, 14.4, 14.10, 14.11, 6.2**

### Property 21: Bar configuration stays inside its limits
Short name: Property U.
For any input to `save_bar_buttons`, the saved set shall hold at most eight buttons and at least three positive ones. Only the owner shall be able to save, every save shall write an audit entry, and a direct write to the table shall be denied. Test layer: DB and PBT.
**Validates: Requirements 14.1, 14.2**

### Property 22: "What got in the way" belongs only to tasks that were not completed
Short name: Property V.
For any task entry, the system shall accept `not_done_choices` only when the status is `declined`, `postponed`, `not_attempted` or `needs_follow_up`, shall accept at most three values from the defined list, and shall never infer a cause from them. Test layer: DB and PBT.
**Validates: Requirements 4.15, 6.7**

### Property 23: Trend labels are descriptive and honest about data
Short name: Property W.
For any two periods of recorded entries, the trend function shall return "Not enough entries" when either period is below the minimum, shall use a rate comparison with the defined `steady` band, shall not read `support_level`, and shall never produce a score, stage or ranking. No progress view shall have a column whose name contains `score`, `stage`, `decline`, `severity_rank` or `risk`. Test layer: PBT and a DB schema test.
**Validates: Requirements 8.5, 8.9, 8.11**

### Property 24: Every allowed color pair meets the contrast minimum
Short name: Property X.
For every allowed token pair in both the day and night themes, the contrast ratio shall be at least 4.5 to 1 for text and at least 3 to 1 for borders, the focus ring and controls. Test layer: unit test over the token file.
**Validates: Requirements 17.2, 17.4, A-3**

### Property 25: Onboarding guards the flow and not the data
Short name: Property Y.
For any signed-in owner, family caregiver or professional helper without all four onboarding parts complete, every route except onboarding, sign-out and the safety information shall redirect to onboarding. Database access shall not depend on onboarding state. Test layer: E2E and unit test.
**Validates: Requirements 1.1, E-7**

### Property 26: The handoff reminder appears only in its window
Short name: Property Z.
For any time `now`, shift end `ends_at`, lead `lead_minutes` and task status, the reminder shall be visible exactly when the status is `pending` and `ends_at - lead_minutes <= now < ends_at`. A `pending` task shall never block handoff submission, and the next-caregiver card shall show no email address. Test layer: PBT.
**Validates: Requirements 16.2, 16.3, 16.4, 16.5**


### Property 27: The buttons shown first change only when the owner says so
Short name: Property AA.
For any bar suggestion, whether it comes from the intake or from live entries, the saved bar shall stay unchanged until the owner confirms, and every confirmation shall write an audit entry. A `bar_add` card shall exist exactly when a tag not on the bar has at least the add threshold of observations in the window, and a `bar_hide` card exactly when a tag on the bar has none in the hide window. Hiding a button shall delete no observation, and the ABC form shall still list every tag. The suggestions shall use only the intake answers and recorded observations, never the profile or condition. Card text shall never state that the person improved. Test layer: DB and PBT.
**Validates: Requirements 14.1, 14.2, 14.14, 14.15, 14.16, S-6**

---


### Property 28: The AI week summary stays grounded
Short name: Property AI-W.
For any facts object and any model output, `validateTrendOutput` shall accept only output whose entry ids all come from the facts, whose `needs_change` items each match a rule-selected item at most once, whose suggestions appear only on items allowed one and cite a supplied card id or `own_pattern`, and whose text passes every pattern list, with at most one number and two task names in a sentence. For any facts and any first and repair outputs, the screen shall show either AI text in all four sections or fixed sentences in all four sections, never a mix, and every rule-selected "What might need a change" item shall appear in the version shown. No more than one repair call shall be made, and its request shall carry no field beyond the original request, the failed parts and their rule codes. A word for the person's state shall be shown only when it, or its entry in the paraphrase list, matches a choice or tag in the cited entries. `buildWeekFacts` shall never include free text, a name or a check-in value, and the request shall never include `recorded_by` or a caregiver role key. For any facts and any model output, an inference shall be shown only if `verifyClaim` accepts its claim against the facts: an inference whose claim does not match its cited entries, cites fewer than 3 matching entries, uses an unknown field or value, or states a count or contrast that differs from the computed one shall never be shown, and nothing shall be shown in its place. An inference shall be shown only in a section where `checkPlacement` accepts its claim, and no section shall ever show more than 2 inferences. Test layer: PBT over generated facts and outputs.
**Validates: Requirements 8.15, 8.16, 8.18, 8.19, 8.20, 8.22, 8.23, 8.24, 8.25, 8.27, 8.28**
## Testing Strategy

No tests are written in this task. This section is the plan for `tasks.md`.

**1. RLS and database tests (local Supabase).** A test harness creates one circle with five personas: owner, family caregiver, professional helper, non-member, removed member. Each test signs in as a persona through the real auth API (so RLS runs with a real JWT) and runs operations against every table and helper view. Includes: matrix cases from section 1.6, E-3 same-response check, removal in mid-session, CHECK and trigger cases (support-level rule, handoff immutability, carry-forward and close permissions, audit append-only, version checks), function permissions, and `service role` absent from app code (grep check). Scripts for the harness use the service role only to prepare data.

**2. Property-based tests.** fast-check on pure code: status and support rules (form model), pattern rule, red-flag evaluator, scenario matcher, response ordering, AI output validator, safe logger, label and banned-word checks, handoff state machine model. Each test names the property letter and requirement IDs in its title for traceability (NFR-12). The properties from the 2026-11-19 usage-log entry are all covered by A, B, D, E and F.

**3. End-to-end tests (Playwright suggested).** Journeys J1, J2 and J7 as scripted flows at a 360 px viewport. They are written as clear step lists so they double as the demo-video script (HC-5): same accounts, same seeded data, same order. Also J3, J4, J5 (access denied and draft survives a network drop) and J6. Tests run against the seeded demo state and call `demo:reset` first.

**4. Accessibility.** axe checks on every P0 screen inside the end-to-end run, at 360 px and at 200% zoom. Automated check that interactive elements are at least 44 by 44 px. Manual keyboard and screen-reader pass on J1 by Suchith. Contrast tokens checked once. Night view: a contrast unit test over the token file (see Theme section), plus a manual legibility check of the night view with older caregivers in a dim room before it is described as accessible. A reduced-motion check.

**5. Content checks.** CI script scans library text, cards, shared constants and seed for banned wording (diagnosis, medication advice, deception, outcome claims, judgmental labels) and for the three required labels. Nishita reviews the corpus of test phrases for the red-flag and AI validator lists.

**6. Secret and fictional-data scan (HC-10, HC-12).** Before each commit (pre-commit hook) and before the repo goes public: secret scanner over the working tree and git history, `.env*` ignore check, check that `.kiro/` is not ignored (`git check-ignore -q --no-index .kiro` exits with 1, HC-3), a list of allowed fictional names, and a search for realistic identifiers (emails outside `example.*`, phone, address, ID patterns). Result recorded in a pre-submission checklist run before Dec 4, 2026 2:00 pm PT.

**7. Non-functional checks.** Mid-range phone profile and 4G throttling on the five main screens (NFR-4), a 360 px layout check (NFR-1), Safari iOS and Chrome Android smoke run (NFR-13).

**8. Mapping.** Every acceptance criterion maps to a test or a scripted manual check (NFR-12). The mapping table is created in `tasks.md`, not here.

---

## Deployment and Operations

### Environments
| Environment | Purpose | Notes |
|---|---|---|
| Local | Development and all RLS tests | Supabase CLI local stack, Next.js dev server. Seed and reset run here first. |
| Hosted demo | The public judged app (HC-4) | One Netlify site (Personal plan) and one Supabase project (Pro plan). Fictional data only. |
| Preview deployments | Optional, per pull request | Must not point at the hosted demo database unless writes are harmless. Use a second Supabase project only if the free plan allows it (to check). Otherwise previews are disabled (OI-10). |

### Environment variable names (names only, no values)
| Name | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Netlify, local | Public. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Netlify, local | Public publishable key. RLS protects data. |
| `SUPABASE_SERVICE_ROLE_KEY` | Local shell and CI secret for seed jobs only | **Never in Netlify site settings, never `NEXT_PUBLIC_`.** |
| `SUPABASE_DB_URL` | Local, CI for migrations | Secret. |
| `DEMO_PASSWORD_OWNER`, `DEMO_PASSWORD_CAREGIVER_A`, `DEMO_PASSWORD_CAREGIVER_B`, `DEMO_PASSWORD_HELPER` | Seed script environment | Secrets. Values go to the submission form only. |
| `DEMO_RESET_ALLOWED_HOSTS` | Seed script | Allow-list guard for `demo:reset`. |
| `HEALTHCHECK_TOKEN` | Netlify, CI | Optional, for the health route. |
| `APP_ENV` | Netlify, local | `local` or `demo`. |
| `AI_GUIDANCE_ENABLED`, `AI_PROVIDER`, `AI_MODEL_ID`, `AI_TIMEOUT_MS` | Netlify | `AI_PROVIDER=openai`, `AI_MODEL_ID=gpt-6-luna` (OD-43). The flag is off unless `true`. |
| `AI_TRENDS_ENABLED` | Netlify | Turns the AI week summary on (OD-46), separately from card matching. Off unless `true`. |
| `OPENAI_API_KEY` | Local `.env.local` and Netlify, server-side only | Secret. Never `NEXT_PUBLIC_`, never in the repo or logs. Read only in `src/server/guidance/`. Use a restricted key with Responses API write only, in its own project with a spend limit. |

A `.env.example` lists the names with empty values. The repo contains no real values (HC-10, steering rule).

### Netlify and Supabase setup (OD-34, decided 2026-11-25)
- **Netlify Personal** ($9 per month, 1,000 credits, credit packs can be bought) on Yash's account as Representative. Netlify deploys Next.js 16 through its OpenNext adapter with no extra configuration (checked 2026-11-25). The site is linked to the GitHub repo and publishes production only from the `release` branch, with deploy previews off (task 0.12; exact setting names to check at setup). A production deploy costs 15 credits.
- **Supabase Pro** ($25 per month), so the project never pauses. Region chosen to match the Netlify functions region (to check at setup).
- Cost: about $34 per month in total, about $11 each, until judging ends on Jan 29, 2027.
- Supabase project with email and password auth, migrations applied from the repo, RLS enabled on every table (a CI check lists tables without RLS and fails if any exist), and the anon key as the only key used by the app.
- Vercel Hobby was not chosen: it is for personal, non-commercial use only and can be disabled at Vercel's discretion (risk R-2). Netlify Free was not chosen: it pauses every site when its 300 credits run out, with no way to buy more on Free.
- Sign-up is invite-only (OD-39): a Before User Created hook, a Postgres function, rejects any sign-up without a valid invite code in its user metadata. Email confirmation is off, so no email is sent. Sign-up rate limits stay at Supabase's defaults.

### Keep-alive and health check until Jan 29, 2027 (HC-4)
- Free Supabase projects pause after about a week of low activity. We use Pro, which does not pause, so the scheduled call below is a health check first and a keep-alive only as a backstop.
- A scheduled job (GitHub Actions cron, so it does not spend Netlify credits) calls `GET /api/health` at least once a day. The route runs one trivial database call as the anon role (a function `health_ping()` that returns a constant) and returns only `ok` or an error code. This counts as database activity.
- A second scheduled check requests the public demo URL and the sign-in page, and fails the workflow on a non-200 response, so the owner gets a failure notice. It runs daily through Jan 29, 2027.
- If the project does pause, the runbook is: open the Supabase dashboard, restore the project, run the health check, and confirm J1 works. Yash owns this. Scheduled workflows in public repos can be disabled after a period without repo activity (to verify), so the runbook includes a check that the schedule is still enabled.
- A dated calendar reminder for Jan 29, 2027 and for Dec 4, 2026 is kept by Yash. The URL must still respond on Jan 29, 2027.

### Making the repo public (HC-2, HC-3, HC-10; OD-18, OD-19)
Checklist, in order. The repo stays private until all are done (steering rule).
1. OD-18: team picks an OSI license (proposed MIT or Apache-2.0) and the public date. Add the license file, check it shows in the repository About section.
2. OD-19 (decided: keep the full case study private and publish a summary without family details). Write the summary. Remove the full document from the public tree. Also check that the spec files and seed do not carry family-specific details from the case study, including the "Stroll & Purpose" example text in requirements, journeys and the usage log.
2a. **Git history (OI-21).** Removing the file does not remove it from history. A public repo exposes every earlier commit, including the full case study and Nishita's family anecdote. Options: (i) publish a new repository from the cleaned tree, which drops history but keeps `.kiro/` and the usage log as the evidence of Kiro use; (ii) rewrite history to delete the case-study path, which keeps commits but force-pushes, so it needs a backup mirror and the whole team's agreement. Do neither without that agreement.
3. Run the secret and fictional-data scan on the working tree and full history. If history contains a secret, rotate it and rewrite history only with the team's agreement.
4. README has run instructions (local setup, seed, reset, tests) and the "Pre-existing work" list (HC-1).
5. `.kiro/` is committed and `git check-ignore -q --no-index .kiro` exits with 1.
6. Open the repo signed out and follow the README.

### Judge access (HC-4)
The submission form has the demo URL, the four demo accounts (values only in the form), and the J1 step list. See the Seed Data and Demo section.

---

## Kiro Usage Plan (HC-7, Technological Implementation criterion)

**Everything in this section is planned, not done.** Status is recorded in `docs/kiro-usage-log.md` as each item is used, including failures and non-use.

| Item | Plan | Notes |
|---|---|---|
| Spec-driven development | Requirements, then this design, then `tasks.md`, then one task at a time. | Already in progress. Record where vibe coding was used instead, and why. |
| Steering files | Update `tech-stack-and-workflow.md` with the stack decision after approval. Add a steering file for the database and RLS conventions and one for content wording checks. | Existing four steering files stay. |
| Agent hooks | (1) Before a git commit, run the secret and fictional-data scan. (2) When files in `.kiro/` are saved, remind to add a usage-log entry. (3) Optional: on save of UI copy or library files, run the banned-wording check. | Hook triggers and exact matchers are to be tested. If a trigger does not exist for "before commit", use a PreToolUse matcher on shell commands, and a plain git pre-commit hook as the base layer. |
| Custom agent: safety reviewer | A custom agent that reads `product-safety.md` and `terminology-and-copy.md`, then reviews UI copy, library entries and guidance text and returns a list of violations with file and line. | Nishita still approves final wording. The agent is a check, not an approver. |
| MCP | A Supabase MCP server pointed at a local or demo project, read-only if possible, to inspect schema and policies while writing RLS. | **Unverified.** Availability, permissions and what it can touch must be tested and logged. It must never be given the service-role key for the hosted project. |
| Property-based tests | Properties A to Z in the Correctness Properties section, using fast-check. Bugs found are logged. | |
| Kiro powers | Evaluate available powers (for example for Supabase or testing) and log whether they helped. | Unverified. Use only if they fit. |
| Kiro CLI, Kiro Web, Kiro Crew | Record use or non-use honestly. No plan to force use. | HC-7 asks for a paragraph per topic. Crew research on 2026-11-20 (usage log): its file-event hooks do not fire, and its docs do not describe pushing to GitHub. |
| Bonus prizes (OD-26) | Planned extras after P0 works: a public blog post that mentions Kiroween 2026, a social post that starts with `#KiroweenHackathon26`, and a strong demo video (Best Demo). | **Best Startup** needs a founder profile and a website. It has no plan yet. Best Kiro Crew App is not pursued. Best Student Project does not apply. Best Ghost of Kiroween Past does not apply, because no teammate registered for Kiroween 2025. Do not commit to these until P0 works (risk R-16). |
| Sub-agents | Context gatherer for RLS review, validation agent after P0 phases. | Log outcomes. |

---

## Risks and Open Items

### Risks

| ID | Risk | Owner | Mitigation |
|---|---|---|---|
| R-1 | Free Supabase project pauses and the demo is down for judges (HC-4) | Yash | Daily keep-alive and health check (section Deployment). Runbook. Consider a paid plan if allowed. Test the restore path once. |
| R-2 | Vercel Hobby terms do not cover this entry | Yash | **Closed 2026-11-25 (OD-34):** we host on Netlify Personal with Supabase Pro instead. Vercel Hobby is for personal or non-commercial use only and may be disabled at Vercel's discretion (Terms of Service, section 4, checked 2026-11-21). Remaining risk: Netlify credits. Personal includes 1,000 per month and packs can be bought, and we deploy production only from `release` (15 credits each). |
| R-3 | RLS bugs leak or block data | Yash | Persona-based DB tests for every table and view. CI check that every table has RLS. Review each policy against matrix 1.6. |
| R-4 | About 13 days remain from Nov 21 to the Dec 4 deadline (2:00 pm PT), and P0 scope grew with R13, R14, R15 and R17 | Team | Phased build order. P1 and P2 only after the J1 end-to-end run passes. The team picks cuts from the scope options in the next section. |
| R-5 | AI provider choice and terms (P1) | Yash | Adapter interface, provider check against HC-9 before use. P1 is skipped if not clear. Cards already cover the demo. |
| R-6 | Library approval and source terms take longer than planned | Nishita | Start with the six candidates that cover OD-2. Store links and paraphrases only. Record a terms check per source. |
| R-7 | Fictional persona content is late (OD-7) | Nishita | Yash seeds a placeholder persona with the fixed structure, replaced when Nishita's content arrives. |
| R-8 | Stage One theme-fit paragraph not written (OD-17) | Nishita with Yash | Draft in the first week, review before submission. |
| R-9 | Demo video quality or length over 3:00 (HC-5) | Suchith | Use the J1 end-to-end script as storyboard. Record at mobile width. Check for third-party logos and music. |
| R-10 | Small-screen accessibility defects | Suchith | axe in the end-to-end suite, size check for tap targets, manual keyboard and screen-reader pass. |
| R-11 | Red-flag and validator word lists miss cases | Nishita, Yash | Documented limit. Fail closed on errors. Nishita reviews a test phrase corpus. Disclaimer on all responses. |
| R-12 | Public sign-up abuse of the demo | Yash | Sign-up needs a valid invite code (OD-39, enforced by the Before User Created hook), so outsiders cannot create accounts. Rate limits, the banner and RLS still apply. Reset available. |
| R-13 | Evidence limits: no study shows that the app, ABC logging, handoff preparation or calming color helps | Nishita, Suchith | Soften claims as in the literature review. Label hypotheses. Library entries are a link plus a paraphrase, approved only by Nishita (OD-9). |
| R-14 | DICE name and materials cannot be reused (its terms bar copying and derivatives), and the four checks must not be called DICE, validated or effective | Nishita | Use "informed by" wording only. No DICE name in the UI, constants or identifiers. Ask the DICE team if the name is wanted. |
| R-15 | The night view is untested with older caregivers, and light text on a dark screen is the least legible setup in the research | Suchith | Contrast unit test, then a manual legibility check with older caregivers in a dim room before the view is called accessible. |
| R-16 | Bonus-prize deliverables (blog post, social post, a separate Crew app repo, a startup profile) compete with P0 build time (OD-26) | Team | Treat them as optional extras scheduled after the J1 end-to-end run passes. The Crew app repo and startup profile need their own plan before anyone commits to them. |
| R-17 | P0 is large for the time left, and one person builds all the screens (OD-35) | Team | Fallback order agreed. Checkpoint on Dec 1. Tokens from day one keep the night view cheap to add or drop. |
| R-18 | OD-44 adds six pieces of P0 work two days before the Dec 1 checkpoint (handoff rework, schedule, time left, joiner availability, access settings, owner setup) | Team | Proposed build order in `docs/decisions/od-44-caregiver-workflow.md`. The demo can start from the seeded owner if owner setup is not ready. |

### Open items (design-level; decisions still needed)

| ID | Item | Owner |
|---|---|---|
| OI-1 | Closed 2026-11-28 (Yash and Nishita, #92, `docs/decisions/oi-1-red-flag-decisions-2026-11-28.md`): the urgent line now names an unsafe exit ("wandering off"). The built-in keyword lists stay broad on purpose and gain the phrases from her list. The record rule counts an observation in the last 24 hours that showed the urgent notice or is tagged "Medication declined". The fallback text is approved. Since OD-44, "showed the urgent notice" means the notice was in its red state. Not blocking: her wider keyword lists (`blockers-answers-2026-11-28.md`) and her record rule on support level are approved or proposed but not built yet. | Closed |
| OI-2 | Define the baseline for "higher support level" in R8.8 (this design proposes the day before the window) | Nishita |
| OI-3 | Closed 2026-11-26 (Nishita): a professional helper sees only handoffs relevant to their own shift (one they wrote, one for the shift right before a shift they are on, or one naming them as next caregiver). They always see coverage, next-shift priorities, the task table and carried-over items. Completed care, exceptions, observation highlights, and incidents and response with its ABC summaries are shown only when the owner shares that section; sharing starts off. Safety exception: an ABC record that showed the urgent safety notice always reaches the next caregiver (time, tags, what happened). Built in 3.7 (`read_handoff()`, `circle_handoff_sharing`). Profile fields follow `helper_visible` (1.6). Updated by OD-44 (R5.12, R20): the next caregiver of any role always gets the note, the tasks added to their shift and the safety exception above; the task summary, good moments and incident details follow that member's `member_handoff_sections`. | Closed |
| OI-4 | Closed 2026-11-21 by OD-27: no one must acknowledge. A light "I've read this" tap by whoever starts the next shift blocks nothing, and carried-over items are closed by any caregiver who completes them | Closed |
| OI-5 | Closed 2026-11-21 by OD-29 (B+): cards use confirmed, guidance-usable fields. AI needs its own opt-in. | Closed |
| OI-6 | Closed 2026-11-29 by OD-43: OpenAI API, `gpt-6-luna`, Yash's own API key. Terms checked in `docs/decisions/ai-provider-and-card-matching.md`. Bedrock is not used. | Closed |
| OI-7 | Closed 2026-11-21 by OD-28: seeded circle, one-time invite link, no email, no open sign-up. | Closed |
| OI-8 | Closed 2026-11-28 (Nishita, #93): 3 entries in each period. Below that the screen says "Not enough entries to show a trend". | Closed |
| OI-9 | ~~Accept that `reset_demo()` is the one allowed delete path for `audit_log`~~ **Closed 2026-11-25 (Yash): option B.** The reset never deletes audit or history entries; it recreates the circle under a new id. | Team |
| OI-10 | Preview deployments and second Supabase project allowed? | Yash |
| OI-11 | ~~Vercel plan decision~~ Closed 2026-11-25: Netlify Personal (OD-34). | Yash |
| OI-12 | ~~Email confirmation and sign-up rate limits for the public demo~~ Closed 2026-11-25 by OD-39: invite-only sign-up, no email confirmation. | Yash |
| OI-13 | Mostly closed 2026-11-28 and 2026-11-29. Approved: the tag names ("Medication declined", "Felt close", "Shared a laugh"), the "What got in the way?" labels (#99) and the wording page (`wording-review-answers-2026-11-29.md`). **Still open:** four draft texts for the tip flow in Log a moment: `tipTriedButton` ("I tried this"), `tipTriedLine` ("You tried:"), `recordWhatHappenedButton` ("Record what happened") and `afterTipPrompt` ("What did you see or hear afterwards?"). Nothing uses them yet. "Record what happened" conflicts with her decision that Log a moment shows no "What happened" wording, and "Did it help?" (R14.17) may make the last one unnecessary. | Nishita |
| OI-14 | Closed 2026-11-25. Nishita removed the "choices offered" tile. How much help each task needed is already recorded as the support level per task (R4.4), and a declined task already records the person's no. | Closed |
| OI-15 | OD-18, OD-19, OD-20 (license, publishing the R&D document, Representative and credits) | Team, Nishita |
| OI-16 | Time zone and shift boundary behavior for people on night shifts crossing midnight | Team |
| OI-17 | Closed 2026-11-21 by OD-30: support level allowed on completed and needs-follow-up. | Closed |
| OI-18 | Closed 2026-11-21 by OD-31: helpers see open follow-ups only, clinician sees only own entries. | Closed |
| OI-19 | Closed 2026-11-21 by OD-32: six areas, neutral labels, 10-point band, P1. | Closed |
| OI-20 | Closed 2026-11-21 by OD-33: owner first, family caregiver after away or 24 hours. | Closed |
| OI-21 | How to handle git history before the repo goes public, given OD-19 (new clean repository, or rewrite history with a backup mirror). Safe default: do nothing until the team agrees; the repo stays private | Team (Yash executes) |

---

## Suggested P0 Build Order

Guidance only. Detailed steps and estimates belong to `tasks.md`, which is not created here. Each phase ends with something that can be shown and tested.

| Phase | Content | Main owner | Support |
|---|---|---|---|
| 0. Foundations | Repo, Netlify and Supabase projects, migrations folder, auth, `.env.example`, shared constants file (with draft wording), theme tokens (R17; the night values, switch and boot script come at the Dec 1 checkpoint), AppShell, DemoBanner, safe logger, CI scans, RLS test harness with five personas | Yash | Suchith (shell, tokens) |
| 1. Access and person | Circles, memberships, invitations, consent, audit triggers, person profile, clinician instructions, version capture, seed v1 and `demo:reset` | Yash | Suchith (profile, members, consent screens), Nishita (persona content) |
| 2. Plan and tasks | Routine template, task definitions (with `origin` and dated rows), task entries with the CHECK and "What got in the way", medication entry types, Today and Tasks screens, required onboarding with the route guard, intake form and review (R15), clinician recommendations (R13) | Yash (data), Suchith (UI) | Nishita (onboarding text, task wording) |
| 3. Observations and shifts | Log a moment (OD-44: owner choice of the buttons shown first, intake suggestions, live add and hide cards, record and tips on one screen, the always-on safety notice) with the four checks, "to finish" list, ABC form and tags, judgmental-word prompt, shifts, shift start, handoff draft, submit with carry-forward, read tap, add to profile, addenda | Yash (functions, triggers), Suchith (forms, flows) | Nishita (prompts, handoff wording) |
| 4. Guidance cards | Library tables and import, scenario cards for OD-2, matcher, red-flag rules, guidance screen, provenance, outcome link to ABC | Yash (module), Suchith (screens) | Nishita (library entries, red-flag approval, source checks) |
| 5. Progress | Views, tiles, evidence drawers, "not enough entries", helper summary view | Yash (views), Suchith (UI) | Nishita (indicator wording) |
| 6. Release readiness | Accessibility pass, J1 to J7 end-to-end tests, demo reset, judge accounts, keep-alive and health jobs, scans, public-repo checklist, demo video, write-ups | Team | Yash (ops), Suchith (video), Nishita (descriptions, theme-fit) |
| After P0 | P1: plan suggestions (R15.3), trend labels (R8.11), live AI guidance, doctor-visit notes. Then the forum preview, built last (OD-11). Wearables are on the roadmap and not built (OD-12). | Team | |

Scope decisions (OD-35, 2026-11-23). The team walked through five cut options. Cuts 3 and 4 await Nishita's review.

| Area | Decision | Status |
|---|---|---|
| Intake (R15) | Full intake in P0, with the bar choice as one step | Nishita confirmed |
| Log a moment (R14; was the behavior bar until OD-44) | Owner picks the buttons shown first. Suggestions from the intake through a lookup table. Live add and hide cards that the owner confirms. | Nishita confirmed |
| Clinician items (R13) | Entry and confirm for four non-medication kinds. Medication reference seeded read-only. Its entry is P1. | Pending Nishita |
| Night view (R17) | Tokens on every screen from day one. Night values, switch and boot script at a Dec 1 checkpoint if stable, otherwise P1. | Pending Nishita |
| Progress (R8) | All four tiles and the polished helper view in P0. The "choices offered" tile was removed by Nishita on 2026-11-25 (OI-14 closed). | Confirmed |

Fallback order if behind at a checkpoint. Cut from the top and stop once back on track: (1) the night view, (2) the live add and hide bar cards, (3) the helper view polish, (4) R13 entry, down to seed only.

Do not cut: RLS tests, the escalation notice, the two OD-2 scenarios, seed and reset, and the scenario-card guidance.

Work split in short:
- **Yash:** schema, RLS, functions, triggers, guidance module, seed and reset, deployment, health jobs, repo and license, HC-2, HC-3, HC-4.
- **Suchith:** screens and components, mobile layout, accessibility, end-to-end flows as video script, demo video (HC-5).
- **Nishita:** persona content, onboarding text, library entries and approvals, red-flag and validator lists, wording of all standard texts, descriptions (HC-6, HC-9), theme-fit paragraph.

---

## Requirement Traceability

| Requirement | Design element |
|---|---|
| R1 Onboarding | `onboarding_progress` table (per user, no skip). `/onboarding/[stage]` (two stages, R1.2), OnboardingStepper. Required-once guard in server middleware, applied by `/api/auth/after-sign-in`. Escalation notice and care contacts reachable throughout. Text in shared constants. Four-checks teaching text and the fixed clinician step in `FourChecks`. |
| R2 Access, consent, audit | Authorization model, `memberships`, `invitations`, `consents`, RLS matrix, `audit_log`, functions list. Owner screens. Properties B, I, M. |
| R3 Profile | `person_profiles`, `profile_fields`, `clinician_instructions`, `record_versions`, `suggestions` (P1), `profile_fields.review_status`. Properties F, N. Fictional banner from DemoBanner. |
| R4 Tasks (incl. R4.15) | `routine_templates`, `task_definitions`, `task_entries` (with `not_done_choices`), `medication_administrations` view, constants for labels. Properties A, G, N. |
| R5 Shifts and handoffs | `shifts`, `shift_assignments`, `handoffs`, `handoff_items`, `handoff_addenda`, `carried_over_items`, `handoff_reads`, `handoff_profile_notes`, helper view. Properties D, O. |
| R6 ABC | `abc_observations`, `behavior_tags`, `abc_observation_tags`, `abc_cause_checks`, judgmental-word prompt, escalation display. |
| R13 Clinician-recommended items | `clinician_recommendations`, `add_clinician_recommendation()`, `decide_clinician_recommendation()`, `origin` on `task_definitions`. Reviewed by Yash 2026-11-21. OD-35: medication entry is P1 behind `allow_medication_entry`, and one reference is seeded. |
| R14 Log a moment (OD-44) | `circle_bar_buttons`, `abc_cause_checks`, `abc_observations.needs_finishing`, `scenario_cards.match_tags`, LogMomentSheet, SafetyNotice, TipsPanel, `quick_log_observation()`, `abc_observations.source`. Reviewed by Yash 2026-11-21. OD-35 adds `bar_tag_hints`, `suggest_bar_tags()`, `evaluate_bar_flags()` and the `bar_add` and `bar_hide` kinds of `review_flags`. |
| R7 Guidance | Guidance Design section, `knowledge_sources`, `scenario_cards`, `scenario_card_options`, `red_flag_rules`, `guidance_requests`. Properties E, H, K. |
| R8 Progress (incl. R8.11) | Progress and Pattern Design, views, `progress_trends_v` (trend labels), `review_flags`, `detectSupportPattern`. Property J. |
| R9 Doctor visits (P1) | `doctor_visits`, `follow_ups`, `care_instruction_followups` view, `/visits`. |
| R10 Forum preview (P2) | `preview_forum_posts`, `/previews/forum`, no write path. |
| R11 Wearables (roadmap) | Not built (OD-12). No table, route or UI. Future wording rule: "observed together", never "caused by". |
| R12 Demo data | Seed Data and Demo section, `demo:reset`, DemoBanner, `care_circles.is_demo`. |
| R15 Intake and suggested routine | `intake_forms`, `caregiver_availability`, `plan_suggestions` (P1), `profile_fields.review_status`, `task_definitions.valid_from/valid_to/origin`, `submit_intake()`, `approve_plan_suggestion()`. The P0 intake form is a candidate to move to P1 if time runs short. |
| R16 Handoff preparation (P0 since OD-44) | `shift_prep_tasks`, `memberships.preferred_name/relationship_to_person/photo_placeholder_key`, `next_caregiver_card()`, WhoIsNextCard (component inventory in the final pass), hypothesis constant. P0 since OD-44, task 3.12. |
| R17 Night view, color, info points | Frontend Design: Theme, night view and info points. Tokens including `border`, `InfoPoint`, three-way theme switch, contrast unit test, older-caregiver legibility check. OD-35: tokens in P0, the night switch conditional at the Dec 1 checkpoint. |
| S-1 Dignity | Preferred name first in profile and guidance, constants wording check, `safety reviewer` agent. |
| S-2 No diagnosis | No score or stage columns, validator patterns, card CI check, Property N. |
| S-3 Escalation | Red-flag rules, `EscalationNotice`, Property K. |
| S-4 Medication | Entry types, view, fixed uncertainty message, Property G. |
| S-5 Fact vs inference | `InfoLabel` required prop. |
| S-6 No silent change | `decide_suggestion`, `save_clinician_instruction`, audit, Property F. |
| S-7 Uncertainty | `uncertainty_statement` NOT NULL on approved cards, validator check. |
| S-8 No deception | Validator patterns, card CI check. |
| S-9 No effectiveness claim | Copy checks, no outcome aggregation by option. |
| S-10 Source ownership | Separate `clinician_instructions` table, Property F. |
| S-11 Cause and effect | Trend note constant (R8.6). "Observed together" wording is reserved for the future wearable work. |
| S-12 Evidence review | Pre-pilot gate, listed in Risks and Open Items context. Not built. |
| S-13 Time left | Steering `product-safety.md` (Never list), the `time-left` rule in the banned-wording scan (`scripts/lib/wording.mjs`), and the safety-reviewer agent's check list. |
| NFR-1, NFR-2 | Frontend Design, mobile and accessibility, size check in tests. |
| NFR-3 | Copy review by Nishita (no tooling). |
| NFR-4 | Index notes, server components, region match, performance check in Testing Strategy. |
| NFR-5 | Drafts, idempotency, Property P. |
| NFR-6, P-2, P-3 | RLS, JWT-only data access, service role limited to scripts. |
| NFR-7, P-1 | Fictional data only, `care_circles.is_demo`, `reset_demo()` replaces the demo circle and its data. |
| NFR-8, NFR-9 | `audit_log`, `guidance_requests`, Properties H and I. |
| NFR-10, A-1 to A-7 | Frontend Design, axe, manual pass. |
| NFR-11 | Steering and spec files in `.kiro/`. |
| NFR-12 | Test naming by property and requirement ID. |
| NFR-13 | Smoke run on Safari iOS and Chrome Android. |
| P-4 | `safeLog`, Property L. |
| P-5 | Forum preview reminder text from constants. |
| P-6 | Future only. Not built. |
| E-1 to E-9 | Error Handling table. |
| HC-1 | "Pre-existing work" in README, first commit date. |
| HC-2, HC-3, HC-10 | Public-repo checklist, scans, `.kiro` check. |
| HC-4 | Health check, keep-alive, judge accounts, URL runbook. |
| HC-5 | J1 end-to-end test as video script, 360 px, no third-party marks. |
| HC-6, HC-8, HC-11 | Nishita's descriptions and theme-fit paragraph, in English. |
| HC-7 | Kiro Usage Plan and `docs/kiro-usage-log.md`. |
| HC-9 | Library stores link and paraphrase, `terms_check_note`, provider check (P1). |
| HC-12 | Pre-submission scan and checklist. |
| J1 to J7 | End-to-end tests (Testing Strategy). J1 and J2 are the video script. J6 is the forum preview only, because wearables are not built. J7 is Log a moment (it was the behavior bar and "right now" path before OD-44). |
| OD-1 to OD-26 | Built into the design as decided: OD-1, 3, 4, 6, 8, 10 to 15, 22 to 25. OD-16 resolved in the Overview. OD-13 (required onboarding) in R1. OD-12 (wearables removed) in the P2 row. OD-18 to OD-21 appear in the public-repo checklist and OI-15, OI-21. OD-26 in the Kiro usage plan and risk R-16. |

---

## Gaps and Conflicts Found in requirements.md

Not fixed here (the brief says not to edit `requirements.md`). Each needs a decision.

| ID | Where | Issue | How this design handled it |
|---|---|---|---|
| G1 | Steering `tech-stack-and-workflow.md`; OD-16 | Steering says the stack is "proposed, not decided" and OD-16 says "evaluate in design". The team decided on 2026-11-19. | Decision recorded in the Overview. Resolved 2026-11-19: steering and OD-16 updated. |
| G2 | Introduction table, section 10 intro, section 11 | Decision counts disagreed. | Resolved 2026-11-19: wording in requirements section 10 and 11 corrected. |
| G3 | R4.6, R4.7 | Support level rules said nothing about `offered` and `needs follow-up`. | Resolved 2026-11-21 by OD-30: allowed on completed and needs follow-up. |
| G4 | R8.8 | "A higher support level on at least 3 of the last 5 recorded days" does not say higher than what. | Proposed reference day (OI-2). |
| G5 | Section 1.6, R5.12 | "Limited fields" (profile, handoff) and "summary only" (progress) are not defined. | Row flag and views, field lists in OI-3. |
| G6 | Section 1.6, R9, OD-10 | Doctor visits and follow-ups are not in the permission matrix. OD-10 says owner or family caregiver confirms. | Proposed row in the RLS table, marked as not in the requirements. |
| G7 | Section 1.6 | "Verify medication administration: C (if granted by owner)" has no grant mechanism. | `memberships.can_verify_medication`. |
| G8 | R5.8, R5.9, matrix | "Next assigned caregiver" acknowledged, yet the matrix let any role acknowledge. | Resolved 2026-11-21 by OD-27: acknowledgment replaced by carry-forward and a non-blocking read tap. |
| G9 | R8.1 | "Count of choices offered" had no field or definition in R4. | Resolved 2026-11-25: the tile and the `choices_offered` field were removed (OI-14). |
| G10 | R6.4, R4.10, terminology steering | R6.4 lists the tag "medication refusal". Steering and R4.10 avoid "refused" as a judgement label. | Tag wording left to Nishita (OI-13). Interim change 2026-11-19: tag renamed "medication declined" in R6.4, pending Nishita's confirmation. |
| G11 | R2.8 | Audit of "sign-in" and "guidance request" cannot come from table triggers alone (auth events, server events). | Server-called SECURITY DEFINER functions with `auth.uid()` as the actor. Not client-supplied rows. |
| G12 | R2.7, R7.8 | Whether cards may use profile fields without consent. | Resolved 2026-11-21 by OD-29: cards use confirmed, guidance-usable fields. Only AI needs its own opt-in. |
| G13 | R2.4, section 1.4 | Who creates a circle and how invites are delivered. | Resolved 2026-11-21 by OD-28: seeded circle, one-time invite link. |
| G14 | R3.5, S-10 | "Prevent any AI or suggestion feature from writing" cannot be enforced as a database rule when both use the user's JWT. | Layered controls and Property F. |
| G15 | R7.12, P-4 | R7.12 logs the question text. P-4 forbids patient free text in logs. | Question text stored in the RLS-protected table only, never in server logs. |
| G16 | R8.9 | "Little data" has no threshold. | OI-8. |
| G17 | R7.9 | Red-flag thresholds are undefined (also listed as a known gap). | Proposed rule list, OI-1. |
| G18 | HC-4, R2.1 | HC-4 says a "signed-out visitor" completes J1, while R2.1 requires sign-in. HC-4 also allows demo credentials in the form. | Credentials in the form (Seed Data and Demo section). |
| G19 | Section "Impact on scope" | "16 days remain" depends on the date it was written (2026-11-18). | Design avoids day counts and gives order only. |
| G20 | R6.2, R14.3 | R6.2 requires "What happened". R14.3 saves an observation from one tap with only a tag. | Design adds `source` (`form` or `bar`). A `bar` row may have an empty `behavior` until a person finishes it. Suggest clarifying R6.2 to apply to the form. |
| G21 | R8.11 | The six areas had no definition, and "steady" had no band. | Resolved 2026-11-21 by OD-32. |
| G22 | R13.4 | The task created from a confirmed recommendation has no schedule. | The person confirming picks time group, due time and optional dates. |
| G23 | R15.2 | Nishita's change list had no draft state for pre-filled profile and routine. | `profile_fields.review_status` and an inactive routine until the owner confirms. |
| G24 | R17.5 | "On tap, keyboard focus or hover" could mean opening on focus. | Read as keyboard activation. Opening on hover or bare focus is not built. R17.5 now says "on tap, or on Enter or Space", as `InfoPoint` does (Yash's proposal on #74; Nishita approves). |
| G25 | OD-19 | Moving the full case study out of the tree does not remove it from git history. | Public-repo checklist step 2a and OI-21. |
| G26 | R16.4 | Photos are mentioned and no storage is defined. | Bundled fictional placeholders only. No upload exists in this build. |
| G27 | R15.4 | "The caregiver" approves a plan, and the role was not defined. | Resolved 2026-11-21 by OD-33. |
| G28 | R7.1, R14 | Two entry points reached guidance: the "What's happening?" button and the "right now" screen. | Resolved by OD-44: Log a moment is the only path. One guidance module and one matcher, so provenance and escalation behave the same. |

## Change history
- 2026-11-18: first draft of this design.
- 2026-11-20: Nishita's decisions (OD-3 to OD-26, requirements R13 to R17) were listed in an appendix at the bottom of this file. The original appendix is in git history at commit `3d22207`.
- 2026-11-21 (later): Nishita answered the open questions with Yash present (OD-27 to OD-33): handoff carry-forward, seeded circle with invite links, consent and guidance (B+), support level on needs-follow-up, doctor-visit visibility and clinician accounts, trend labels, and plan approval. The design sections above were updated to match, and OI-4, OI-5, OI-7 and OI-17 to OI-20 are closed.
- 2026-11-21: Yash folded each appendix item into the sections above, one at a time, and reviewed the R13 and R14 draft tables. The appendix was removed. New questions for Nishita are in "Risks and Open Items" (OI-4, OI-5, OI-7, OI-17 to OI-20) and on GitHub issue 1.
- 2026-11-23: the scope walk-through (OD-35) was applied: full intake and bar customization in P0 with intake suggestions and live add and hide cards, medication entry in P1, night view conditional on a Dec 1 checkpoint, all five progress tiles in P0. The cut-options table was replaced by the decisions table and the agreed fallback order. "Choices offered" was assigned to Nishita (OI-14).
- 2026-11-28 (night): OD-44, Nishita's workflow model: owner-only shifts with `shift_tasks`, the Schedule tab, schedule suggestions, per-member access switches and handoff parts, the handoff as summary plus carry choice, one note and initials, R16 in P0 with time left and who is next, joiner availability, owner setup.
- 2026-11-29: OD-44, second session: Log a moment replaces "What's happening?" and the behavior bar; record and tips on one sheet; the safety notice is always shown, cream by default and urgent red with two slow pulses on a red flag; `scenario_cards.match_tags`.
