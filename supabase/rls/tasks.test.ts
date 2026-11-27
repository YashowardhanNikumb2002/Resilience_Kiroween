/**
 * Task 2.1: plan and task tables (R4.3 to R4.7, R4.12, R4.15). There is no write path from the
 * API until task 2.2, so writes here go through the database connection, acting as a named
 * person (request.jwt.claims), the way 2.2's writer functions will run. Reads go through the
 * real API as each persona.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  anonClient,
  createHarness,
  seedCircle,
  type Harness,
  type Persona,
  type SeededCircle,
} from "./harness";

let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
const ids: Record<string, string> = {};

/** Runs one statement as the given person, inside its own transaction. */
async function as<T = Record<string, unknown>>(
  persona: Persona,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  await db.query("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: h.people[persona].userId, role: "authenticated" }),
    ]);
    const { rows } = await db.query(sql, params);
    await db.query("commit");
    return rows as T[];
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

/** Inserts a task entry as `persona` and returns its id. */
function entry(
  persona: Persona,
  fields: Record<string, unknown>,
  task = ids.morningWalk,
) {
  const cols = [
    "circle_id",
    "task_definition_id",
    "entry_date",
    "client_id",
    "source_type",
    ...Object.keys(fields),
  ];
  const vals = [
    circle.circleId,
    task,
    "2026-11-26",
    randomUUID(),
    "caregiver",
    ...Object.values(fields),
  ];
  const marks = vals.map((_, i) => `$${i + 1}`).join(", ");
  return as<{ id: string }>(
    persona,
    `insert into public.task_entries (${cols.join(", ")}) values (${marks}) returning id`,
    vals,
  ).then((r) => r[0].id);
}

const auditCount = async (action: string, recordId: string) =>
  Number(
    (
      await db.query(
        "select count(*) from public.audit_log where action = $1 and record_id = $2",
        [action, recordId],
      )
    ).rows[0].count,
  );

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  const c = circle.circleId;
  [{ id: ids.template }] = await as<{ id: string }>(
    "owner",
    "insert into public.routine_templates (circle_id, name, is_active, source_type) values ($1, 'Daily routine', true, 'caregiver') returning id",
    [c],
  );
  [{ id: ids.morningWalk }] = await as<{ id: string }>(
    "owner",
    "insert into public.task_definitions (circle_id, template_id, name, time_group, category, source_type) values ($1, $2, 'Short walk', 'morning', 'activity', 'caregiver') returning id",
    [c, ids.template],
  );
  [{ id: ids.morningMeds }] = await as<{ id: string }>(
    "owner",
    "insert into public.task_definitions (circle_id, template_id, name, time_group, is_medication_related, source_type) values ($1, $2, 'Morning medicines', 'morning', true, 'caregiver') returning id",
    [c, ids.template],
  );
}, 30_000);

afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("task status and support level (R4.3 to R4.7, OD-30, property A)", () => {
  it("rejects a support level on a declined task (done-when), and on offered, postponed and not attempted", async () => {
    for (const status of [
      "declined",
      "offered",
      "postponed",
      "not_attempted",
    ]) {
      await expect(
        entry("familyCaregiver", {
          status,
          support_level: "verbal_cue_or_reassurance",
        }),
        status,
      ).rejects.toThrow(/task_entries_support_level_only_when_done/);
    }
  });

  it("accepts a support level on completed and needs follow-up, and none (not recorded)", async () => {
    for (const status of ["completed", "needs_follow_up"]) {
      await entry("familyCaregiver", {
        status,
        support_level: "verbal_cue_or_reassurance",
      });
      await entry("familyCaregiver", { status });
    }
  });

  it("changing the status keeps the support level as it was, in its own column (R4.5)", async () => {
    const id = await entry("familyCaregiver", {
      status: "completed",
      support_level: "visual_cue_or_setup",
    });
    await as(
      "familyCaregiver",
      "update public.task_entries set status = 'needs_follow_up', version = 1 where id = $1",
      [id],
    );
    const { rows } = await db.query(
      "select status, support_level from public.task_entries where id = $1",
      [id],
    );
    expect(rows[0]).toEqual({
      status: "needs_follow_up",
      support_level: "visual_cue_or_setup",
    });
  });
});

describe('"What got in the way?" (R4.15, property V)', () => {
  it("rejects four choices (done-when)", async () => {
    await expect(
      entry("familyCaregiver", {
        status: "declined",
        not_done_choices: ["tired", "in_pain", "too_noisy", "other"],
      }),
    ).rejects.toThrow(/task_entries_not_done_choices_count/);
  });

  it("accepts up to three on declined, postponed, not attempted and needs follow-up", async () => {
    for (const status of [
      "declined",
      "postponed",
      "not_attempted",
      "needs_follow_up",
    ]) {
      await entry("familyCaregiver", {
        status,
        not_done_choices: ["tired", "too_noisy", "other"],
      });
    }
  });

  it("rejects choices on completed or offered tasks, an empty list, and the same choice twice", async () => {
    for (const status of ["completed", "offered"]) {
      await expect(
        entry("familyCaregiver", { status, not_done_choices: ["tired"] }),
        status,
      ).rejects.toThrow(/task_entries_not_done_choices_status/);
    }
    await expect(
      entry("familyCaregiver", { status: "declined", not_done_choices: [] }),
    ).rejects.toThrow(/task_entries_not_done_choices_count/);
    await expect(
      entry("familyCaregiver", {
        status: "declined",
        not_done_choices: ["tired", "tired"],
      }),
    ).rejects.toThrow(/Choose each reason once/);
  });
});

describe("medication entries (R4.12, S-4, property G)", () => {
  it("counts only verified entries as given (done-when)", async () => {
    const before = Number(
      (
        await db.query(
          "select count(*) from public.medication_administrations where circle_id = $1",
          [circle.circleId],
        )
      ).rows[0].count,
    );
    await entry(
      "familyCaregiver",
      { status: "completed", med_entry_type: "scheduled_reminder" },
      ids.morningMeds,
    );
    await entry(
      "familyCaregiver",
      { status: "declined", med_entry_type: "willingness_observation" },
      ids.morningMeds,
    );
    const verified = await entry(
      "familyCaregiver",
      { status: "completed", med_entry_type: "administration_verified" },
      ids.morningMeds,
    );
    const { rows } = await db.query(
      "select id from public.medication_administrations where circle_id = $1",
      [circle.circleId],
    );
    expect(rows).toHaveLength(before + 1);
    expect(rows.map((r) => r.id)).toContain(verified);
    // Verifying writes one audit entry.
    expect(
      await auditCount("medication_administration_verified", verified),
    ).toBe(1);
  });

  it("only a member allowed to verify can record a verified dose", async () => {
    await expect(
      entry(
        "professionalHelper",
        { status: "completed", med_entry_type: "administration_verified" },
        ids.morningMeds,
      ),
    ).rejects.toThrow(/allowed to verify medication/);
    await expect(
      entry(
        "removedMember",
        { status: "completed", med_entry_type: "administration_verified" },
        ids.morningMeds,
      ),
    ).rejects.toThrow(/allowed to verify medication/);
    // A helper may still record a reminder or what they saw.
    await entry(
      "professionalHelper",
      { status: "offered", med_entry_type: "scheduled_reminder" },
      ids.morningMeds,
    );
  });

  it("a medication entry type belongs to medication tasks only", async () => {
    await expect(
      entry("familyCaregiver", {
        status: "completed",
        med_entry_type: "scheduled_reminder",
      }),
    ).rejects.toThrow(/medication tasks only/);
  });

  it("the view has no column for a dose or a time to give it", async () => {
    const { rows } = await db.query(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name in ('task_entries', 'task_definitions', 'medication_administrations')",
    );
    for (const { column_name } of rows)
      expect(column_name).not.toMatch(
        /dose|dosage|mg|strength|give_at|administer_at/,
      );
  });

  it('the "choices offered" column is gone (OI-14, #42)', async () => {
    const { rows } = await db.query(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'task_entries'",
    );
    expect(rows.map((r) => r.column_name)).not.toContain("choices_offered");
  });
});

describe("routine templates (R4.14, R2.8)", () => {
  it("saving a routine template writes one routine_template_saved entry (done-when)", async () => {
    const [{ id }] = await as<{ id: string }>(
      "owner",
      "insert into public.routine_templates (circle_id, name, source_type) values ($1, 'Weekend routine', 'caregiver') returning id",
      [circle.circleId],
    );
    expect(await auditCount("routine_template_saved", id)).toBe(1);
    await as(
      "owner",
      "update public.routine_templates set name = 'Weekend', version = 1 where id = $1",
      [id],
    );
    expect(await auditCount("routine_template_saved", id)).toBe(2);
    // The entry holds no routine text.
    const { rows } = await db.query(
      "select metadata::text as m from public.audit_log where record_id = $1",
      [id],
    );
    for (const r of rows) expect(r.m).not.toMatch(/Weekend/);
  });

  it("allows one active routine per circle, and a task only in its own circle's routine", async () => {
    await expect(
      as(
        "owner",
        "insert into public.routine_templates (circle_id, name, is_active, source_type) values ($1, 'Second', true, 'caregiver')",
        [circle.circleId],
      ),
    ).rejects.toThrow(/routine_templates_one_active/);
    const other = (
      await db.query(
        "insert into public.care_circles (name, time_zone, created_by) values ('Other circle (test)', 'UTC', $1) returning id",
        [h.people.owner.userId],
      )
    ).rows[0].id;
    try {
      await expect(
        as(
          "owner",
          "insert into public.task_definitions (circle_id, template_id, name, time_group, source_type) values ($1, $2, 'x', 'morning', 'caregiver')",
          [other, ids.template],
        ),
      ).rejects.toThrow(/same care circle/);
    } finally {
      await db.query("delete from public.care_circles where id = $1", [other]);
    }
  });
});

describe("who reads, and no writes from the API yet (matrix 1.6)", () => {
  const TABLES = [
    "routine_templates",
    "task_definitions",
    "task_entries",
    "medication_administrations",
  ];

  it("every active member reads the circle's tasks; outsiders and signed-out visitors read nothing", async () => {
    for (const persona of [
      "owner",
      "familyCaregiver",
      "professionalHelper",
    ] as Persona[]) {
      for (const t of TABLES) {
        const { data, error } = await h.people[persona].client
          .from(t)
          .select("id")
          .eq("circle_id", circle.circleId);
        expect(error, `${persona} ${t}`).toBeNull();
        expect(data!.length, `${persona} ${t}`).toBeGreaterThan(0);
      }
    }
    for (const persona of ["nonMember", "removedMember"] as Persona[]) {
      for (const t of TABLES) {
        const { data } = await h.people[persona].client.from(t).select("id");
        expect(data, `${persona} ${t}`).toEqual([]);
      }
    }
    for (const t of TABLES) {
      const { data } = await anonClient(h.stack).from(t).select("id");
      expect(data ?? [], `anon ${t}`).toEqual([]);
    }
  });

  it("nobody can insert or update directly through the API (task 2.2 adds the writer functions)", async () => {
    const owner = h.people.owner.client;
    const ins = await owner.from("task_entries").insert({
      circle_id: circle.circleId,
      task_definition_id: ids.morningWalk,
      entry_date: "2026-11-26",
      client_id: randomUUID(),
      status: "completed",
    });
    expect(ins.error).not.toBeNull();
    const upd = await owner
      .from("routine_templates")
      .update({ name: "x" })
      .eq("id", ids.template)
      .select("id");
    expect(upd.data ?? []).toEqual([]);
  });

  it("an edit keeps the previous value readable by members (R4.11, history)", async () => {
    const id = await entry("familyCaregiver", { status: "postponed" });
    await as(
      "owner",
      "update public.task_entries set status = 'completed', version = 1 where id = $1",
      [id],
    );
    const { data } = await h.people.professionalHelper.client
      .from("record_versions")
      .select("data")
      .eq("table_name", "task_entries")
      .eq("record_id", id);
    expect(data).toHaveLength(1);
    expect((data![0].data as { status: string }).status).toBe("postponed");
  });
});
