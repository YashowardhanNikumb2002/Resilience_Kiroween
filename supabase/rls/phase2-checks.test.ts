/**
 * Task 2.6: the gaps left by the phase 2 tests (R4.5, R4.6, R4.12, R13.3, R13.7).
 *
 * The other phase 2 files test each table and function through the API as the five people.
 * This file adds what they do not reach:
 * - the CHECK rules on their own. Each rule is run with triggers switched off for one
 *   transaction (session_replication_role = replica), so the CHECK itself has to refuse the
 *   row, not a trigger in front of it;
 * - the medication verify permission follows the grant on the membership, not the role;
 * - a recommendation links to at most one result, and a decision cannot be forged by a
 *   direct write.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  createHarness,
  seedCircle,
  serviceClient,
  type Harness,
  type Persona,
  type SeededCircle,
} from "./harness";
let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
const ids: Record<string, string> = {};
const rpc = (persona: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[persona].client.rpc(fn, args);
/**
 * Runs one statement with triggers off and expects the named CHECK constraint to refuse it.
 * Everything is rolled back.
 */
async function refusedByCheck(
  constraint: string,
  sql: string,
  params: unknown[],
) {
  await db.query("begin");
  try {
    await db.query("set local session_replication_role = replica");
    await expect(db.query(sql, params)).rejects.toThrow(
      new RegExp(`violates check constraint "${constraint}"`),
    );
  } finally {
    await db.query("rollback");
  }
}
/** Runs one statement with triggers off and expects it to succeed. Rolled back. */
async function acceptedByChecks(sql: string, params: unknown[]) {
  await db.query("begin");
  try {
    await db.query("set local session_replication_role = replica");
    await db.query(sql, params);
  } finally {
    await db.query("rollback");
  }
}
const taskSql = (
  columns: string,
  values: string,
) => `insert into public.task_definitions
  (circle_id, name, time_group, source_type, created_by, updated_by, ${columns})
  values ($1, 'A task', 'morning', 'caregiver', $2, $2, ${values})`;
const taskSqlNamedShift = (columns: string, values: string) =>
  taskSql(columns, values).replace("'morning'", "'named_shift'");
const entrySql = (
  columns: string,
  values: string,
) => `insert into public.task_entries
  (circle_id, task_definition_id, entry_date, client_id, status, source_type, created_by, updated_by, ${columns})
  values ($1, $3, '2026-11-26', gen_random_uuid(), 'completed', 'caregiver', $2, $2, ${values})`;
const recSql = (
  kind: string,
  status: string,
  extraColumns: string,
  extraValues: string,
) => `insert into public.clinician_recommendations
  (circle_id, client_id, kind, title, clinician_name, recommended_on, status,
   created_by, updated_by, source_type, ${extraColumns})
  values ($1, gen_random_uuid(), '${kind}', 'Title', 'Dr. Rivera (fictional)', '2026-11-20', '${status}',
   $2, $2, 'caregiver', ${extraValues})`;
beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  const c = circle.circleId;
  const o = h.people.owner.userId;
  ids.template = (
    await db.query(
      "insert into public.routine_templates (circle_id, name, is_active, source_type, created_by, updated_by) values ($1, 'Daily routine', true, 'caregiver', $2, $2) returning id",
      [c, o],
    )
  ).rows[0].id;
  ids.walk = (
    await db.query(
      "insert into public.task_definitions (circle_id, template_id, name, time_group, source_type, created_by, updated_by) values ($1, $2, 'Short walk', 'morning', 'caregiver', $3, $3) returning id",
      [c, ids.template, o],
    )
  ).rows[0].id;
  ids.meds = (
    await db.query(
      "insert into public.task_definitions (circle_id, template_id, name, time_group, is_medication_related, source_type, created_by, updated_by) values ($1, $2, 'Morning medicines', 'morning', true, 'caregiver', $3, $3) returning id",
      [c, ids.template, o],
    )
  ).rows[0].id;
}, 60_000);
afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});
describe("CHECK rules on the plan and task tables (R4.3 to R4.6)", () => {
  const c = () => [circle.circleId, h.people.owner.userId];
  it("task_definitions_dates: an end date before the start date is refused; equal or open dates pass", async () => {
    await refusedByCheck(
      "task_definitions_dates",
      taskSql("valid_from, valid_to", "'2026-12-10', '2026-12-01'"),
      c(),
    );
    await acceptedByChecks(
      taskSql("valid_from, valid_to", "'2026-12-01', '2026-12-01'"),
      c(),
    );
    await acceptedByChecks(taskSql("valid_from", "'2026-12-01'"), c());
    await acceptedByChecks(taskSql("valid_to", "'2026-12-01'"), c());
  });
  it("task_definitions_shift_label: a named shift needs a label, and no other time group has one", async () => {
    await refusedByCheck(
      "task_definitions_shift_label",
      taskSqlNamedShift("sort_order", "0"),
      c(),
    );
    await refusedByCheck(
      "task_definitions_shift_label",
      taskSql("shift_label", "'Night shift'"),
      c(),
    );
    await acceptedByChecks(
      taskSqlNamedShift("shift_label", "'Night shift'"),
      c(),
    );
    await acceptedByChecks(taskSql("sort_order", "0"), c());
  });
  it("names and shift labels cannot be blank or too long", async () => {
    await refusedByCheck(
      "task_definitions_name_check",
      taskSql("sort_order", "0").replace("'A task'", "'   '"),
      c(),
    );
    await refusedByCheck(
      "task_definitions_name_check",
      taskSql("sort_order", "0").replace("'A task'", `'${"x".repeat(121)}'`),
      c(),
    );
    await refusedByCheck(
      "task_definitions_shift_label_check",
      taskSqlNamedShift("shift_label", `'${"x".repeat(61)}'`),
      c(),
    );
    await refusedByCheck(
      "routine_templates_name_check",
      "insert into public.routine_templates (circle_id, name, source_type, created_by, updated_by) values ($1, '  ', 'caregiver', $2, $2)",
      c(),
    );
  });
  it("task_entries: duration 0 to 1440 and notes of at most 2000 characters", async () => {
    const p = [circle.circleId, h.people.owner.userId, ids.walk];
    await refusedByCheck(
      "task_entries_duration_minutes_check",
      entrySql("duration_minutes", "1441"),
      p,
    );
    await refusedByCheck(
      "task_entries_duration_minutes_check",
      entrySql("duration_minutes", "-1"),
      p,
    );
    await acceptedByChecks(entrySql("duration_minutes", "1440"), p);
    for (const col of [
      "comfort_or_preference_note",
      "non_completion_reason",
      "context_note",
    ]) {
      await refusedByCheck(
        `task_entries_${col}_check`,
        entrySql(col, `'${"x".repeat(2001)}'`),
        p,
      );
      await acceptedByChecks(entrySql(col, `'${"x".repeat(2000)}'`), p);
    }
  });
  it("task_entries: no support level on a declined task and no verified dose on a declined task, with triggers off", async () => {
    const p = [circle.circleId, h.people.owner.userId, ids.walk];
    await refusedByCheck(
      "task_entries_support_level_only_when_done",
      entrySql("support_level", "'full_assistance'").replace(
        "'completed'",
        "'declined'",
      ),
      p,
    );
    await refusedByCheck(
      "task_entries_verified_only_when_completed",
      entrySql("med_entry_type", "'administration_verified'").replace(
        "'completed'",
        "'declined'",
      ),
      [circle.circleId, h.people.owner.userId, ids.meds],
    );
    await refusedByCheck(
      "task_entries_not_done_choices_status",
      entrySql("not_done_choices", "array['tired']::public.not_done_choice[]"),
      p,
    );
    await refusedByCheck(
      "task_entries_not_done_choices_count",
      entrySql("not_done_choices", "array[]::public.not_done_choice[]").replace(
        "'completed'",
        "'declined'",
      ),
      p,
    );
  });
});
describe("CHECK rules on intake and availability (R15.1)", () => {
  const base = (table: string, cols: string, vals: string) =>
    `insert into public.${table} (circle_id, ${cols}, source_type, created_by, updated_by) values ($1, ${vals}, 'caregiver', $2, $2)`;
  it("intake answers must be an object of at most 20000 characters", async () => {
    const p = [circle.circleId, h.people.owner.userId];
    await refusedByCheck(
      "intake_forms_answers_check",
      base("intake_forms", "section, answers", "'daily_support', '[]'::jsonb"),
      p,
    );
    await refusedByCheck(
      "intake_forms_answers_check",
      base(
        "intake_forms",
        "section, answers",
        `'daily_support', jsonb_build_object('a', '${"x".repeat(20_001)}')`,
      ),
      p,
    );
    await acceptedByChecks(
      base("intake_forms", "section, answers", "'daily_support', '{}'::jsonb"),
      p,
    );
  });
  it("availability must be a list, with limits of at most 500 characters", async () => {
    const userId = h.people.familyCaregiver.userId;
    const p = [circle.circleId, userId];
    const cols = "member_id, days_and_hours, limits";
    await refusedByCheck(
      "caregiver_availability_days_and_hours_check",
      base("caregiver_availability", cols, `$2, '{}'::jsonb, null`),
      p,
    );
    await refusedByCheck(
      "caregiver_availability_limits_check",
      base(
        "caregiver_availability",
        cols,
        `$2, '[]'::jsonb, '${"x".repeat(501)}'`,
      ),
      p,
    );
    await acceptedByChecks(
      base("caregiver_availability", cols, `$2, '[]'::jsonb, 'Not on Sundays'`),
      p,
    );
  });
});
describe("CHECK rules on clinician recommendations (R13.7, R13.8)", () => {
  const p = () => [circle.circleId, h.people.owner.userId];
  it("clinician_recommendations_decided: a proposed item has no decision; a decided item names who and when", async () => {
    await refusedByCheck(
      "clinician_recommendations_decided",
      recSql("activity", "proposed", "decided_by", "$2"),
      p(),
    );
    await refusedByCheck(
      "clinician_recommendations_decided",
      recSql("activity", "proposed", "decided_at", "now()"),
      p(),
    );
    await refusedByCheck(
      "clinician_recommendations_decided",
      recSql("activity", "declined", "details", "null"),
      p(),
    );
    await acceptedByChecks(
      recSql("activity", "declined", "decided_by, decided_at", "$2, now()"),
      p(),
    );
  });
  it("clinician_recommendations_link_kind: a medication reference links only to a care instruction, other kinds only to a task", async () => {
    await refusedByCheck(
      "clinician_recommendations_link_kind",
      recSql(
        "medication_schedule_reference",
        "confirmed",
        "decided_by, decided_at, resulting_task_definition_id",
        "$2, now(), $3",
      ),
      [...p(), ids.walk],
    );
    await refusedByCheck(
      "clinician_recommendations_link_kind",
      recSql(
        "activity",
        "confirmed",
        "decided_by, decided_at, resulting_instruction_id",
        "$2, now(), gen_random_uuid()",
      ),
      p(),
    );
  });
  it("clinician_recommendations_link_status: only a confirmed item links, and to exactly one result", async () => {
    await refusedByCheck(
      "clinician_recommendations_link_status",
      recSql(
        "activity",
        "declined",
        "decided_by, decided_at, resulting_task_definition_id",
        "$2, now(), $3",
      ),
      [...p(), ids.walk],
    );
    await refusedByCheck(
      "clinician_recommendations_link_status",
      recSql("activity", "confirmed", "decided_by, decided_at", "$2, now()"),
      p(),
    );
  });
});
describe("the medication verify permission follows the grant, not the role (R4.12, S-4)", () => {
  const verified = () => ({
    p_circle_id: circle.circleId,
    p_client_id: randomUUID(),
    p_expected_version: null,
    p_task_definition_id: ids.meds,
    p_entry_date: "2026-11-26",
    p_status: "completed",
    p_support_level: null,
    p_med_entry_type: "administration_verified",
  });
  const setGrant = async (persona: Persona, value: boolean) => {
    const { error } = await serviceClient(h.stack)
      .from("memberships")
      .update({ can_verify_medication: value })
      .eq("circle_id", circle.circleId)
      .eq("user_id", h.people[persona].userId);
    if (error) throw new Error(error.message);
  };
  it("a helper the owner has given the grant can record a verified dose, and loses it with the grant", async () => {
    await setGrant("professionalHelper", true);
    try {
      expect(
        (await rpc("professionalHelper", "save_task_entry", verified())).error,
      ).toBeNull();
    } finally {
      await setGrant("professionalHelper", false);
    }
    const { error } = await rpc(
      "professionalHelper",
      "save_task_entry",
      verified(),
    );
    expect(error?.hint).toBe("cannot_verify_medication");
  });
  it("only the owner always holds the grant: the database refuses to remove it from the owner (R20)", async () => {
    // A family caregiver's grant is now a switch the owner can change (R20). Only the owner's is locked.
    for (const persona of ["owner"] as Persona[]) {
      await expect(setGrant(persona, false), persona).rejects.toThrow(
        /memberships_owner_verifies/,
      );
      expect(
        (await rpc(persona, "save_task_entry", verified())).error,
        persona,
      ).toBeNull();
    }
  });
  it("unverified medication entry types need no grant, and are never counted as given", async () => {
    const args = {
      ...verified(),
      p_status: "offered",
      p_med_entry_type: "scheduled_reminder",
    };
    expect(
      (await rpc("professionalHelper", "save_task_entry", args)).error,
    ).toBeNull();
    const { data } = await h.people.owner.client
      .from("medication_administrations")
      .select("id")
      .eq("circle_id", circle.circleId);
    const { rows } = await db.query(
      "select count(*)::int as n from public.task_entries where circle_id = $1 and med_entry_type = 'administration_verified' and status = 'completed'",
      [circle.circleId],
    );
    expect(data).toHaveLength(rows[0].n);
  });
});
describe("recommendations reach the plan only when confirmed (R13.3, R13.7)", () => {
  const add = async (persona: Persona) =>
    (
      await rpc(persona, "add_clinician_recommendation", {
        p_circle_id: circle.circleId,
        p_client_id: randomUUID(),
        p_kind: "activity",
        p_title: "Listen to music after lunch",
        p_details: null,
        p_clinician_name: "Dr. Rivera (fictional)",
        p_recommended_on: "2026-11-20",
      })
    ).data as { id: string; version: number };
  const recommendedTasks = async () =>
    Number(
      (
        await db.query(
          "select count(*) from public.task_definitions where circle_id = $1 and origin = 'clinician_recommendation'",
          [circle.circleId],
        )
      ).rows[0].count,
    );
  it("a direct write cannot mark an item confirmed without a task, or link a task to two items", async () => {
    const before = await recommendedTasks();
    const r = await add("owner");
    // A decision that names nobody is refused by the CHECK, even for the database owner.
    await expect(
      db.query(
        "update public.clinician_recommendations set status = 'declined' where id = $1",
        [r.id],
      ),
    ).rejects.toThrow(/clinician_recommendations_decided/);
    // Confirm two items through the function; the second cannot take the first one's task.
    const a = await add("owner");
    const b = await add("familyCaregiver");
    const done = await rpc("owner", "decide_clinician_recommendation", {
      p_recommendation_id: a.id,
      p_decision: "confirm",
      p_expected_version: a.version,
      p_time_group: "afternoon",
    });
    expect(done.error).toBeNull();
    const taskId = (done.data as { task_definition_id: string })
      .task_definition_id;
    await expect(
      db.query(
        "update public.clinician_recommendations set status = 'confirmed', decided_by = $2, decided_at = now(), resulting_task_definition_id = $3 where id = $1",
        [b.id, h.people.owner.userId, taskId],
      ),
    ).rejects.toThrow(/clinician_recommendations_one_task/);
    // Only the confirmed item made a task. The proposed ones made none.
    expect(await recommendedTasks()).toBe(before + 1);
  });
  it("an item a family caregiver recorded waits for the owner: the caregiver and a helper who try change nothing (2026-11-29)", async () => {
    const r = await add("familyCaregiver");
    const before = await recommendedTasks();
    const refused = await rpc(
      "professionalHelper",
      "decide_clinician_recommendation",
      {
        p_recommendation_id: r.id,
        p_decision: "confirm",
        p_expected_version: r.version,
        p_time_group: "morning",
      },
    );
    expect(refused.error?.message).toBe("You don't have access.");
    expect(await recommendedTasks()).toBe(before);
    const byCaregiver = await rpc(
      "familyCaregiver",
      "decide_clinician_recommendation",
      {
        p_recommendation_id: r.id,
        p_decision: "confirm",
        p_expected_version: r.version,
        p_time_group: "morning",
      },
    );
    expect(byCaregiver.error?.message).toBe("You don't have access.");
    expect(await recommendedTasks()).toBe(before);
    const ok = await rpc("owner", "decide_clinician_recommendation", {
      p_recommendation_id: r.id,
      p_decision: "confirm",
      p_expected_version: r.version,
      p_time_group: "morning",
    });
    expect(ok.error).toBeNull();
    expect(await recommendedTasks()).toBe(before + 1);
  });
});
