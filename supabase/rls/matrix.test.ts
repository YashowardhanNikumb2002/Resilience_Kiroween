/**
 * Task 1.8: phase-1 security-rule tests, the permission matrix in one place (requirements 2.2,
 * 2.3, 2.5, 2.9, E-3, P-3; design "Permission matrix mapped to RLS", properties 2, 3 and 13).
 *
 * Every table and every function signed-in users can call is listed below. The first tests read
 * those lists from the database and fail if something new is missing here, so a later task cannot
 * add a table or function without adding it to this matrix.
 *
 * Detailed behavior lives in access, audit, history, members and profile tests. This file checks,
 * for every table and every person: what they read, that direct writes fail, that a missing and a
 * forbidden record look the same, that write functions refuse the wrong roles and a missing
 * version, and that removal in the middle of a session ends access to every table.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  anonClient,
  createHarness,
  PERSONAS,
  seedCircle,
  type Harness,
  type Persona,
  type SeededCircle,
} from "./harness";
import { signAndSubmit } from "./handoff-helpers";

let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
const ids: Record<string, string> = {};
const MISSING = "00000000-0000-4000-8000-000000000000";

const rpc = (persona: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[persona].client.rpc(fn, args);
async function must(
  persona: Persona,
  fn: string,
  args: Record<string, unknown>,
) {
  const { data, error } = await rpc(persona, fn, args);
  if (error)
    throw new Error(`${fn} as ${persona}: ${error.message} (${error.hint})`);
  return data;
}

// Rows each person reads in the seeded circle. "+" means at least one.
type Count = number | "+";
const READ: Record<string, Record<Persona, Count>> = {
  care_circles: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  memberships: {
    owner: 4,
    familyCaregiver: 4,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  invitations: {
    owner: 1,
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  consents: {
    owner: 1,
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  audit_log: {
    owner: "+",
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  record_versions: {
    owner: "+",
    familyCaregiver: "+",
    professionalHelper: "+",
    nonMember: 0,
    removedMember: 0,
  },
  person_profiles: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  profile_fields: {
    // 3.7 adds one Known context note from a handoff, hidden from helpers.
    owner: 3,
    familyCaregiver: 3,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  clinician_instructions: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  // Task 2.1: every active member reads the plan and the entries.
  routine_templates: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  task_definitions: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  task_entries: {
    owner: 2,
    familyCaregiver: 2,
    professionalHelper: 2,
    nonMember: 0,
    removedMember: 0,
  },
  medication_administrations: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  // Task 3.1: a professional helper reads only their own observations (one of the two).
  abc_observations: {
    owner: 2,
    familyCaregiver: 2,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  abc_observation_tags: {
    owner: 2,
    familyCaregiver: 2,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  abc_cause_checks: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  circle_bar_buttons: {
    owner: 8,
    familyCaregiver: 8,
    professionalHelper: 8,
    nonMember: 0,
    removedMember: 0,
  },
  review_flags: {
    owner: 1,
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  // Task 3.6: every active member reads shifts, assignments and coverage.
  shifts: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  shift_assignments: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  // Task 3.11 (OD-44): the matrix shift belongs to the owner and has one task. Only the owner reads
  // its tasks; supabase/rls/schedule.test.ts shows the assigned caregiver and the switch.
  shift_tasks: {
    owner: 1,
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  // Task 3.12 (R16): the owner's shift has a preparation task. Every member reads it.
  shift_prep_tasks: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  // Task 2.13: a request to add a task from the family caregiver: the owner and the author read
  // it, nobody else does.
  plan_task_requests: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  // A note from the family caregiver: the owner reads it, the author reads it, nobody else does.
  schedule_suggestions: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  upcoming_coverage_v: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  // Task 3.7: helpers read handoffs only through read_handoff(), so the tables give them nothing
  // except carried-over items and the sharing settings.
  handoffs: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  handoff_items: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  handoff_observations: {
    owner: 0,
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  handoff_addenda: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  handoff_reads: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  handoff_profile_notes: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  carried_over_items: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  member_handoff_sections: {
    owner: "+",
    familyCaregiver: "+",
    professionalHelper: 0, // no sections by default; set via set_member_access
    nonMember: 0,
    removedMember: 0,
  },
  // Task 4.1: a person reads their own guidance requests; the owner reads all in the circle.
  guidance_requests: {
    owner: 2,
    familyCaregiver: 0,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  // Task 2.4 and 2.9: only the owner reads the intake (review on #121).
  intake_forms: {
    owner: 1,
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  // Task 2.4: each member reads their own availability; the owner reads everyone's.
  caregiver_availability: {
    owner: 2,
    familyCaregiver: 0,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  // Task 5.1: progress detail views for owners and family caregivers; helpers read counts only.
  // The matrix seed has no completed entry and no positive observation, so two views read 0 here;
  // supabase/rls/progress.test.ts shows owners and family caregivers reading rows that helpers do not.
  progress_task_support_v: {
    owner: 0,
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  progress_status_counts_v: {
    owner: 2,
    familyCaregiver: 2,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  progress_comfort_observations_v: {
    owner: 0,
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  progress_handoff_continuity_v: {
    owner: 2,
    familyCaregiver: 2,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  // Task 2.5: one proposed and one declined item. A helper reads confirmed items only.
  clinician_recommendations: {
    owner: 2,
    familyCaregiver: 2,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  // OD-38: good moments follow the ABC rules. The matrix seed has no positive tag, so 0 here;
  // supabase/rls/good-moments.test.ts covers the helper limit.
  good_moments_v: {
    owner: 0,
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  // Task 5.3: the AI week summary cache. The matrix seed has none; a helper never reads one
  // (supabase/rls/trend-summaries.test.ts).
  trend_summaries: {
    owner: 0,
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
};
// The column that ties each table to the seeded circle (care_circles is the circle itself).
const CIRCLE_COLUMN = (table: string) =>
  table === "care_circles" ? "id" : "circle_id";

// user_profiles is not circle data: members see each other's names, everyone sees their own row.
const TABLES = [
  ...Object.keys(READ),
  "user_profiles",
  "onboarding_progress",
  // Reference lists with no circle data (3.1): every signed-in person reads them.
  "behavior_tags",
  "bar_tag_hints",
  // The library (4.1): global, approved rows only, no writes for app roles.
  "knowledge_sources",
  "scenario_cards",
  "scenario_card_options",
  "red_flag_rules",
].sort();

// Which tables' history each person reads (record_versions.table_name).
const HISTORY: Record<Persona, string[]> = {
  owner: [
    "abc_cause_checks",
    "abc_observations",
    "clinician_instructions",
    "clinician_recommendations",
    "consents",
    "handoffs",
    "person_profiles",
    "profile_fields",
    "routine_templates",
    "shifts",
    "task_definitions",
    "task_entries",
  ],
  familyCaregiver: [
    "abc_cause_checks",
    "abc_observations",
    "clinician_instructions",
    "clinician_recommendations",
    "person_profiles",
    "profile_fields",
    "routine_templates",
    "shifts",
    "task_definitions",
    "task_entries",
  ],
  professionalHelper: [
    "clinician_instructions",
    "person_profiles",
    "routine_templates",
    "shifts",
    "task_definitions",
    "task_entries",
  ],
  nonMember: [],
  removedMember: [],
};

// Who may call each write function in the seeded circle (matrix 1.6).
const WRITERS: Record<
  string,
  { allowed: Persona[]; args: () => Record<string, unknown> }
> = {
  invite_member: {
    allowed: ["owner"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_role: "family_caregiver",
      p_email: "matrix-invitee@example.test",
    }),
  },
  cancel_invitation: {
    allowed: ["owner"],
    args: () => ({ p_invitation_id: ids.openInvitation }),
  },
  remove_member: {
    allowed: ["owner"],
    args: () => ({ p_membership_id: ids.helperMembership }),
  },
  change_role: {
    allowed: ["owner"],
    args: () => ({
      p_membership_id: ids.helperMembership,
      p_role: "professional_helper",
    }),
  },
  save_consent: {
    allowed: ["owner"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_expected_version: 1,
      p_decision_maker_type: "person",
      p_assent_status: "given",
      p_purpose_care_coordination: true,
      p_purpose_personalized_guidance: true,
      p_allow_ai_assistance: false,
      p_allow_deidentified_trends: false,
    }),
  },
  save_person_profile: {
    allowed: ["owner", "familyCaregiver"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_preferred_name: "Hal",
      p_expected_version: 99,
    }),
  },
  save_profile_field: {
    allowed: ["owner", "familyCaregiver"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_group: "identity_connection",
      p_field_key: "what_matters_to_me",
      p_value_text: "changed",
      p_expected_version: 99,
    }),
  },
  set_profile_field_sharing: {
    allowed: ["owner"],
    args: () => ({
      p_field_id: ids.hiddenField,
      p_helper_visible: true,
      p_usable_for_guidance: true,
      p_expected_version: 99,
    }),
  },
  save_clinician_instruction: {
    allowed: ["owner"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_instruction_id: ids.instruction,
      p_kind: "appointment",
      p_title: "changed",
      p_details: "changed",
      p_recommended_by: "Dr. Patel's office (fictional)",
      p_recommended_on: "2026-11-01",
      p_expected_version: 99,
    }),
  },
  // Task 2.2. Every active member records task entries (a helper edits only their own).
  save_task_entry: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_client_id: "11111111-1111-4111-8111-111111111111",
      p_expected_version: 99,
      p_task_definition_id: ids.task,
      p_entry_date: "2026-11-26",
      p_status: "offered",
    }),
  },
  save_routine_template: {
    allowed: ["owner"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_template_id: ids.template,
      p_expected_version: 99,
      p_name: "changed",
      p_is_active: true,
      p_tasks: [],
    }),
  },
};
// Task 3.6: shifts. The owner saves any shift (a family caregiver only a new one they are on,
// tested in shifts.test.ts); starting needs the owner or an assigned caregiver; the panel is
// open to every member and runs as the caller.
Object.assign(WRITERS, {
  save_shift: {
    allowed: ["owner"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_shift_id: ids.shift,
      p_expected_version: 99,
      p_shift_date: "2099-01-01",
      p_starts_at: "2099-01-01T08:00:00Z",
      p_ends_at: "2099-01-01T16:00:00Z",
      p_label: "Morning",
      p_caregiver_ids: [h.people.owner.userId],
    }),
  },
  start_shift: {
    allowed: ["owner"],
    args: () => ({ p_shift_id: ids.shift }),
  },
  // Task 3.11 (OD-44): the owner picks a shift's tasks and reads every note; every member may send a note.
  set_shift_tasks: {
    allowed: ["owner"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_shift_id: ids.shift,
      p_task_ids: [ids.task],
    }),
  },
  suggest_schedule_change: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_shift_id: ids.shift,
      p_task_definition_id: null,
      p_text: "Matrix note",
    }),
  },
  close_schedule_suggestion: {
    allowed: ["owner"],
    args: () => ({ p_circle_id: circle.circleId, p_id: ids.suggestion }),
  },
  // Task 2.13: nobody in the matrix has "Can edit the plan" on, and the owner adds tasks in the
  // routine editor, so every persona is refused. plan-task-requests.test.ts covers the switch.
  request_plan_task: {
    allowed: [],
    args: () => ({
      p_circle_id: circle.circleId,
      p_task: { name: "Matrix tea", time_group: "afternoon" },
    }),
  },
  decide_plan_task_request: {
    allowed: ["owner"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_id: ids.planRequest,
      p_decision: "decline",
      p_task: null,
    }),
  },
  shift_start_panel: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({ p_shift_id: ids.shift }),
  },
});
// Task 3.7: handoffs. The owner wrote the matrix's handoff, so author-only functions allow the
// owner; reading needs a full view (owner, family) because the helper is not on the next shift.
Object.assign(WRITERS, {
  set_member_access: {
    allowed: ["owner"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_user_id: circle.helperUserId,
      p_changes: { handoff_sections: [] },
    }),
  },
  member_access_of: {
    allowed: ["owner"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_user_id: circle.helperUserId,
    }),
  },
  handoff_sections_for: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_user_id: circle.helperUserId,
    }),
  },

  handoff_prefill: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({ p_shift_id: ids.shift }),
  },
  save_handoff_draft: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_client_id: "22222222-2222-4222-8222-222222222222",
      p_expected_version: 99,
      p_shift_id: ids.shift,
    }),
  },
  submit_handoff: {
    allowed: ["owner"],
    args: () => ({
      p_handoff_id: ids.handoff,
      p_expected_version: 99,
      p_initials: "MO",
    }),
  },
  // Task 3.10 (OD-44): the summary and the draft for whoever may write the shift's handoff (the
  // matrix shift is the owner's), and the signature part for everyone who may read the handoff.
  handoff_summary: {
    allowed: ["owner", "familyCaregiver"],
    args: () => ({ p_shift_id: ids.shift }),
  },
  save_handoff_signoff: {
    allowed: ["owner", "familyCaregiver"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_client_id: "44444444-4444-4444-8444-444444444444",
      p_expected_version: 99,
      p_shift_id: ids.shift,
      p_note: null,
      p_carry_choices: {},
    }),
  },
  handoff_signoff: {
    allowed: ["owner", "familyCaregiver"],
    args: () => ({ p_handoff_id: ids.handoff }),
  },
  read_handoff: {
    allowed: ["owner", "familyCaregiver"],
    args: () => ({ p_handoff_id: ids.handoff }),
  },
  mark_handoff_read: {
    allowed: ["owner", "familyCaregiver"],
    args: () => ({ p_handoff_id: ids.handoff }),
  },
  add_handoff_addendum: {
    allowed: ["owner", "familyCaregiver"],
    args: () => ({ p_handoff_id: ids.handoff, p_text: "x" }),
  },
  close_carried_over_item: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({ p_item_id: ids.carried, p_how: "bogus" }),
  },
  add_profile_note_from_handoff: {
    allowed: ["owner"],
    args: () => ({
      p_handoff_id: ids.handoff,
      p_group: "daily_support",
      p_text: "x",
    }),
  },
  decide_profile_note: {
    allowed: ["owner", "familyCaregiver"],
    args: () => ({ p_note_id: ids.note, p_decision: "bogus" }),
  },
});
// Task 3.2: the owner changes the bar and decides its cards; every caregiver role logs.
Object.assign(WRITERS, {
  save_bar_buttons: {
    allowed: ["owner"],
    args: () => ({ p_circle_id: circle.circleId, p_tag_keys: ["agitation"] }),
  },
  suggest_bar_tags: {
    allowed: ["owner"],
    args: () => ({ p_circle_id: circle.circleId, p_situation_keys: [] }),
  },
  evaluate_bar_flags: {
    allowed: ["owner"],
    args: () => ({ p_circle_id: circle.circleId }),
  },
  decide_bar_flag: {
    allowed: ["owner"],
    args: () => ({ p_flag_id: ids.barFlag, p_decision: "bogus" }),
  },
  quick_log_observation: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_client_id: "44444444-4444-4444-8444-444444444444",
      p_tag_key: "not_a_tag",
    }),
  },
  save_abc_observation: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_client_id: "55555555-5555-4555-8555-555555555555",
      p_expected_version: null,
      p_behavior: "",
    }),
  },
});
// Task 4.1: every caregiver role asks for guidance; outsiders are refused.
Object.assign(WRITERS, {
  record_guidance_request: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_input_mode: "free_text",
      p_response_mode: "no_match",
      p_output_snapshot: {},
      p_uncertainty_statement: "x",
      p_disclaimer_version: "2026-11-25",
      p_question_text: "x",
    }),
  },
});
// Task 4.3: every caregiver role reads the consent flags and record signals (true or false only).
Object.assign(WRITERS, {
  guidance_consent: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({ p_circle_id: circle.circleId }),
  },
  guidance_record_signals: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({ p_circle_id: circle.circleId }),
  },
});
// Task 2.4: the intake (owner and family) and each member's own availability.
Object.assign(WRITERS, {
  save_intake_section: {
    allowed: ["owner"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_section: "strengths_goals",
      p_answers: {},
      p_expected_version: 99,
    }),
  },
  submit_intake: {
    allowed: ["owner"],
    args: () => ({ p_circle_id: "00000000-0000-4000-8000-000000000000" }),
  },
  confirm_intake_fields: {
    allowed: ["owner"],
    args: () => ({ p_circle_id: circle.circleId, p_field_ids: [] }),
  },
  intake_essentials_done: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({ p_circle_id: circle.circleId }),
  },
  save_my_availability: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_days_and_hours: [],
      p_limits: null,
      p_expected_version: 99,
    }),
  },
});
// Task 5.1: every member reads the counts-only progress summary; outsiders are refused.
Object.assign(WRITERS, {
  progress_summary_counts: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_from: "2099-01-01",
      p_to: "2099-01-07",
    }),
  },
});
// Task 5.3: the owner and family caregivers with "Can see trends" store an AI week summary.
// (The matrix seed has the AI opt-in off, so the allowed people are refused too, with the hint
// ai_not_allowed; this list checks only who is refused for their role.)
Object.assign(WRITERS, {
  save_trend_summary: {
    allowed: ["owner", "familyCaregiver"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_period_start: "2099-01-01",
      p_period_end: "2099-01-07",
      p_facts_hash: "a".repeat(64),
      p_output: {},
      p_ai_model_id: "gpt-6-luna",
    }),
  },
});
// Task 4.5: whoever may edit the observation links a tip to it; a helper only their own.
Object.assign(WRITERS, {
  link_guidance_tip: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({
      p_observation_id: ids.helperObs,
      p_expected_version: 99,
      p_guidance_request_id: null,
    }),
  },
});
// Task 2.5: owners and family caregivers add clinician-recommended items (R13.1). Only the owner
// decides them (2026-11-29, migration 20261201073000).
Object.assign(WRITERS, {
  add_clinician_recommendation: {
    allowed: ["owner", "familyCaregiver"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_client_id: "00000000-0000-4000-8000-00000000c0de",
      p_kind: "activity",
      p_title: "x",
      p_details: null,
      p_clinician_name: "Dr. Rivera (fictional)",
      p_recommended_on: "2099-01-01",
    }),
  },
  decide_clinician_recommendation: {
    allowed: ["owner"],
    args: () => ({
      p_recommendation_id: ids.recommendation,
      p_decision: "decline",
      p_expected_version: 99,
    }),
  },
});
// Task 1.13 (R15.8): only the owner reads and finishes the first-time setup.
Object.assign(WRITERS, {
  owner_setup_progress: {
    allowed: ["owner"],
    args: () => ({ p_circle_id: circle.circleId }),
  },
  finish_owner_setup: {
    allowed: ["owner"],
    args: () => ({ p_circle_id: circle.circleId }),
  },
});
// Task 3.12 (R16): the owner adds the preparation task; the owner or a caregiver on the shift
// updates it (the matrix shift is the owner's, so only the owner). Every member saves their own
// card and reads who is next.
Object.assign(WRITERS, {
  set_shift_prep: {
    allowed: ["owner"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_shift_id: ids.shift,
      p_enabled: true,
      p_lead_minutes: 10,
    }),
  },
  update_shift_prep: {
    allowed: ["owner"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_shift_id: ids.shift,
      p_expected_version: 99,
      p_status: "done",
      p_friendly_line: null,
      p_lead_minutes: 10,
    }),
  },
  save_my_member_card: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({
      p_circle_id: circle.circleId,
      p_preferred_name: "Matrix",
      p_relationship_to_person: null,
      p_photo_placeholder_key: null,
    }),
  },
  next_caregiver_card: {
    allowed: ["owner", "familyCaregiver", "professionalHelper"],
    args: () => ({ p_circle_id: circle.circleId, p_shift_id: ids.shift }),
  },
});
// accept_invitation is open to every signed-in person by design: the code is the permission.
const OPEN_FUNCTIONS = [
  "accept_invitation",
  // 3.2: the bar's fixed numbers (8 buttons, 3 positive, 4 in 7 days, 30 days). No circle data.
  "bar_rules",
  "complete_onboarding_part",
  "create_circle",
  "feature_settings",
  "my_onboarding_complete",
];
const OPEN_ARGS: Record<string, Record<string, unknown>> = {
  accept_invitation: { p_code: "x" },
  complete_onboarding_part: { p_part: "understand_change" },
  create_circle: { p_name: "x", p_time_zone: "UTC" },
  feature_settings: {},
  my_onboarding_complete: {},
  bar_rules: {},
};
// invite_is_open is callable by signed-out visitors too: it returns only true or false for a
// code, which is how the invite page decides to show "Page not found" (task 1.5).
const PUBLIC_FUNCTIONS = ["invite_is_open"];
const HELPER_FUNCTIONS = [
  "can_read_handoff",
  "can_read_history",
  "can_read_shift_tasks",
  "can_read_trend_summaries",
  "has_access",
  "has_role",
  "is_member",
  "reads_whole_handoffs",
  "shared_circle_ever",
  "shares_circle_with",
  "submitted_handoff_of_shift",
];

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  const c = circle.circleId;
  await must("owner", "save_person_profile", {
    p_circle_id: c,
    p_preferred_name: "Hal",
    p_expected_version: null,
  });
  ids.visibleField = await must("owner", "save_profile_field", {
    p_circle_id: c,
    p_group: "identity_connection",
    p_field_key: "what_matters_to_me",
    p_value_text: "Likes to be called Hal.",
    p_expected_version: null,
  });
  ids.hiddenField = await must("owner", "save_profile_field", {
    p_circle_id: c,
    p_group: "known_context",
    p_field_key: "past_distress",
    p_value_text: "Loud rooms.",
    p_expected_version: null,
  });
  ids.instruction = await must("owner", "save_clinician_instruction", {
    p_circle_id: c,
    p_instruction_id: null,
    p_kind: "appointment",
    p_title: "Memory clinic",
    p_details: "Every third Tuesday.",
    p_recommended_by: "Dr. Patel's office (fictional)",
    p_recommended_on: "2026-11-01",
    p_expected_version: null,
  });
  // One edit on each table with history, so record_versions has a row for each.
  await must("familyCaregiver", "save_person_profile", {
    p_circle_id: c,
    p_preferred_name: "Harold",
    p_expected_version: 1,
  });
  await must("familyCaregiver", "save_profile_field", {
    p_circle_id: c,
    p_group: "identity_connection",
    p_field_key: "what_matters_to_me",
    p_value_text: "Likes to be called Hal, not Harold.",
    p_expected_version: 1,
  });
  await must("owner", "save_clinician_instruction", {
    p_circle_id: c,
    p_instruction_id: ids.instruction,
    p_kind: "appointment",
    p_title: "Memory clinic",
    p_details: "Every third Tuesday at 10.",
    p_recommended_by: "Dr. Patel's office (fictional)",
    p_recommended_on: "2026-11-01",
    p_expected_version: 1,
  });
  await db.query(
    "update public.consents set allow_deidentified_trends = true, version = 1 where circle_id = $1",
    [c],
  );
  // Task 2.1 has no API writers yet (2.2), so its rows go in through the database, acting as
  // the owner. One edit on each table gives it a history row.
  const asOwner = async (sql: string, params: unknown[]) => {
    await db.query("begin");
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: h.people.owner.userId, role: "authenticated" }),
    ]);
    const { rows } = await db.query(sql, params);
    await db.query("commit");
    return rows[0]?.id as string;
  };
  const template = await asOwner(
    "insert into public.routine_templates (circle_id, name, is_active, source_type) values ($1, 'Daily routine', true, 'caregiver') returning id",
    [c],
  );
  ids.template = template;
  const task = await asOwner(
    "insert into public.task_definitions (circle_id, template_id, name, time_group, is_medication_related, source_type) values ($1, $2, 'Morning medicines', 'morning', true, 'caregiver') returning id",
    [c, template],
  );
  ids.task = task;
  const taskEntry = await asOwner(
    "insert into public.task_entries (circle_id, task_definition_id, entry_date, client_id, status, med_entry_type, source_type) values ($1, $2, '2026-11-26', gen_random_uuid(), 'completed', 'administration_verified', 'caregiver') returning id",
    [c, task],
  );
  await asOwner(
    "update public.routine_templates set name = 'Daily', version = 1 where id = $1",
    [template],
  );
  await asOwner(
    "update public.task_definitions set sort_order = 1, version = 1 where id = $1",
    [task],
  );
  await asOwner(
    "update public.task_entries set context_note = 'Fictional.', version = 1 where id = $1",
    [taskEntry],
  );
  // Task 3.1 rows (no API writers yet): the owner's form observation with a tag and a check,
  // and the helper's bar observation with a tag. One edit each gives them a history row.
  const asPerson = async (persona: Persona, sql: string, params: unknown[]) => {
    await db.query("begin");
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: h.people[persona].userId, role: "authenticated" }),
    ]);
    const { rows } = await db.query(sql, params);
    await db.query("commit");
    return rows[0]?.id as string;
  };
  const formObs = await asPerson(
    "owner",
    "insert into public.abc_observations (circle_id, client_id, source, behavior, source_type) values ($1, gen_random_uuid(), 'form', 'Pushed the towel away.', 'caregiver') returning id",
    [c],
  );
  const barObs = await asPerson(
    "professionalHelper",
    "insert into public.abc_observations (circle_id, client_id, source, needs_finishing, source_type) values ($1, gen_random_uuid(), 'bar', true, 'caregiver') returning id",
    [c],
  );
  await db.query(
    "insert into public.abc_observation_tags (abc_id, tag_key, circle_id) values ($1, 'distress_during_hygiene', $3), ($2, 'agitation', $3)",
    [formObs, barObs, c],
  );
  ids.helperObs = barObs;
  const check = await asPerson(
    "owner",
    "insert into public.abc_cause_checks (observation_id, circle_id, area, item_key, source_type) values ($1, $2, 'surroundings', 'too_noisy', 'caregiver') returning id",
    [formObs, c],
  );
  await asPerson(
    "owner",
    "update public.abc_observations set consequence = 'Calmer after a towel was warmed.', version = 1 where id = $1",
    [formObs],
  );
  await asPerson(
    "owner",
    "update public.abc_cause_checks set note = 'Fan was on.', version = 1 where id = $1",
    [check],
  );
  // Task 3.2: every circle starts with the default bar of eight, so no button is inserted here.
  ids.barFlag = (
    await db.query(
      "insert into public.review_flags (circle_id, kind, tag_key, window_days, threshold) values ($1, 'bar_add', 'medication_declined', 7, 4) returning id",
      [c],
    )
  ).rows[0].id;
  // Task 3.6: one future shift for the owner, edited once so it has a history row.
  const shift = await must("owner", "save_shift", {
    p_circle_id: c,
    p_shift_id: null,
    p_expected_version: null,
    p_shift_date: "2099-01-01",
    p_starts_at: "2099-01-01T08:00:00Z",
    p_ends_at: "2099-01-01T16:00:00Z",
    p_label: "Morning",
    p_caregiver_ids: [h.people.owner.userId],
  });
  ids.shift = (shift as { id: string }).id;
  await must("owner", "save_shift", {
    p_circle_id: c,
    p_shift_id: ids.shift,
    p_expected_version: 1,
    p_shift_date: "2099-01-01",
    p_starts_at: "2099-01-01T08:00:00Z",
    p_ends_at: "2099-01-01T16:00:00Z",
    p_label: "Morning shift",
    p_caregiver_ids: [h.people.owner.userId],
  });
  // Task 3.11: one task on the owner's shift, and a note about it from the family caregiver.
  await must("owner", "set_shift_tasks", {
    p_circle_id: c,
    p_shift_id: ids.shift,
    p_task_ids: [ids.task],
  });
  // Task 3.12: the preparation task on the owner's shift.
  await must("owner", "set_shift_prep", {
    p_circle_id: c,
    p_shift_id: ids.shift,
    p_enabled: true,
    p_lead_minutes: 10,
  });
  // Task 2.13: one request to add a task, sent with the switch on, which is then switched off.
  await must("owner", "set_member_access", {
    p_circle_id: c,
    p_user_id: h.people.familyCaregiver.userId,
    p_changes: { can_edit_plan: true },
  });
  ids.planRequest = (
    (await must("familyCaregiver", "request_plan_task", {
      p_circle_id: c,
      p_task: { name: "Afternoon tea", time_group: "afternoon" },
    })) as { id: string }
  ).id;
  await must("owner", "set_member_access", {
    p_circle_id: c,
    p_user_id: h.people.familyCaregiver.userId,
    p_changes: { can_edit_plan: false },
  });
  ids.suggestion = (
    (await must("familyCaregiver", "suggest_schedule_change", {
      p_circle_id: c,
      p_shift_id: ids.shift,
      p_task_definition_id: null,
      p_text: "Could the afternoon start an hour later?",
    })) as { id: string }
  ).id;
  // Task 3.7: a postponed entry on the owner's shift, a submitted handoff for it (so one item is
  // carried over), an addendum, a read, a profile note and one sharing setting.
  await asOwner(
    "insert into public.task_entries (circle_id, task_definition_id, entry_date, shift_id, client_id, status, source_type) values ($1, $2, '2099-01-01', $3, gen_random_uuid(), 'postponed', 'caregiver') returning id",
    [c, task, ids.shift],
  );
  const draft = (await must("owner", "save_handoff_draft", {
    p_circle_id: c,
    p_client_id: "33333333-3333-4333-8333-333333333333",
    p_expected_version: null,
    p_shift_id: ids.shift,
    p_coverage_caregiver_id: h.people.owner.userId,
    p_coverage_date: "2099-01-01",
    p_coverage_start: "2099-01-01T08:00:00Z",
    p_coverage_end: "2099-01-01T16:00:00Z",
    p_next_shift_priorities: "Offer the walk after lunch.",
  })) as { id: string; version: number };
  ids.handoff = draft.id;
  await signAndSubmit(h.people.owner.client, ids.handoff, "MO");
  ids.carried = (
    await db.query(
      "select id from public.carried_over_items where handoff_id = $1",
      [ids.handoff],
    )
  ).rows[0].id;
  await must("owner", "add_handoff_addendum", {
    p_handoff_id: ids.handoff,
    p_text: "The walk can wait until 3.",
  });
  await must("owner", "mark_handoff_read", { p_handoff_id: ids.handoff });
  ids.note = (
    (await must("owner", "add_profile_note_from_handoff", {
      p_handoff_id: ids.handoff,
      p_group: "known_context",
      p_text: "Prefers quiet after lunch.",
    })) as { id: string }
  ).id;
  // No initial sharing changes in this matrix seed; defaults apply.
  // Task 2.4: one intake section, and availability for the owner and the helper.
  await must("owner", "save_intake_section", {
    p_circle_id: c,
    p_section: "identity_connection",
    p_answers: { preferred_name: "Hal" },
    p_expected_version: null,
  });
  for (const p of ["owner", "professionalHelper"] as Persona[])
    await must(p, "save_my_availability", {
      p_circle_id: c,
      p_days_and_hours: [{ days: ["mon"], from: "07:00", to: "11:00" }],
      p_limits: null,
      p_expected_version: null,
    });
  // Task 4.1: one guidance request each by the owner and the helper ("no approved match").
  for (const p of ["owner", "professionalHelper"] as Persona[])
    await must(p, "record_guidance_request", {
      p_circle_id: c,
      p_input_mode: "free_text",
      p_response_mode: "no_match",
      p_output_snapshot: { shown: "general_safety" },
      p_uncertainty_statement: "We are not sure what is going on.",
      p_disclaimer_version: "2026-11-25",
      p_question_text: "He keeps asking to go out.",
    });
  // Task 2.5: one proposed item, and one declined (its history row).
  ids.recommendation = (
    (await must("owner", "add_clinician_recommendation", {
      p_circle_id: c,
      p_client_id: randomUUID(),
      p_kind: "exercise",
      p_title: "Chair exercises",
      p_details: "Ten minutes, seated.",
      p_clinician_name: "Dr. Rivera (fictional)",
      p_recommended_on: "2026-11-20",
    })) as { id: string }
  ).id;
  const declined = (await must(
    "familyCaregiver",
    "add_clinician_recommendation",
    {
      p_circle_id: c,
      p_client_id: randomUUID(),
      p_kind: "respite_session",
      p_title: "Adult day program visit",
      p_details: null,
      p_clinician_name: "Dr. Rivera (fictional)",
      p_recommended_on: "2026-11-20",
    },
  )) as { id: string; version: number };
  await must("owner", "decide_clinician_recommendation", {
    p_recommendation_id: declined.id,
    p_decision: "decline",
    p_expected_version: declined.version,
  });
  ids.helperMembership = (
    await db.query(
      "select id from public.memberships where circle_id = $1 and user_id = $2",
      [c, h.people.professionalHelper.userId],
    )
  ).rows[0].id;
  // The one open invite the harness creates (an invite is a read row, so none is added here).
  ids.openInvitation = (
    await db.query(
      "select id from public.invitations where circle_id = $1 and accepted_at is null and cancelled_at is null",
      [c],
    )
  ).rows[0].id;
}, 60_000);

afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("the matrix covers everything in the database", () => {
  it("every table in public is in the matrix", async () => {
    const { rows } = await db.query(
      "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm') order by 1",
    );
    expect(rows.map((r) => r.relname)).toEqual(TABLES);
  });

  it("every function signed-in users can call is in the matrix", async () => {
    const { rows } = await db.query(
      "select proname from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', oid, 'execute') order by 1",
    );
    expect(rows.map((r) => r.proname)).toEqual(
      [
        ...Object.keys(WRITERS),
        ...OPEN_FUNCTIONS,
        ...PUBLIC_FUNCTIONS,
        ...HELPER_FUNCTIONS,
      ].sort(),
    );
  });
});

describe("reads, for every table and person (property 2, P-3)", () => {
  for (const [table, perPersona] of Object.entries(READ)) {
    for (const persona of PERSONAS) {
      const want = perPersona[persona];
      it(`${table}: ${persona} reads ${want === "+" ? "some" : want} row(s)`, async () => {
        const { data, error } = await h.people[persona].client
          .from(table)
          .select(table === "invitations" ? "id" : "*")
          .eq(CIRCLE_COLUMN(table), circle.circleId);
        expect(error).toBeNull();
        if (want === "+") expect(data!.length).toBeGreaterThan(0);
        else expect(data).toHaveLength(want);
      });
    }
  }

  it("care_circles also: nothing outside the person's circles, filtered by id", async () => {
    for (const persona of PERSONAS) {
      const { data } = await h.people[persona].client
        .from("care_circles")
        .select("id")
        .neq("id", circle.circleId);
      expect(data, persona).toHaveLength(0);
    }
  });

  it("history: each person reads the history of exactly the tables they may read", async () => {
    for (const persona of PERSONAS) {
      const { data } = await h.people[persona].client
        .from("record_versions")
        .select("table_name")
        .eq("circle_id", circle.circleId);
      expect(
        [...new Set((data ?? []).map((r) => r.table_name))].sort(),
        persona,
      ).toEqual(HISTORY[persona]);
    }
  });

  it("a signed-out visitor reads nothing from any table", async () => {
    const anon = anonClient(h.stack);
    for (const table of TABLES) {
      const { data, error } = await anon.from(table).select("*").limit(1);
      expect(error !== null || data!.length === 0, table).toBe(true);
    }
  });
});

describe("a missing and a forbidden record look the same (E-3)", () => {
  const BY_ID = [
    "care_circles",
    "memberships",
    "invitations",
    "consents",
    "person_profiles",
    "profile_fields",
    "clinician_instructions",
    "clinician_recommendations",
  ];
  it("for every table with a uuid id, an outsider's answer is identical for a real and a missing id", async () => {
    const real: Record<string, string> = {};
    for (const table of BY_ID) {
      const { rows } = await db.query(
        `select id from public.${table} where ${CIRCLE_COLUMN(table)} = $1 limit 1`,
        [circle.circleId],
      );
      real[table] = rows[0].id;
    }
    for (const persona of ["nonMember", "removedMember"] as Persona[]) {
      for (const table of BY_ID) {
        const client = h.people[persona].client;
        const a = await client.from(table).select("id").eq("id", real[table]);
        const b = await client.from(table).select("id").eq("id", MISSING);
        expect(
          { data: a.data, error: a.error, status: a.status },
          `${persona} ${table}`,
        ).toEqual({
          data: b.data,
          error: b.error,
          status: b.status,
        });
      }
    }
  });

  it("by role too (R2.3): a helper's answer is identical for a record their role hides and a missing one", async () => {
    const hidden: [string, string][] = [
      ["profile_fields", ids.hiddenField],
      // A proposed clinician-recommended item (2.5).
      ["clinician_recommendations", ids.recommendation],
      [
        "consents",
        (
          await db.query(
            "select id from public.consents where circle_id = $1 limit 1",
            [circle.circleId],
          )
        ).rows[0].id,
      ],
      [
        "invitations",
        (
          await db.query(
            "select id from public.invitations where circle_id = $1 limit 1",
            [circle.circleId],
          )
        ).rows[0].id,
      ],
    ];
    const client = h.people.professionalHelper.client;
    for (const [table, id] of hidden) {
      const a = await client.from(table).select("id").eq("id", id);
      const b = await client.from(table).select("id").eq("id", MISSING);
      expect(a.data, table).toEqual([]);
      expect({ data: a.data, error: a.error, status: a.status }, table).toEqual(
        { data: b.data, error: b.error, status: b.status },
      );
    }
  });
  it("write functions give the same refusal for a forbidden and a missing record", async () => {
    const forbidden = await rpc("nonMember", "remove_member", {
      p_membership_id: ids.helperMembership,
    });
    const missing = await rpc("nonMember", "remove_member", {
      p_membership_id: MISSING,
    });
    expect(forbidden.error?.message).toBe("You don't have access.");
    expect(missing.error?.message).toBe(forbidden.error?.message);
    expect(missing.error?.code).toBe(forbidden.error?.code);
  });
});

describe("no direct writes, for every table and person", () => {
  it("insert, update and delete are refused on every table, for every signed-in person", async () => {
    for (const persona of PERSONAS) {
      const client = h.people[persona].client;
      for (const table of TABLES) {
        // Filter on a column the table really has, so the refusal comes from the rules and
        // not from an unknown column.
        const [col, val] =
          table === "user_profiles"
            ? ["id", h.people[persona].userId]
            : table === "onboarding_progress"
              ? ["user_id", h.people[persona].userId]
              : table === "behavior_tags"
                ? ["key", "agitation"]
                : table === "bar_tag_hints"
                  ? ["situation_key", "bath_time"]
                  : table === "scenario_card_options"
                    ? ["position", 1]
                    : [
                          "knowledge_sources",
                          "scenario_cards",
                          "red_flag_rules",
                        ].includes(table)
                      ? ["status", "approved"]
                      : [CIRCLE_COLUMN(table), circle.circleId];
        const ins = await client.from(table).insert({});
        const upd = await client
          .from(table)
          .update({ [col]: val })
          .eq(col, val);
        const del = await client.from(table).delete().eq(col, val);
        for (const [op, r] of Object.entries({ ins, upd, del })) {
          // 42501: no permission. 55000, for upcoming_coverage_v only: a view that groups rows
          // cannot be written at all, so PostgreSQL refuses before it checks permissions (3.6).
          expect(
            table === "upcoming_coverage_v" ||
              table === "good_moments_v" ||
              table.startsWith("progress_")
              ? ["42501", "55000"]
              : ["42501"],
            `${persona} ${op} ${table}`,
          ).toContain(r.error?.code);
        }
      }
    }
  });
});

describe("write functions refuse the wrong roles and a missing version", () => {
  for (const [fn, { allowed, args }] of Object.entries(WRITERS)) {
    const refused = PERSONAS.filter((p) => !allowed.includes(p));
    it(`${fn}: refused for ${refused.join(", ")}`, async () => {
      for (const persona of refused) {
        const { error } = await rpc(persona, fn, args());
        expect(error?.message, persona).toBe("You don't have access.");
      }
    });
  }

  it("every function a signed-out visitor might call is refused", async () => {
    const anon = anonClient(h.stack);
    for (const fn of [...Object.keys(WRITERS), ...OPEN_FUNCTIONS]) {
      const { error } = await anon.rpc(fn, OPEN_ARGS[fn] ?? WRITERS[fn].args());
      expect(error, fn).not.toBeNull();
    }
  });

  it("editing an existing record without its version is refused (E-5, review on PR #21)", async () => {
    const c = circle.circleId;
    const cases: [string, Record<string, unknown>][] = [
      [
        "save_person_profile",
        { p_circle_id: c, p_preferred_name: "Hal", p_expected_version: null },
      ],
      [
        "save_profile_field",
        {
          p_circle_id: c,
          p_group: "identity_connection",
          p_field_key: "what_matters_to_me",
          p_value_text: "x",
          p_expected_version: null,
        },
      ],
      [
        "set_profile_field_sharing",
        {
          p_field_id: ids.hiddenField,
          p_helper_visible: true,
          p_usable_for_guidance: false,
          p_expected_version: null,
        },
      ],
      [
        "save_clinician_instruction",
        {
          p_circle_id: c,
          p_instruction_id: ids.instruction,
          p_kind: "appointment",
          p_title: "x",
          p_details: "x",
          p_recommended_by: "Dr. Patel's office (fictional)",
          p_recommended_on: "2026-11-01",
          p_expected_version: null,
        },
      ],
      [
        "save_consent",
        { ...WRITERS.save_consent.args(), p_expected_version: null },
      ],
    ];
    for (const [fn, a] of cases) {
      const { error } = await rpc("owner", fn, a);
      expect(error?.hint, fn).toBe("version_conflict");
    }
  });
});

describe("audit-log rules (2.9, property 9)", () => {
  it("entries exist for the phase-1 actions taken above, and the owner reads them (other people: the read table above)", async () => {
    const { data } = await h.people.owner.client
      .from("audit_log")
      .select("action")
      .eq("circle_id", circle.circleId);
    const actions = new Set((data ?? []).map((r) => r.action));
    for (const a of [
      "member_invited",
      "member_removed",
      "consent_changed",
      "profile_edited",
      "clinician_instruction_edited",
    ]) {
      expect(actions.has(a), a).toBe(true);
    }
  });

  it("nobody can change or delete an entry, not even the table owner", async () => {
    await expect(
      db.query("delete from public.audit_log where circle_id = $1", [
        circle.circleId,
      ]),
    ).rejects.toThrow(/cannot be changed or deleted/);
  });
});

// Last: it changes membership.
describe("removal in the middle of a session (2.5, property 13)", () => {
  it("a removed helper's next request returns nothing from any circle table, in the same session", async () => {
    const client = h.people.professionalHelper.client;
    const before = await client.from("profile_fields").select("id");
    expect(before.data!.length).toBeGreaterThan(0);

    await must("owner", "remove_member", {
      p_membership_id: ids.helperMembership,
    });

    for (const table of Object.keys(READ)) {
      const { data, error } = await client
        .from(table)
        .select(table === "invitations" ? "id" : "*")
        .eq(CIRCLE_COLUMN(table), circle.circleId);
      expect(error, table).toBeNull();
      expect(data, table).toHaveLength(0);
    }
    const names = await client.from("user_profiles").select("id");
    expect(names.data).toEqual([{ id: h.people.professionalHelper.userId }]);
    // Earlier entries stay attributed: the membership row is kept with who removed it.
    const { rows } = await db.query(
      "select removed_by, user_id from public.memberships where id = $1",
      [ids.helperMembership],
    );
    expect(rows[0]).toEqual({
      removed_by: h.people.owner.userId,
      user_id: h.people.professionalHelper.userId,
    });
  });
  it("a removed family caregiver's next write is refused, in the same session", async () => {
    const fc = (
      await db.query(
        "select id from public.memberships where circle_id = $1 and user_id = $2",
        [circle.circleId, h.people.familyCaregiver.userId],
      )
    ).rows[0].id;
    const write = () =>
      rpc("familyCaregiver", "save_profile_field", {
        p_circle_id: circle.circleId,
        p_group: "identity_connection",
        p_field_key: "removal_check",
        p_value_text: "x",
        p_expected_version: null,
      });
    expect((await write()).error).toBeNull();
    await must("owner", "remove_member", { p_membership_id: fc });
    const after = await write();
    expect(after.error?.message).toBe("You don't have access.");
  });
});
