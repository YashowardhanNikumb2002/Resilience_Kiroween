# Design Document

Project Resilience, MVP design. Spec: `mvp-requirements`. Requirements source: `requirements.md` in this folder (R1 to R12, NFR-*, S-*, A-*, P-*, E-*, HC-*, J1 to J6, OD-1 to OD-20). Status: DRAFT for team review. No code, schema file or `tasks.md` exists yet. Table and column names below are design names, not final migrations.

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
Decided by the team on 2026-11-19: Next.js (App Router), TypeScript, Tailwind CSS, Supabase (Postgres, Auth, Row Level Security), Vercel. Installable web app through a web manifest. Mobile-first at 360 px.

| Requirement driving the choice | How the stack meets it |
|---|---|
| R2, NFR-6: authorization at the data layer | Postgres Row Level Security (RLS) policies evaluated for the signed-in user's JWT. |
| R2.8, NFR-8: audit not controlled by the client | Database triggers and SECURITY DEFINER functions write `audit_log`. |
| R7, NFR-9: retrieval and provenance | Approved library lives in Postgres next to the data. Guidance runs in server code. |
| NFR-4: 3 s usable, 2 s save | Server components, few queries per screen, Vercel and Supabase in the same region (to verify at setup). |
| NFR-1, NFR-13: mobile web | Tailwind, responsive layout, web manifest. |
| 16-day window | One repo, one language, managed auth and database, no servers to run. |

The steering file `.kiro/steering/tech-stack-and-workflow.md` still says "proposed, not decided". It needs updating once this design is approved (gap G1).

### Scope tiers (RD §15.1, requirements section 6)

| Tier | Design coverage |
|---|---|
| P0 | Auth, care circle, roles, consent, audit (R2). Profile (R3). Onboarding (R1). Tasks (R4). Shifts and handoffs (R5). ABC (R6). Scenario-card guidance with red-flag rules (R7 core). Basic progress (R8 basic). Demo data (R12). |
| P1 (order from requirements) | Live AI guidance over the approved library, then pattern cards (R8.8), profile proposals (R3.7), manual doctor-visit records (R9), caregiver self-report (R8.10). |
| P2 | Read-only forum and wearable previews (R10, R11), seeded and flagged as sample. |

Tables for P1 and P2 are described here so the schema leaves room, but they are built only after P0 works end to end (steering rule).

### Assumptions
- A1. One hosted environment serves the demo. Local development uses the Supabase CLI local stack.
- A2. The demo has one seeded fictional care circle. Circle creation by new users is not in P0 (gap G13).
- A3. Sign-up is email and password. Invitations are a code or link the owner shares by hand, because notifications are out of scope (section 1.4 of requirements).
- A4. Progress, patterns and guidance run as server code on request. There are no background jobs, except the keep-alive and health-check jobs in section 13.
- A5. English only (HC-11). Reading level is checked by review, not by tooling.
- A6. Times are stored in UTC and shown in the circle's time zone (`care_circles.time_zone`).
- A7. The AI model provider is not decided and is P1 only. Nothing in P0 depends on it.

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

  subgraph Vercel["Vercel (Next.js App Router)"]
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
  Scripts -->|"service-role key, never in browser or Vercel runtime"| PG
```

Key rules shown in the diagram:
- Browser and server code talk to Supabase with the **signed-in user's JWT**, so RLS applies to every query. The browser holds only the public (anon/publishable) key.
- The **service-role key is used only by scripts** (seed, reset, library import). It is not set as a Vercel runtime variable and not present in any `NEXT_PUBLIC_*` variable.
- **Audit entries come from triggers and SECURITY DEFINER functions**, never from client-supplied rows. `authenticated` has no INSERT, UPDATE or DELETE right on `audit_log`.
- Guidance runs in a server module. It reads only `approved` library rows (R7.3) and never reads forum tables (R7.5).

### Guidance request flow, including fallback and P1 AI

```mermaid
flowchart TD
  A["Caregiver opens What's happening? (one tap from any screen)"] --> B["Free text or scenario card picked"]
  B --> RF1["Client: keyword red-flag rules from static bundle"]
  RF1 --> N1["Escalation notice shown first if matched (S-3)"]
  B --> S1["POST /api/guidance"]
  S1 --> RF2["Server: keyword rules + record-based rules (fail closed)"]
  RF2 --> C{"Consent: allow_context_in_guidance?"}
  C -- "no" --> M1["Deterministic card match, library text only. Label: General guidance only"]
  C -- "yes" --> M2["Deterministic card match + personalization from profile fields. Show Context used"]
  M1 --> Z{"P1: AI enabled and consent present?"}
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
| Audit store | Relational append-only `audit_log` table | Event log as the source of truth (event sourcing) | The owner needs a readable audit list (R2.9). Event sourcing would force every read model to be rebuilt from events, which is too much for 16 days. Cost: audit and data can in theory diverge. Triggers in the same transaction prevent that. |
| History | Generic `record_versions` table with JSON snapshots | A `_history` table per entity | One trigger function covers all tables. Cost: weaker typing in history, and history rows must carry `circle_id` for RLS. Section 4 gives details. |
| Vector search | Not used in P0. pgvector only if P1 needs it | pgvector from the start | The library is 8 to 15 entries (R7.14). Scenario keys and keyword matching are enough. For P1, all approved entries for the matched scenario can be placed in the prompt. Embeddings add an extension, an embedding provider and a retrieval-quality problem for no P0 benefit. |
| Reads from the browser | Server components read data. Client components call route handlers for writes | Browser calls Supabase directly for everything | Keeps validation, idempotency and error mapping in one place, and keeps logging rules (P-4) easy to apply. RLS still protects every call. Cost: more route handlers. |
| Helper limited access | Row-level flag plus column-limited views | Separate tables for helpers | A `helper_visible` flag on profile fields works with plain RLS. Views with `security_invoker` hide columns. Cost: each view must be tested (property C). |

---

## Components and Interfaces

### Authorization model (R2, section 1.5 and 1.6 of requirements)

**Roles.** `owner`, `family_caregiver`, `professional_helper`, and `clinician` (enum `circle_role`; the `clinician` login is P1, see R13.9). The person receiving care has no login (OD-3).

**Membership table.** `memberships(circle_id, user_id, role, can_verify_medication, status, invited_by, created_at, removed_at, removed_by)`. A member is active when `removed_at is null`. One active membership per user and circle. `can_verify_medication` is the owner's grant for helpers (matrix row "Verify medication administration"; gap G7). It is always true for owner and family caregiver.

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
| Clinician-recommended items (`clinician_recommendations`, R13) | R, C, A | R, C, A (not medication references) | R where `status = confirmed` | Writes only through `add_clinician_recommendation()` and `decide_clinician_recommendation()`. A P1 `clinician` member reads only rows where `clinician_user_id = auth.uid()`. |
| Verify medication administration (`task_entries` with `med_entry_type = administration_verified`) | C | C | C if `can_verify_medication` | Insert policy and trigger check `can_verify_med`. |
| Routine template (`routine_templates`, `task_definitions`) | R, E, A | R, E | R | Explicit save through `save_routine_template()` (R4.14). |
| Task entries (`task_entries`) | R, C, E | R, C, E | R, C, E own | Helper update policy adds `created_by = auth.uid()`. |
| ABC observations (`abc_observations`, `abc_observation_tags`) | R, C, E | R, C, E | R, C, E own | Same pattern as task entries. |
| Shifts (`shifts`, `shift_assignments`) | R, C, E | R, C own | R | Family caregiver insert requires being assigned in the new shift. |
| Handoffs (`handoffs`, `handoff_items`, `handoff_addenda`, `handoff_acknowledgments`) | R, C, acknowledge | R, C, acknowledge | R, C, acknowledge, limited fields | Helper reads through `handoffs_helper_v` (see below). |
| Guidance (`guidance_requests`) | Use | Use | Use | Insert only through `record_guidance_request()`. A user reads their own requests. The owner reads all in the circle. |
| Progress overview (views) | R | R | R summary only | Helper reads `progress_summary_helper_v` (aggregates, no per-entry notes). |
| Accept profile or routine suggestions (`suggestions`) | A | none | none | Through `decide_suggestion()` which requires owner. |
| Audit log (`audit_log`) | R | none | none | Select policy: `has_role(circle_id, owner)`. |
| Doctor visits (`doctor_visits`, `follow_ups`), P1 | R, C, E, A | R, C, E, A | R | Not in the requirements matrix. OD-10 names owner or family caregiver as confirmers (gap G6). |
| Library (`knowledge_sources`, `scenario_cards`) | R approved | R approved | R approved | Global tables. Select policy `status = 'approved'`. No write policy for any app role. |
| Previews (`preview_*`) | R | R | R | Select only. |

**Limited helper visibility (R5.12; gap G5).** RLS filters rows, not columns. Two mechanisms:
1. Row flag. `profile_fields.helper_visible` (default false for sensitive groups such as past distress situations, set by owner). Helper select policy requires `helper_visible`.
2. Column-limited views with `security_invoker = true`, so RLS of the base table still applies. `handoffs_helper_v` lists only the fields approved in OI-3. `progress_summary_helper_v` returns status counts and handoff continuity totals, without notes or author names. Direct SELECT on the base `handoffs` table for helpers is blocked by a policy that excludes the `professional_helper` role, so the view is the only path.

**Clinician instructions are protected (R3.5, S-10, S-6).** They live in their own table `clinician_instructions`, apart from `profile_fields`. They are written only by `save_clinician_instruction()` for owners, which sets `confirmed_by = auth.uid()` and `confirmed_at`. There is no INSERT or UPDATE policy on the table itself. `suggestions` has a CHECK that its target is `profile_fields` or `task_definitions`, never `clinician_instructions`. Limit: under a single user JWT, the database cannot tell "AI code" from "app code". The defence is layered: (1) the guidance module gets a restricted data client that allows only the library read and `record_guidance_request()`; (2) a lint rule forbids importing the general data client in `guidance/`; (3) the database requires a confirming owner on every write; (4) property F tests all three.

### Server components and route handlers (interfaces)

Reads are server components. Writes and guidance are route handlers under `/api`. Every handler: validates input (schema), uses the user-JWT client, applies the idempotency key (section 7), maps errors (section 9), and uses the safe logger.

| Interface | Purpose | Requirements |
|---|---|---|
| `POST /api/tasks/entries` | Create or update a task entry (with `client_id`, `expected_version`) | R4 |
| `POST /api/abc` | Create or update an ABC observation | R6 |
| `POST /api/handoffs` | Save draft (upsert by `client_id`) | R5.4, R5.13 |
| `POST /api/handoffs/:id/submit` | Validate (R5.6) and submit | R5.6 |
| `POST /api/handoffs/:id/pending-viewed` | Record that pending items were viewed (set hash) | R5.9 |
| `POST /api/handoffs/:id/acknowledge` | Call `acknowledge_handoff()` | R5.9 |
| `POST /api/handoffs/:id/addenda` | Add an addendum | R5.11 |
| `POST /api/guidance` | Run guidance (section 6) | R7 |
| `POST /api/guidance/:id/outcome-link` | Start an ABC entry linked to a request and option | R7.11 |
| `POST /api/members/*`, `POST /api/consent` | Invite, remove, role change, consent (call functions) | R2 |
| `POST /api/auth/after-sign-in` | Calls `log_sign_in()` and reads onboarding state | R2.8, R1.1 |
| `GET /api/health` | Keep-alive and health check (section 13) | HC-4 |

Database functions (SECURITY DEFINER, each checks `auth.uid()` and role inside, each writes audit): `log_sign_in`, `invite_member`, `accept_invitation`, `remove_member`, `change_role`, `save_consent`, `save_clinician_instruction`, `save_routine_template`, `acknowledge_handoff`, `record_guidance_request`, `decide_suggestion` (P1), `confirm_doctor_visit` (P1).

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
  HANDOFFS ||--o| HANDOFF_ACKNOWLEDGMENTS : "acknowledged by"
  HANDOFFS ||--o{ HANDOFF_PENDING_VIEWS : "viewed by"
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

**memberships** (P0). As in the authorization model. `role` (circle_role), `can_verify_medication`, `status`, `removed_at`, `removed_by`.
- Unique: one active row per `(circle_id, user_id)`. Index: `(user_id) where removed_at is null`.
- Last-owner rule: a trigger blocks removing or demoting the only active owner.

**invitations** (P0). `id`, `circle_id`, `invited_email`, `role`, `code_hash`, `invited_by`, `created_at`, `expires_at`, `accepted_by`, `accepted_at`.
- Code is random and stored only as a hash. `accept_invitation(code)` checks the signed-in user's email matches, creates the membership, and audits "invite accepted". Records who invited whom and when (R2.4).

**consents** (P0). `id`, `circle_id`, `given_by` (user), `decision_maker_type` (`person`, `legal_decision_maker`), `assent_status` (`given`, `declined`, `not_feasible`, `not_asked`), `consent_date`, `allow_context_in_guidance` (boolean), `revoked_at`, plus provenance.
- Current consent = latest row with `revoked_at is null`. Older rows stay (history). Index: `(circle_id, consent_date desc)`.
- Meets R2.6. Whether the one flag covers both card personalization and AI is OI-5.

**onboarding_progress** (P0). `user_id`, `circle_id`, `part_key` (`understand_change`, `support_a_choice`, `notice_context`, `coordinate_care`), `completed_at`, `skipped_at`.
- Unique `(user_id, circle_id, part_key)`. Meets R1.1, R1.6, R1.8. A user sees only their own rows.

#### Person and instructions

**person_profiles** (P0). `id`, `circle_id` (unique), `preferred_name`, `is_fictional` (CHECK true), plus provenance. No risk score column exists, by design (R3.2).

**profile_fields** (P0). One row per profile field so each change has its own author, time and source (R3.3).
- `person_id`, `circle_id`, `group` (`identity_connection`, `daily_support`, `known_context`, `strengths_goals`), `field_key`, `value_text`, `helper_visible`, `usable_for_guidance` (owner-controlled flag used by the "Context used" list), provenance.
- `what_matters_to_me` (R3.4) is a `field_key` in `identity_connection`.
- Unique `(person_id, field_key)`. History through `record_versions`.
- "Care instructions" is **not** a group here. It is a different table.

**clinician_instructions** (P0). `id`, `circle_id`, `kind` (`medication_schedule_reference`, `appointment`, `dietary`, `care_contact`), `title`, `details`, `source_note` (default "Entered from clinician or care team"), `confirmed_by`, `confirmed_at`, provenance.
- NOT NULL on `confirmed_by` and `confirmed_at`. No direct write policy. Index: `(circle_id, kind)`.
- Stores references and contacts only. It holds no dose logic.

**clinician_recommendations** (P0; DRAFT for Yash's review, added for OD-1). `id`, `circle_id`, `kind` (`activity`, `exercise`, `routine_change`, `respite_session`, `medication_schedule_reference`), `title`, `details`, `clinician_name` (fictional), `clinician_user_id` (null in P0; set in P1 when a `clinician` member authored it), `recommended_on`, `status` (`proposed`, `confirmed`, `declined`), `entered_by`, `decided_by`, `decided_at`, `resulting_task_definition_id`, `resulting_instruction_id`, provenance.
- CHECK: `status in ('confirmed','declined')` requires `decided_by` and `decided_at`. CHECK: a `medication_schedule_reference` can only link to `resulting_instruction_id`, and other kinds only to `resulting_task_definition_id`.
- No direct INSERT or UPDATE policy. `add_clinician_recommendation()` inserts a `proposed` row. `decide_clinician_recommendation()` requires owner for the medication kind and owner or family caregiver for the others. On confirmation it creates the plan task, or for the medication kind calls `save_clinician_instruction()` with `source_note` "Recommended by <clinician>, <date>". Both functions write an audit entry (`clinician_recommendation_added`, `clinician_recommendation_decided`).
- The guidance and suggestion modules get no write access to this table (R13.7), enforced the same way as `clinician_instructions`.
- Proposed new property: for any circle, no `proposed` or `declined` recommendation appears in the active daily plan (R13.3).

#### Plan and tasks

**routine_templates** (P0). `id`, `circle_id`, `name`, `is_active`, provenance. One active template per circle (partial unique index).

**task_definitions** (P0). `id`, `template_id`, `circle_id`, `name`, `time_group` (`morning`, `afternoon`, `evening`, `named_shift`), `shift_label`, `due_time`, `default_assignee`, `is_medication_related`, `sort_order`, `is_active`, provenance.

**task_entries** (P0). What happened on one day for one task.
- Keys: `task_definition_id`, `circle_id`, `entry_date`, `shift_id` (nullable), `client_id`.
- `status` enum `task_status`: `completed`, `offered`, `declined`, `postponed`, `not_attempted`, `needs_follow_up` (exact values from R4.3).
- `support_level` enum `support_level` (nullable): `independent`, `verbal_cue_or_reassurance`, `visual_cue_or_setup`, `partial_physical_assistance`, `full_assistance` (exact values from R4.4).
- **CHECK `support_level is null or status = 'completed'`.** It enforces R4.6. A completed entry with `support_level is null` means "not recorded" (R4.7). The two columns are separate, so changing one never writes the other (R4.5). Whether `offered` and `needs_follow_up` may carry a support level is gap G3. This design takes the stricter brief: only `completed`.
- `med_entry_type` enum `medication_entry_type` (nullable): `scheduled_reminder`, `willingness_observation`, `administration_verified`. CHECK: not null only when the task definition is medication-related (trigger, because it needs a lookup). Only `administration_verified` counts as administered. Verified rows require `can_verify_med` and are audited (R4.12).
- `medication_concern` (boolean). When true the UI shows "Follow your care plan or contact the prescriber or pharmacist." and the care contacts (R4.13). The system stores nothing about what to do.
- Optional: `duration_minutes`, `comfort_or_preference_note`, `non_completion_reason`, `context_note`, `follow_up_flag`, `choices_offered` (integer, gap G9).
- Provenance, `version`. Index: `(circle_id, entry_date)`, `(task_definition_id, entry_date desc)`, `(circle_id, follow_up_flag) where follow_up_flag`.
- Neutral wording: enum labels live in the shared constants file, so no label such as "refused" or "failed" exists (R4.10).
- View `medication_administrations` selects only `administration_verified` rows. Every "administered" display and count reads this view (property G).

#### Shifts and handoffs

**shifts** (P0). `id`, `circle_id`, `shift_date`, `starts_at`, `ends_at`, `label`, provenance. CHECK `ends_at > starts_at`.

**shift_assignments** (P0). `shift_id`, `circle_id`, `user_id`. Unique `(shift_id, user_id)`.

**handoffs** (P0). `id`, `circle_id`, `shift_id`, `author_id`, `status` enum `handoff_status` (`draft`, `submitted`, `acknowledged`), `client_id`.
- Required fields (R5.5): coverage (`coverage_caregiver_id`, `coverage_date`, `coverage_start`, `coverage_end`, `next_caregiver_id` nullable), `completed_care`, `exceptions`, `observation_highlights`, `incidents_response` (text; linked ABC rows come from `abc_observations.handoff_id`), `next_shift_priorities`.
- `confirmed_nothing_in_exceptions`, `confirmed_nothing_in_priorities` (booleans for R5.6), `submitted_at`, `acknowledged_at`, `version`.
- Submit rule (function and CHECK-style trigger): coverage fields required. Empty exceptions or priorities need the matching confirmation flag.
- **Immutability trigger (R5.11).** BEFORE UPDATE: if `OLD.status <> 'draft'`, reject any change to content columns. The only allowed change is `status submitted -> acknowledged` with `acknowledged_at`, set by `acknowledge_handoff()`. DELETE of a non-draft is rejected.
- Index: `(circle_id, status)`, `(shift_id)`.

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> draft: autosave (version check)
  draft --> submitted: submit (R5.6 checks)
  submitted --> submitted: addendum added (separate table)
  submitted --> acknowledged: acknowledge_handoff() after pending items viewed
  acknowledged --> acknowledged: addendum added
```

**handoff_items** (P0). Frozen copy taken at submit so the handoff shows each task's status and support level as handed over (R5.7). `handoff_id`, `task_definition_id`, `task_name`, `status`, `support_level`, `note`, `source_task_entry_id`. No update or delete after the handoff leaves `draft`.

**handoff_addenda** (P0). `id`, `handoff_id`, `circle_id`, `author_id`, `created_at`, `text`. Insert only. Shown with author and time (R5.11).

**handoff_pending_views** (P0). `handoff_id`, `user_id`, `viewed_at`, `pending_set_hash`. Written when the pending items panel is shown (route `pending-viewed`). The hash covers the ids of the unfinished tasks and open follow-ups at that moment.

**handoff_acknowledgments** (P0). `handoff_id` (unique), `acknowledged_by`, `acknowledged_at`, `pending_set_hash`.
- Written only by `acknowledge_handoff(handoff_id)`. It checks: handoff is `submitted`; caller is permitted (OI-4: assigned to a following shift or owner, and not the author); a `handoff_pending_views` row exists for this caller whose hash equals the hash computed now. If the pending set changed since the view, the caller must view again. Meets R5.9.

#### Observations

**abc_observations** (P0). `id`, `circle_id`, `shift_id`, `client_id`, `observed_at`.
- `antecedent` (optional), `behavior` (**required**, NOT NULL and non-blank, R6.2), `consequence` (optional).
- Possible causes checked: stored in `abc_cause_checks` (below), not as a column. This replaces `context_flags`.
- `needs_finishing` (boolean, default false). True for a quick log until the caregiver saves the full record (R14.4, R14.10).
- `outcome` enum (`more_comfortable`, `still_distressed`, `declined_help`, `needs_follow_up`), optional.
- Links (R6.8): `task_entry_id`, `handoff_id`, `guidance_request_id`, `guidance_option_id`. Reverse direction is a query (task and handoff screens list linked observations).
- The four checks (R6.9) are rows in `abc_cause_checks`. The UI always labels them "Possible causes I checked (not a finding)". No column holds a computed "function" or cause (R6.7).
- `escalation_shown` (boolean, true when the S-3 notice was displayed at save).
- Provenance, `version`. Index: `(circle_id, observed_at desc)`, `(task_entry_id)`, `(handoff_id)`.

**behavior_tags** (P0 seed table). `key`, `label`, `polarity` (`concern`, `positive`, `neutral`), `sort_order`. Seeded from R6.4: concern tags (agitation, repeated questions, wandering or exit-seeking, distress during hygiene, sleep or late-day changes, communication frustration, medication-related, changes around meals or preferred activities), plus positive and neutral tags (successful reassurance, enjoyable activity). Read-only to apps. The label for the medication tag is a copy question (gap G10).

**abc_cause_checks** (P0; DRAFT for Yash's review, added for R6.9 and R14). `id`, `observation_id`, `circle_id`, `area` (`body`, `needs`, `surroundings`, `approach`), `item_key` (from a fixed list in shared constants, or `other`), `note` (optional), provenance.
- Unique `(observation_id, area, item_key)`. Same RLS pattern as `abc_observations`. No computed cause or function column exists, by design (R6.7, R14.12).

**circle_bar_buttons** (P0; DRAFT). `circle_id`, `tag_key` (foreign key to `behavior_tags`), `sort_order`. At most eight rows per circle and at least two with positive polarity, enforced in `save_bar_buttons(circle_id, tag_keys[])`. The function requires owner and writes an audit entry (R14.2). A default set is seeded.

**abc_observation_tags** (P0). `abc_id`, `tag_key`. Unique pair. The UI shows "Tags organize notes. They are not diagnoses." (R6.5).

#### Knowledge library and guidance

**knowledge_sources** (P0). Global, not per circle (R7.3 fields).
- `id`, `title`, `publisher`, `url_or_citation`, `published_or_reviewed_on`, `paraphrased_summary` (own words, never copied publisher text, HC-9), `applicability`, `limitations`, `reviewer`, `approved_on`, `version`, `terms_check_note` (HC-9), `status` enum (`draft`, `approved`, `retired`).
- CHECK: when `status = 'approved'`, all of reviewer, approved_on, applicability, limitations, summary and terms note are non-blank.
- Select policy for apps: `status = 'approved'`. Writes: none for app roles. Content comes from `content/library/*.json` via the import script (section 8).

**scenario_cards** (P0). `id`, `scenario_key` (`outing_conflict`, `declined_task`, `general_safety`), `slug`, `title`, `plain_explanation`, `uncertainty_statement`, `seek_help_text`, `match_keywords` (array of keyword groups), `priority`, `status` (same enum), `reviewer`, `approved_on`, `version`.
- `general_safety` is the card shown when nothing matches (R7.4).
- CHECK: approved cards need reviewer, approved_on, uncertainty and seek-help text.

**scenario_card_options** (P0). `card_id`, `position` (1 to 3, CHECK, so at most three options, R7.2), `option_text`, `source_id` (**NOT NULL**, foreign key to `knowledge_sources`), `preference_template` (text with placeholders such as `{preferred_name}`, `{hearing_note}`, used only when consent allows).
- Trigger: a card cannot become `approved` unless every option's source is `approved`. A source cannot move to `retired` while an approved card depends on it, unless the card is also moved off `approved` in the same transaction.
- Option texts must pass the same wording check as the AI validator (property E, and a content check in CI).

**red_flag_rules** (P0). `id`, `category`, `kind` (`keyword`, `record`), `pattern_or_params` (JSON), `status`, `approved_by` (Nishita), `approved_on`. Also exported to the static bundle (keyword rules only) at build time. See section 6.

**guidance_requests** (P0). Provenance row (R7.12). `id`, `circle_id`, `user_id`, `created_at`, `input_mode` (`free_text`, `scenario_card`), `question_text`, `matched_card_id` (nullable), `response_mode` (`card`, `ai`, `fallback_card`, `no_match`), `red_flag_rule_ids` (array), `source_ids` (array), `context_refs` (JSON list of `{table, id, field}`, ids only), `consent_in_effect` (boolean at the time), `output_snapshot` (JSON of what was shown), `uncertainty_statement`, `disclaimer_version`, `ai_model_id` (nullable), `latency_ms`.
- Insert only through `record_guidance_request()`. No update or delete policy. Select: own rows, or all rows in the circle for the owner.
- The `question_text` is patient-related free text, so it lives in the database under RLS and never in server logs (P-4).

**suggestions** (P1). `id`, `circle_id`, `kind` (`profile_note`, `routine_note`), `target_table` (CHECK in `profile_fields`, `task_definitions`), `target_ref`, `proposed_change` (JSON), `evidence` (JSON list of entry references, CHECK non-empty so a proposal always shows its underlying entries), `status` (`pending`, `accepted`, `rejected`), `decided_by`, `decided_at`, provenance (`source_type = 'accepted_proposal'` on the resulting change).
- `decide_suggestion(id, decision)` requires owner. On accept it writes the target change, links the suggestion id and confirming user, and audits both. Nothing else may apply a suggestion (R3.7, S-6).

**review_flags** (P1). Pattern cards from R8.8. `id`, `circle_id`, `task_definition_id`, `window_days`, `threshold`, `evidence` (entry ids), `created_at`, `dismissed_by`, `dismissed_at`. Not a diagnosis, and the card text is fixed.

#### P1 and P2 content

**doctor_visits** (P1). `id`, `circle_id`, `visit_date`, `provider_name` (fictional), `summary_text`, `attachment_ref` (fictional demo file, optional), `status` (`awaiting_confirmation`, `confirmed`), `confirmed_by`, `confirmed_at`, provenance.
**follow_ups** (P1). `id`, `visit_id`, `circle_id`, `text`, `status` (`open`, `closed`), `closed_by`, `closed_at`.
- A view `care_instruction_followups` lists follow-ups of confirmed visits with source text "Visit on <date>" in the Care instructions section (R9.3). It does not write to `clinician_instructions`, and no code parses the summary for medication changes. A medication mention only shows the fixed prompt in R9.4.

**preview_forum_posts** (P2). `id`, `category`, `title`, `body`, `reviewed_by`, `is_sample` (CHECK true). **preview_wearable_samples** (P2). `id`, `series` (sleep, activity), `sample_date`, `value`, `is_sample` (CHECK true). Select only for authenticated users. No insert path exists (R10.3). The `preview_` tables are never referenced by guidance code, views or functions (R7.5, property E).

#### Audit

**audit_log** (P0). `id` (identity, ascending), `circle_id` (nullable for sign-in), `actor_id`, `action`, `record_table`, `record_id`, `occurred_at`, `metadata` (JSON of ids and field names, **no free text**).
- Actions (R2.8): `sign_in`, `member_invited`, `member_removed`, `role_changed`, `consent_changed`, `profile_edited`, `clinician_instruction_edited`, `medication_administration_verified`, `handoff_submitted`, `handoff_acknowledged`, `guidance_requested`, `suggestion_accepted`, `suggestion_rejected`. Also logged: `invite_accepted`, `routine_template_saved` (R4.14), `doctor_visit_confirmed` (P1).
- Writers: row triggers on source tables, and the SECURITY DEFINER functions listed above. `authenticated` has no INSERT, UPDATE, DELETE or TRUNCATE right. A BEFORE UPDATE OR DELETE trigger and a TRUNCATE trigger raise an error for every role. Single exception: `reset_demo()` (section 8) sets a transaction-local setting that the trigger accepts, and only the service role can call it. This is stated openly because it weakens property I for the demo reset only (OI-9).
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

1. The caregiver picks a scenario card (no text matching) or types text.
2. For typed text the module lowercases, strips punctuation, and splits on whitespace. It scores each approved card as the number of its `match_keywords` groups that have at least one hit (a group is a list of synonyms, for example `walk, stroll, outing, bank, go out`).
3. The highest score wins if the score is at least 1. Ties go to the lower `priority` number, then to the lower `slug`. Same text always gives the same card (property E, testable).
4. Score 0, or a failed lookup, returns `general_safety`, with the text "No approved guidance matches this situation" and general safety and escalation information (R7.4).
5. The same input and library version always produce the same response. No randomness, no model call.

### Response structure (R7.2)

| Part | Source | Notes |
|---|---|---|
| Escalation notice | Static constant | Rendered first when any red-flag rule matched (R7.9). |
| Plain-language explanation | `scenario_cards.plain_explanation` | Short, no cause stated (S-2). |
| Up to three options | `scenario_card_options` | Each shows source title, publisher, review date, link. |
| Relation to recorded preferences | `preference_template` filled from profile fields | Only with consent. Otherwise omitted, with the line "General guidance only". |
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

Behavior:
- Keyword rules run in the **browser** (from the static bundle) before the request, and again on the **server**. The notice can appear even if the network call fails (E-7).
- Record rules run on the server only.
- **Fail closed.** If rule evaluation throws, the escalation notice is shown.
- The escalation text is the S-3 sentence from a shared constant. It is a prompt, not an automatic call.
- Property K: whenever any rule matches, the first item in the render list is the escalation notice, above every suggestion.
- Matches are stored in `guidance_requests.red_flag_rule_ids`, and an ABC save that matches also sets `escalation_shown` (R6.10).
- Rules are word-based, so they will miss some phrasing and match some harmless text. That is a known limit. The disclaimer and "when to seek help" text stay on every response.

### Context used and consent (R7.8, R2.6, R2.7)
- The server reads the current consent. Without `allow_context_in_guidance`, it does not read profile fields for guidance, builds no `context_refs`, and the response shows "General guidance only". No AI call is made.
- With consent, only profile fields flagged `usable_for_guidance` (preferred name, communication and sensory needs, enjoyed activities, stated preferences) are read. `context_refs` lists exactly those, and the caregiver can open the list. ABC free text, handoff text and instructions are not used in P0.

### Library content model and approval workflow (R7.14, OD-9, HC-9)
1. Content lives in the repo as `content/library/*.json` (sources, cards, options, red-flag rules). Nishita writes and edits it by pull request. Each source holds a link and a paraphrase.
2. Statuses: `draft` to `approved` to `retired`. A reviewer and date are set only by Nishita's commit (CODEOWNERS style rule in the repo, to be set by Yash).
3. The import script loads the files into Postgres with the service role. It refuses to mark an entry `approved` if required fields are blank (same checks as the database CHECKs).
4. Target library size is 8 to 15 entries, covering both OD-2 scenarios. Candidate sources are in requirements 10.1. None is approved yet.
5. A CI check scans card text for banned patterns (section below) and fails the build on a match.

### P1 AI path (live guidance over the approved library)

Not started until P0 works. Provider is open (OI-6). Amazon Bedrock is a candidate because AWS sponsors the hackathon. Its availability, cost, regional limits and terms are unverified (HC-9), and this design claims nothing about it. The provider sits behind a `GuidanceModel` adapter with one method, so switching providers changes one file.

Steps and controls:
1. **Gate.** Run only if consent allows context (R2.6, R2.7) and the feature flag is on. Otherwise cards only, with no patient data in any AI request. Even the caregiver's typed question is withheld from the model without consent, because it describes the person. This is stricter than R2.7 and is flagged in OI-5.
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
| Handoff continuity | Count of handoffs submitted, acknowledged, and follow-ups closed in the period | Recorded |
| Choices offered | Sum of `choices_offered` plus count of entries with status `offered` (definition open, gap G9) | Recorded |
| Support-level pattern card (P1) | Rule below | Pattern noticed |

- No incident count or checklist completion is the headline (R8.4). The first tile is "Comfort and participation".
- No score, stage or "decline" ranking exists in any view or column (R8.5). A higher support level is shown as plain text with the neutral label.
- The page states "Trends are descriptive and do not show cause and effect." (R8.6, shared constant).
- Helpers read `progress_summary_helper_v`: counts only.
- Each tile has an evidence drawer: the list of entries with recorder name, time and link.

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

---

## Frontend Design

### Route and screen map

| Route (under `/c/[circleId]` unless noted) | Screen | Req |
|---|---|---|
| `/sign-in` (no circle) | Sign in, with demo banner | R2.1 |
| `/onboarding/[part]` | Four-part orientation, skip with confirmation, progress saved | R1 |
| `/today` | Today: plan summary, shift status, awaiting-acknowledgment handoff, open follow-ups | R4.2, R5.2, R5.8 |
| `/profile` | Person profile (preferred name first), "What matters to me", separate "Entered from clinician or care team" section, history view | R3 |
| `/tasks` and `/tasks/[entryId]` | Today's plan grouped Morning, Afternoon, Evening, shift. Entry sheet with status then support level | R4 |
| `/shift` | Shift start screen (latest handoff, changes, unfinished tasks, follow-ups, relevant profile notes) and in-shift actions | R5.1 to R5.3 |
| `/abc/new`, `/abc/[id]` | ABC form and detail with links | R6 |
| `/guidance` | What's happening? (card picker, free text, response, outcome link) | R7 |
| `/handoff/draft`, `/handoff/[id]` | Draft, submit with checks, view, pending items, acknowledge, addendum | R5 |
| `/progress` | Overview with evidence drawers | R8 |
| `/settings/members`, `/settings/consent`, `/settings/audit` | Owner screens | R2 |
| `/previews/forum`, `/previews/wearable` | Labelled read-only previews (P2) | R10, R11 |
| `/visits` | Doctor visit record and confirmation (P1) | R9 |

- Navigation: bottom bar with Today, Tasks, Shift, Progress, More (44 px targets, labels with icons). A persistent "What's happening?" button is visible on every screen, so guidance is one tap away and card selection is the second tap (R7.1).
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
| ABC and behavior bar | BehaviorBar, RightNowSheet, SafetyCheck, JustLogItButton, FourChecks, FinishLaterList, AbcForm, TagPicker, JudgmentalWordPrompt |
| Guidance | ScenarioCardPicker, SituationInput, GuidanceResponse, OptionCard, RecordWhatHappenedButton |
| Shifts and handoffs | ShiftStartPanel, HandoffForm, HandoffSection, PendingItemsPanel, AcknowledgeButton, AddendumForm |
| Progress | ProgressTile, EvidenceDrawer, PatternCard, NotEnoughEntries |
| Owner | MemberList, InviteForm, ConsentForm, AuditTable |
| Resilience | DraftSaveIndicator, ConflictDialog, ErrorState (shows reference ID), AccessDenied |
| Onboarding | OnboardingStepper, ScenarioExample |

---

## Seed Data and Demo

- **Content files.** `seed/` holds the fictional person, caregivers, routine, history and sample previews as JSON. Nishita writes the persona content (OD-7). Yash converts it where needed. The structure below is fixed so content can be written now.
- **Persona structure.** One person (placeholder name): profile fields for all four groups, with "what matters to me"; hearing and heat notes; a routine of about 8 tasks across Morning, Afternoon, Evening (one medication-related, using reminder entries only); Caregiver A, Caregiver B, an owner, and a helper; two past shifts with one submitted, unacknowledged handoff for J3; a few task entries with mixed statuses and support levels (enough to show history and one "Not enough entries" state); a few ABC entries including positive tags; consent already recorded with context use allowed, plus a second circle-less user without consent for a "General guidance only" check; the knowledge library; sample forum posts and wearable series flagged as sample.
- **Reset (R12.3).** Planned command `npm run demo:reset` (name is a design placeholder). It runs the service-role script: call `reset_demo()` (truncates circle data and audit in one transaction with the transaction-local exception), re-import the library, re-seed the persona, re-create demo users, and write a single `seed` audit marker. It refuses to run if the target URL is not on an allow-list of demo project hosts (guards against a wrong target). It is run by Yash only and is idempotent.
- **Demo banner (R12.4).** `DemoBanner` is rendered by `AppShell` on every authenticated screen and on sign-in. It shows "Fictional demo data. Not medical advice." (shared constant). The profile screen also shows the "Fictional demo data" banner required by R3.6, using the same component. A test checks that no screen that shows person data renders without it.
- **Judge credentials plan (HC-4).** Seed creates named judge accounts in the demo circle: one for each role needed by J1 (Caregiver A, Caregiver B), plus an owner account for the settings screens. Passwords are generated at seed time from environment variable names listed in section 13, and the values go only into the submission form, never into the repo, README, or video. A short "How to test" text in the submission lists the steps of J1. The URL and accounts are tested from a signed-out browser before submission. The accounts are rotated after judging ends.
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

**Logging rule (P-4).** A single `safeLog(event, fields)` function accepts only allow-listed field names (ids, route, code, status, latency). The ESLint rule `no-console` and a ban on direct logger imports keep other logging out. Database errors are never logged with `detail` or `message` fields, since those can contain row values. Property L tests the logger with sentinel strings. Vercel and Supabase platform logs are checked once during the test pass for patient-text leaks.

---

## Correctness Properties

Properties are numbered 1 to 16. Other sections refer to them by the short letter names A to P (Property 1 is Property A, and so on).

Format: "For any ..., the system shall ...". Each property lists requirement IDs and the test layer. **DB** means a database-level test against a local Supabase with RLS (sign in as each persona). **PBT** means a property-based test (fast-check suggested) on pure code. **E2E** means an end-to-end test.

### Property 1: Status and support level are independent

Short name: Property A.

For any task entry and any sequence of edits to `status` and `support_level`, the system shall store them as separate fields, shall change only the field that was edited, shall reject any row where `support_level` is not null and `status` is not `completed`, shall accept `completed` with a null support level (not recorded), and shall accept only the five support-level values and six status values.
**Validates: Requirements 4.3, 4.4, 4.5, 4.6, 4.7**

Tests: DB (CHECK, enums), PBT (form model: choosing a non-completed status clears and hides the support level, editing one field leaves the other unchanged).

### Property 2: Outsiders read nothing

Short name: Property B.

For any table that holds circle data, any row, and any user who is not an active member of that row's circle (never a member, or removed), the system shall return zero rows for reads, shall affect zero rows for writes, and shall return a response that is identical for existing and non-existing ids.
**Validates: Requirements 2.2, 2.3, 2.5, E-3**

Tests: DB (iterate every table and the helper views; compare the response for existing and random ids; remove a member and re-query in the same session). PBT drives the choice of table, record and persona.

### Property 3: Helpers stay inside the matrix

Short name: Property C.

For any professional helper, any table or view, and any row in their circle, the system shall expose only the columns and rows allowed by the permission matrix: profile rows only when `helper_visible`, handoffs only through `handoffs_helper_v`, progress only as aggregates, no clinician-instruction writes, no audit rows, no suggestion decisions, and writes to entries only for rows they authored. A helper without `can_verify_medication` cannot insert a verified administration.
**Validates: Requirements 5.12, section 1.6, 4.12**

Tests: DB.

### Property 4: Acknowledgment needs viewing, submitted handoffs are frozen

Short name: Property D.

For any handoff, the system shall reject an acknowledgment unless the caller has a recorded pending-items view whose set hash equals the current pending set, and shall record who and when. For any handoff whose status is not `draft`, the system shall reject any change to its content, items and coverage and shall accept corrections only as addenda with author and time.
**Validates: Requirements 5.9, 5.11, 5.8**

Tests: DB (call `acknowledge_handoff` with and without a view, with a changed pending set; try updates and deletes on submitted rows), PBT (sequences of actions in a state-machine model of handoff states).

### Property 5: Guidance is grounded

Short name: Property E.

For any situation text and any state of the library, the system shall return either a response in which every option cites an `approved` source, or the `general_safety` response. It shall never read rows whose status is not `approved`, never read `preview_*` or any user-generated table, and shall return the same response for the same normalized text and library version. For any scenario card, the system shall show at most three options.
**Validates: Requirements 7.2, 7.3, 7.4, 7.5**

Tests: PBT (random text, random library with mixed statuses), DB (select policy and retrieval function only see approved rows), static test (guidance module does not import forum code).

### Property 6: Software cannot change instructions or the profile unconfirmed

Short name: Property F.

For any code path in the guidance, suggestion and pattern modules, the system shall not insert into or update `clinician_instructions`, and shall not change `profile_fields` or `task_definitions` unless an owner confirmed it, with `confirmed_by`, `confirmed_at` and an audit entry in the same transaction. For any suggestion, accepting it shall record the proposal id and confirming user, and rejecting or ignoring it shall change nothing.
**Validates: Requirements 3.5, 3.7, 3.8, S-6, S-10**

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

For any situation text, record state and library, when at least one red-flag rule matches or rule evaluation fails, the system shall place the escalation notice before every suggestion in the rendered response and in the accessibility order, and shall render it even if the library or model call fails.
**Validates: Requirements 7.9, S-3, E-7, 6.10**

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

For any draft, the system shall reject submit when coverage is empty, and shall require explicit confirmation when exceptions or next-shift priorities are empty.
**Validates: Requirements 5.6**

Tests: PBT (random field subsets), DB.

### Property 16: Idempotent saves

Short name: Property P.

For any write with a `client_id`, repeating it any number of times shall leave exactly one row. For any two edits with the same `expected_version`, exactly one shall succeed.
**Validates: Requirements E-4, E-5, NFR-5**

Tests: DB, PBT.

Layer summary: **DB-level required** for A (CHECK), B, C, D (ack and immutability), F, G (view), H, I, M, P. **PBT or unit** for A (form model), D (state model), E, J, K, L, N, O. Several have both.

---

## Testing Strategy

No tests are written in this task. This section is the plan for `tasks.md`.

**1. RLS and database tests (local Supabase).** A test harness creates one circle with five personas: owner, family caregiver, professional helper, non-member, removed member. Each test signs in as a persona through the real auth API (so RLS runs with a real JWT) and runs operations against every table and helper view. Includes: matrix cases from section 1.6, E-3 same-response check, removal in mid-session, CHECK and trigger cases (support-level rule, handoff immutability, acknowledgment, audit append-only, version checks), function permissions, and `service role` absent from app code (grep check). Scripts for the harness use the service role only to prepare data.

**2. Property-based tests.** fast-check on pure code: status and support rules (form model), pattern rule, red-flag evaluator, scenario matcher, response ordering, AI output validator, safe logger, label and banned-word checks, handoff state machine model. Each test names the property letter and requirement IDs in its title for traceability (NFR-12). The properties from the 2026-11-19 usage-log entry are all covered by A, B, D, E and F.

**3. End-to-end tests (Playwright suggested).** Journeys J1 and J2 as scripted flows at a 360 px viewport. They are written as clear step lists so they double as the demo-video script (HC-5): same accounts, same seeded data, same order. Also J3, J4, J5 (access denied and draft survives a network drop) and J6. Tests run against the seeded demo state and call `demo:reset` first.

**4. Accessibility.** axe checks on every P0 screen inside the end-to-end run, at 360 px and at 200% zoom. Automated check that interactive elements are at least 44 by 44 px. Manual keyboard and screen-reader pass on J1 by Suchith. Contrast tokens checked once.

**5. Content checks.** CI script scans library text, cards, shared constants and seed for banned wording (diagnosis, medication advice, deception, outcome claims, judgmental labels) and for the three required labels. Nishita reviews the corpus of test phrases for the red-flag and AI validator lists.

**6. Secret and fictional-data scan (HC-10, HC-12).** Before each commit (pre-commit hook) and before the repo goes public: secret scanner over the working tree and git history, `.env*` ignore check, check that `.kiro/` is not ignored (`git check-ignore .kiro` returns nothing, HC-3), a list of allowed fictional names, and a search for realistic identifiers (emails outside `example.*`, phone, address, ID patterns). Result recorded in a pre-submission checklist run before Dec 4, 2026 2:00 pm PT.

**7. Non-functional checks.** Mid-range phone profile and 4G throttling on the five main screens (NFR-4), a 360 px layout check (NFR-1), Safari iOS and Chrome Android smoke run (NFR-13).

**8. Mapping.** Every acceptance criterion maps to a test or a scripted manual check (NFR-12). The mapping table is created in `tasks.md`, not here.

---

## Deployment and Operations

### Environments
| Environment | Purpose | Notes |
|---|---|---|
| Local | Development and all RLS tests | Supabase CLI local stack, Next.js dev server. Seed and reset run here first. |
| Hosted demo | The public judged app (HC-4) | One Vercel project and one Supabase project. Fictional data only. |
| Preview deployments | Optional, per pull request | Must not point at the hosted demo database unless writes are harmless. Use a second Supabase project only if the free plan allows it (to check). Otherwise previews are disabled (OI-10). |

### Environment variable names (names only, no values)
| Name | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel, local | Public. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel, local | Public publishable key. RLS protects data. |
| `SUPABASE_SERVICE_ROLE_KEY` | Local shell and CI secret for seed jobs only | **Never in Vercel project settings, never `NEXT_PUBLIC_`.** |
| `SUPABASE_DB_URL` | Local, CI for migrations | Secret. |
| `DEMO_PASSWORD_OWNER`, `DEMO_PASSWORD_CAREGIVER_A`, `DEMO_PASSWORD_CAREGIVER_B`, `DEMO_PASSWORD_HELPER` | Seed script environment | Secrets. Values go to the submission form only. |
| `DEMO_RESET_ALLOWED_HOSTS` | Seed script | Allow-list guard for `demo:reset`. |
| `HEALTHCHECK_TOKEN` | Vercel, CI | Optional, for the health route. |
| `APP_ENV` | Vercel, local | `local` or `demo`. |
| `AI_GUIDANCE_ENABLED`, `AI_PROVIDER`, `AI_MODEL_ID`, `AI_TIMEOUT_MS` | Vercel (P1) | Provider-specific credential names are decided with OI-6. |

A `.env.example` lists the names with empty values. The repo contains no real values (HC-10, steering rule).

### Vercel and Supabase setup
- Vercel project linked to the GitHub repo. Region chosen to match the Supabase region (to check at setup).
- Supabase project with email and password auth, migrations applied from the repo, RLS enabled on every table (a CI check lists tables without RLS and fails if any exist), and the anon key as the only key used by the app.
- **Vercel Hobby plan** is for personal, non-commercial use only. The team must confirm that a hackathon entry fits the current terms, or pick another plan. Owner: Yash (OI-11, risk R-2).
- Supabase email confirmation settings and sign-up rate limits are reviewed so the public URL is not abused (OI-12).

### Keep-alive and health check until Jan 29, 2027 (HC-4)
- Free Supabase projects pause after about a week of low activity. Paid plans do not pause.
- A scheduled job (GitHub Actions cron suggested, a Vercel cron as a second option, to verify plan limits) calls `GET /api/health` at least once a day. The route runs one trivial database call as the anon role (a function `health_ping()` that returns a constant) and returns only `ok` or an error code. This counts as database activity.
- A second scheduled check requests the public demo URL and the sign-in page, and fails the workflow on a non-200 response, so the owner gets a failure notice. It runs daily through Jan 29, 2027.
- If the project does pause, the runbook is: open the Supabase dashboard, restore the project, run the health check, and confirm J1 works. Yash owns this. Scheduled workflows in public repos can be disabled after a period without repo activity (to verify), so the runbook includes a check that the schedule is still enabled.
- A dated calendar reminder for Jan 29, 2027 and for Dec 4, 2026 is kept by Yash. The URL must still respond on Jan 29, 2027.

### Making the repo public (HC-2, HC-3, HC-10; OD-18, OD-19)
Checklist, in order. The repo stays private until all are done (steering rule).
1. OD-18: team picks an OSI license (proposed MIT or Apache-2.0) and the public date. Add the license file, check it shows in the repository About section.
2. OD-19: Nishita decides whether the R&D document is published as is, or an anonymized version replaces it. Until then it is not made public.
3. Run the secret and fictional-data scan on the working tree and full history. If history contains a secret, rotate it and rewrite history only with the team's agreement.
4. README has run instructions (local setup, seed, reset, tests) and the "Pre-existing work" list (HC-1).
5. `.kiro/` is committed and `git check-ignore .kiro` returns nothing.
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
| Property-based tests | Properties A to P in the Correctness Properties section, using fast-check. Bugs found are logged. | |
| Kiro powers | Evaluate available powers (for example for Supabase or testing) and log whether they helped. | Unverified. Use only if they fit. |
| Kiro CLI, Kiro Web, Kiro Crew | Record use or non-use honestly. No plan to force use. | HC-7 asks for a paragraph per topic. |
| Sub-agents | Context gatherer for RLS review, validation agent after P0 phases. | Log outcomes. |

---

## Risks and Open Items

### Risks

| ID | Risk | Owner | Mitigation |
|---|---|---|---|
| R-1 | Free Supabase project pauses and the demo is down for judges (HC-4) | Yash | Daily keep-alive and health check (section Deployment). Runbook. Consider a paid plan if allowed. Test the restore path once. |
| R-2 | Vercel Hobby terms do not cover this entry | Yash | Read current terms before setup. If unclear, use another plan or host. Decide before the public URL is shared. |
| R-3 | RLS bugs leak or block data | Yash | Persona-based DB tests for every table and view. CI check that every table has RLS. Review each policy against matrix 1.6. |
| R-4 | 16-day timeline against P0 scope | Team | Phased build order. P1 and P2 only after the J1 end-to-end run passes. Cut order in the next section. |
| R-5 | AI provider choice and terms (P1) | Yash | Adapter interface, provider check against HC-9 before use. P1 is skipped if not clear. Cards already cover the demo. |
| R-6 | Library approval and source terms take longer than planned | Nishita | Start with the six candidates that cover OD-2. Store links and paraphrases only. Record a terms check per source. |
| R-7 | Fictional persona content is late (OD-7) | Nishita | Yash seeds a placeholder persona with the fixed structure, replaced when Nishita's content arrives. |
| R-8 | Stage One theme-fit paragraph not written (OD-17) | Nishita with Yash | Draft in the first week, review before submission. |
| R-9 | Demo video quality or length over 3:00 (HC-5) | Suchith | Use the J1 end-to-end script as storyboard. Record at mobile width. Check for third-party logos and music. |
| R-10 | Small-screen accessibility defects | Suchith | axe in the end-to-end suite, size check for tap targets, manual keyboard and screen-reader pass. |
| R-11 | Red-flag and validator word lists miss cases | Nishita, Yash | Documented limit. Fail closed on errors. Nishita reviews a test phrase corpus. Disclaimer on all responses. |
| R-12 | Public sign-up abuse of the demo | Yash | Email confirmation, rate limits, banner, and RLS keep outsiders out of the seeded circle. Reset available. |

### Open items (design-level; decisions still needed)

| ID | Item | Owner |
|---|---|---|
| OI-1 | Approve red-flag categories, keywords, record rules and the "N days" value | Nishita |
| OI-2 | Define the baseline for "higher support level" in R8.8 (this design proposes the day before the window) | Nishita |
| OI-3 | Define which handoff fields and profile fields a professional helper sees (R5.12, matrix) | Nishita, Yash |
| OI-4 | Who may acknowledge a handoff when no next caregiver is assigned, and whether the author may not acknowledge their own | Team |
| OI-5 | Does consent cover card personalization as well as AI? Is the caregiver's typed question withheld from the model without consent (this design: yes)? | Nishita, Yash |
| OI-6 | AI provider, model, region, cost and terms (P1). Bedrock is a candidate, unverified | Yash |
| OI-7 | Whether new users can create circles in P0 (this design: seed only) and how invites are delivered without email | Team |
| OI-8 | Minimum entries for "enough to show a trend" (proposed 3) | Nishita |
| OI-9 | Accept that `reset_demo()` is the one allowed delete path for `audit_log` | Team |
| OI-10 | Preview deployments and second Supabase project allowed? | Yash |
| OI-11 | Vercel plan decision | Yash |
| OI-12 | Email confirmation and sign-up rate limits for the public demo | Yash |
| OI-13 | Wording for the medication-related tag and for each enum label | Nishita |
| OI-14 | Definition of "choices offered" for the progress tile (R8.1) | Nishita |
| OI-15 | OD-18, OD-19, OD-20 (license, publishing the R&D document, Representative and credits) | Team, Nishita |
| OI-16 | Time zone and shift boundary behavior for people on night shifts crossing midnight | Team |

---

## Suggested P0 Build Order

Guidance only. Detailed steps and estimates belong to `tasks.md`, which is not created here. Each phase ends with something that can be shown and tested.

| Phase | Content | Main owner | Support |
|---|---|---|---|
| 0. Foundations | Repo, Vercel and Supabase projects, migrations folder, auth, `.env.example`, shared constants file (with draft wording), AppShell, DemoBanner, safe logger, CI scans, RLS test harness with five personas | Yash | Suchith (shell, tokens) |
| 1. Access and person | Circles, memberships, invitations, consent, audit triggers, person profile, clinician instructions, version capture, seed v1 and `demo:reset` | Yash | Suchith (profile, members, consent screens), Nishita (persona content) |
| 2. Plan and tasks | Routine template, task definitions, task entries with the CHECK, medication entry types, Today and Tasks screens, onboarding | Yash (data), Suchith (UI) | Nishita (onboarding text, task wording) |
| 3. Observations and shifts | ABC form and tags, judgmental-word prompt, shifts, shift start, handoff draft, submit, pending views, acknowledgment, addenda | Yash (functions, triggers), Suchith (forms, flows) | Nishita (prompts, handoff wording) |
| 4. Guidance cards | Library tables and import, scenario cards for OD-2, matcher, red-flag rules, guidance screen, provenance, outcome link to ABC | Yash (module), Suchith (screens) | Nishita (library entries, red-flag approval, source checks) |
| 5. Progress | Views, tiles, evidence drawers, "not enough entries", helper summary view | Yash (views), Suchith (UI) | Nishita (indicator wording) |
| 6. Release readiness | Accessibility pass, J1 to J6 end-to-end tests, demo reset, judge accounts, keep-alive and health jobs, scans, public-repo checklist, demo video, write-ups | Team | Yash (ops), Suchith (video), Nishita (descriptions, theme-fit) |
| After P0 | P1 in the order of requirements section 6, then P2 previews | Team | |

If time runs short, cut from the end of P0 in this order: helper summary view polish, onboarding extras, progress tiles beyond status counts and support-level history. Do not cut RLS tests, the escalation notice, or the two OD-2 scenarios.

Work split in short:
- **Yash:** schema, RLS, functions, triggers, guidance module, seed and reset, deployment, health jobs, repo and license, HC-2, HC-3, HC-4.
- **Suchith:** screens and components, mobile layout, accessibility, end-to-end flows as video script, demo video (HC-5).
- **Nishita:** persona content, onboarding text, library entries and approvals, red-flag and validator lists, wording of all standard texts, descriptions (HC-6, HC-9), theme-fit paragraph.

---

## Requirement Traceability

| Requirement | Design element |
|---|---|
| R1 Onboarding | `onboarding_progress` table. `/onboarding/[part]`, OnboardingStepper. Skip with confirmation and reminder at `/api/auth/after-sign-in`. Text in shared constants. Four-checks teaching text in `FourChecks`. |
| R2 Access, consent, audit | Authorization model, `memberships`, `invitations`, `consents`, RLS matrix, `audit_log`, functions list. Owner screens. Properties B, I, M. |
| R3 Profile | `person_profiles`, `profile_fields`, `clinician_instructions`, `record_versions`, `suggestions` (P1). Properties F, N. Fictional banner from DemoBanner. |
| R4 Tasks | `routine_templates`, `task_definitions`, `task_entries`, `medication_administrations` view, constants for labels. Properties A, G, N. |
| R5 Shifts and handoffs | `shifts`, `shift_assignments`, `handoffs`, `handoff_items`, `handoff_addenda`, `handoff_pending_views`, `handoff_acknowledgments`, helper view. Properties D, O. |
| R6 ABC | `abc_observations`, `behavior_tags`, `abc_observation_tags`, `abc_cause_checks`, judgmental-word prompt, escalation display. |
| R13 Clinician-recommended items | `clinician_recommendations`, `add_clinician_recommendation()`, `decide_clinician_recommendation()`. Draft for Yash's review. |
| R14 Behavior bar | `circle_bar_buttons`, `abc_cause_checks`, `abc_observations.needs_finishing`, BehaviorBar, RightNowSheet. Draft for Yash's review. |
| R7 Guidance | Guidance Design section, `knowledge_sources`, `scenario_cards`, `scenario_card_options`, `red_flag_rules`, `guidance_requests`. Properties E, H, K. |
| R8 Progress | Progress and Pattern Design, views, `review_flags`, `detectSupportPattern`. Property J. |
| R9 Doctor visits (P1) | `doctor_visits`, `follow_ups`, `care_instruction_followups` view, `/visits`. |
| R10 Forum preview (P2) | `preview_forum_posts`, `/previews/forum`, no write path. |
| R11 Wearable preview (P2) | `preview_wearable_samples`, `/previews/wearable`, "observed together" copy. |
| R12 Demo data | Seed Data and Demo section, `demo:reset`, DemoBanner, `care_circles.is_demo`. |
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
| S-11 Cause and effect | Trend note constant, "observed together" in previews. |
| S-12 Evidence review | Pre-pilot gate, listed in Risks and Open Items context. Not built. |
| NFR-1, NFR-2 | Frontend Design, mobile and accessibility, size check in tests. |
| NFR-3 | Copy review by Nishita (no tooling). |
| NFR-4 | Index notes, server components, region match, performance check in Testing Strategy. |
| NFR-5 | Drafts, idempotency, Property P. |
| NFR-6, P-2, P-3 | RLS, JWT-only data access, service role limited to scripts. |
| NFR-7, P-1 | Fictional data only, `care_circles.is_demo`, `reset_demo()` deletes demo data. |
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
| J1 to J6 | End-to-end tests (Testing Strategy). J1 and J2 are the video script. |
| OD-1 to OD-20 | OD-1, 3, 4, 6, 8, 10 to 14 are built into the design as decided. OD-16 resolved above. OD-18 to OD-20 appear in the public-repo checklist and OI-15. |

---

## Gaps and Conflicts Found in requirements.md

Not fixed here (the brief says not to edit `requirements.md`). Each needs a decision.

| ID | Where | Issue | How this design handled it |
|---|---|---|---|
| G1 | Steering `tech-stack-and-workflow.md`; OD-16 | Steering says the stack is "proposed, not decided" and OD-16 says "evaluate in design". The team decided on 2026-11-19. | Decision recorded in the Overview. Resolved 2026-11-19: steering and OD-16 updated. |
| G2 | Introduction table, section 10 intro, section 11 | The status line says OD-1 to OD-17 are decided and OD-18 to OD-20 are open. Section 10 says "All 16 decisions" yet lists 20. Section 11 still says "answer OD-1 to OD-16". | Treated OD-1 to OD-17 as decided and OD-18 to OD-20 as open. Resolved 2026-11-19: wording in requirements section 10 and 11 corrected. |
| G3 | R4.6, R4.7 | Support level rules cover completed, declined, not attempted and postponed. They say nothing about `offered` and `needs follow-up`. | Stricter rule from the brief: support level only when `completed`. Confirm. |
| G4 | R8.8 | "A higher support level on at least 3 of the last 5 recorded days" does not say higher than what. | Proposed reference day (OI-2). |
| G5 | Section 1.6, R5.12 | "Limited fields" (profile, handoff) and "summary only" (progress) are not defined. | Row flag and views, field lists in OI-3. |
| G6 | Section 1.6, R9, OD-10 | Doctor visits and follow-ups are not in the permission matrix. OD-10 says owner or family caregiver confirms. | Proposed row in the RLS table, marked as not in the requirements. |
| G7 | Section 1.6 | "Verify medication administration: C (if granted by owner)" has no grant mechanism. | `memberships.can_verify_medication`. |
| G8 | R5.8, R5.9, matrix | "Next assigned caregiver" acknowledges, yet the matrix lets any role acknowledge. Not stated: no next person assigned, or author acknowledging their own handoff. | Proposed rule in OI-4. |
| G9 | R8.1 | "Count of choices offered" has no field or definition in R4. | Optional `choices_offered` field and `offered` status count, OI-14. |
| G10 | R6.4, R4.10, terminology steering | R6.4 lists the tag "medication refusal". Steering and R4.10 avoid "refused" as a judgement label. | Tag wording left to Nishita (OI-13). Interim change 2026-11-19: tag renamed "medication declined" in R6.4, pending Nishita's confirmation. |
| G11 | R2.8 | Audit of "sign-in" and "guidance request" cannot come from table triggers alone (auth events, server events). | Server-called SECURITY DEFINER functions with `auth.uid()` as the actor. Not client-supplied rows. |
| G12 | R2.7, R7.8 | R2.7 mentions AI requests. R7.8 says "General guidance only" without consent. It is unclear whether deterministic cards may use profile fields without consent. | Conservative: no profile fields without consent (OI-5). |
| G13 | R2.4, section 1.4 | No requirement says who creates a circle, how new users sign up, or how invitations are delivered (notifications are out of scope). | Seed-only circles in P0, invitation by shared code (OI-7). |
| G14 | R3.5, S-10 | "Prevent any AI or suggestion feature from writing" cannot be enforced as a database rule when both use the user's JWT. | Layered controls and Property F. |
| G15 | R7.12, P-4 | R7.12 logs the question text. P-4 forbids patient free text in logs. | Question text stored in the RLS-protected table only, never in server logs. |
| G16 | R8.9 | "Little data" has no threshold. | OI-8. |
| G17 | R7.9 | Red-flag thresholds are undefined (also listed as a known gap). | Proposed rule list, OI-1. |
| G18 | HC-4, R2.1 | HC-4 says a "signed-out visitor" completes J1, while R2.1 requires sign-in. HC-4 also allows demo credentials in the form. | Credentials in the form (Seed Data and Demo section). |
| G19 | Section "Impact on scope" | "16 days remain" depends on the date it was written (2026-11-18). | Design avoids day counts and gives order only. |

## Changes from the 2026-11-20 review (draft for Yash)

These changes follow Nishita's decisions (requirements section 10, OD-3 to OD-26 and new requirements R13 to R17). They are listed here as design work to do. The sections above are not yet rewritten to match. Yash reviews and folds each item into the sections above before `tasks.md` is written.

| Requirement | Design change |
|---|---|
| R1.1 Required onboarding (OD-13) | A route guard redirects any `owner`, `family_caregiver` or `professional_helper` without `onboarding_progress.completed_at` to `/onboarding`. Remove the "skip with confirmation and reminder" path. Users can reopen the parts from the menu. A `clinician` sees a short orientation. Seeded judge accounts start completed (R12, HC-4). |
| R4.15 What got in the way | Add `not_done_reason` (enum `tired`, `in_pain`, `not_interested`, `confused_by_steps`, `too_noisy`, `other`) and `not_done_note` to `task_entries`. CHECK: allowed only when `status` is `declined`, `postponed` or `not_attempted`. P1: a repeated reason can create a row in `suggestions` (R3.7). |
| R8.11 Trend wording | A view `progress_trends_v` compares the selected period with the one before and labels each area `better`, `steady` or `harder`. Fewer than a minimum number of entries in either period returns "Not enough entries" (R8.9). The view has no column for cause or disease stage. |
| R11 Wearables (OD-12) | Roadmap. Do not build the wearable sample tables, routes or preview UI. Anything above that mentions them is out of the build plan. |
| R15 Intake and suggested routine | `intake_forms` (circle_id, section, answers, status, provenance) and `caregiver_availability` (member_id, days and hours, limits). The intake pre-fills `person_profiles`, `profile_fields` and a draft `routine_templates` row. P1: `plan_suggestions` (circle_id, period `day` or `week`, content, sources, uncertainty, status `proposed`, `approved`, `declined`, decided_by, decided_at). `approve_plan_suggestion()` writes the plan and an audit entry. CHECK and policy: no path writes `clinician_instructions` (same layers as R3.5). No dose or timing fields exist. |
| R16 Handoff preparation | `shift_prep_tasks` (shift_id, lead_minutes default 10, status `pending`, `done`, `not_needed`). Add `relationship_to_person` and `preferred_name` to `memberships`. A view `next_caregiver_card_v` reads the next `shift_assignments` row for the circle. The reminder is a client-side check of `ends_at - lead_minutes` while the app is open. No push notifications. |
| R17 Night view, color, info points | Theme tokens as CSS variables in the Tailwind config (values below), one set for day and one for night, so the layout is identical. Default from `prefers-color-scheme`. A manual override on the shift screen stored in `localStorage` (and optionally a `user_preferences` row). An automated test checks every text and background token pair for at least 4.5 to 1 (3 to 1 for large text and controls). `InfoPoint` is a button with `aria-expanded` that opens on click, focus and hover, closes with Escape, and is not hover-only. |

New property and test candidates: a `proposed` or `declined` recommendation never appears in the active plan (R13.3); a plan suggestion never enters the active plan before approval (R15.4); `not_done_reason` exists only on non-completed tasks (R4.15); the reminder appears only inside the lead-time window (R16.2); every token pair in both themes meets the contrast minimum (R17.2).

**Color tokens (OD-24, Soft lavender).** Verified contrast for each text and background pair is 4.5 to 1 or higher in both views.

| Token | Day | Night |
|---|---|---|
| `bg` (page) | `#F6F4F9` | `#1D1A23` |
| `surface` (cards) | `#FFFFFF` | `#27232E` |
| `ink` (text) | `#28232F` | `#E8E4EE` |
| `muted` (secondary text) | `#5A5266` | `#B3ABC0` |
| `primary` | `#5B4B8A` | `#BFB1EA` |
| `onprimary` (text on primary) | `#FFFFFF` | `#1E1738` |
| `accent` (warm label text) | `#7A4A1F` | `#E6BE8A` |
| `accentbg` (warm label tint) | `#F7ECDD` | `#3A2F22` |
| `urgent` (urgent text) | `#A3231B` | `#F4ABA4` |
| `urgentbg` (urgent tint) | `#FDECEA` | `#3C2523` |

