/**
 * Task 2.2: the task entry service (R4.11, R4.14, E-4, E-5). Calls the database functions
 * through the real API as each persona, the same way POST /api/tasks/entries does.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  createHarness,
  seedCircle,
  type Harness,
  type Persona,
  type SeededCircle,
} from "./harness";

let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
let template: { id: string; version: number };
const task: Record<string, string> = {};

const rpc = (persona: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[persona].client.rpc(fn, args);

const entryArgs = (over: Record<string, unknown> = {}) => ({
  p_circle_id: circle.circleId,
  p_client_id: randomUUID(),
  p_expected_version: null,
  p_task_definition_id: task.walk,
  p_entry_date: "2026-11-26",
  p_status: "completed",
  p_support_level: "verbal_cue_or_reassurance",
  ...over,
});

const count = async (sql: string, params: unknown[]) =>
  Number((await db.query(sql, params)).rows[0].count);

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  const { data, error } = await rpc("owner", "save_routine_template", {
    p_circle_id: circle.circleId,
    p_template_id: null,
    p_expected_version: null,
    p_name: "Daily routine",
    p_is_active: true,
    p_tasks: [
      { name: "Short walk", time_group: "morning", category: "activity" },
      {
        name: "Morning medicines",
        time_group: "morning",
        is_medication_related: true,
      },
      { name: "Lunch", time_group: "afternoon", category: "meal" },
    ],
  });
  if (error) throw new Error(error.message);
  template = data;
  const { rows } = await db.query(
    "select id, name from public.task_definitions where template_id = $1",
    [template.id],
  );
  for (const r of rows)
    task[
      { "Short walk": "walk", "Morning medicines": "meds", Lunch: "lunch" }[
        r.name as string
      ]!
    ] = r.id;
}, 30_000);

afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("retries never make a duplicate (E-4, property P)", () => {
  it("repeating the same write 10 times leaves one row (done-when)", async () => {
    const args = entryArgs();
    const results = [];
    for (let i = 0; i < 10; i++)
      results.push(await rpc("familyCaregiver", "save_task_entry", args));
    for (const r of results) expect(r.error).toBeNull();
    expect(new Set(results.map((r) => r.data.id)).size).toBe(1);
    expect(
      await count(
        "select count(*) from public.task_entries where client_id = $1",
        [args.p_client_id],
      ),
    ).toBe(1);
    // A retry changes nothing: still version 1.
    expect(results.at(-1)!.data.version).toBe(1);
  });

  it("10 copies sent at the same time also leave one row", async () => {
    const args = entryArgs({ p_status: "offered", p_support_level: null });
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        rpc("familyCaregiver", "save_task_entry", args),
      ),
    );
    for (const r of results) expect(r.error).toBeNull();
    expect(new Set(results.map((r) => r.data.id)).size).toBe(1);
    expect(
      await count(
        "select count(*) from public.task_entries where client_id = $1",
        [args.p_client_id],
      ),
    ).toBe(1);
  });
});

describe("two edits never overwrite each other silently (E-5)", () => {
  it("of two edits with the same version exactly one succeeds (done-when)", async () => {
    const args = entryArgs({ p_status: "postponed", p_support_level: null });
    await rpc("familyCaregiver", "save_task_entry", args);
    const [a, b] = await Promise.all([
      rpc("familyCaregiver", "save_task_entry", {
        ...args,
        p_expected_version: 1,
        p_status: "completed",
      }),
      rpc("owner", "save_task_entry", {
        ...args,
        p_expected_version: 1,
        p_status: "declined",
      }),
    ]);
    const ok = [a, b].filter((r) => !r.error);
    const refused = [a, b].filter((r) => r.error);
    expect(ok).toHaveLength(1);
    expect(refused).toHaveLength(1);
    expect(refused[0].error!.hint).toBe("version_conflict");
    expect(ok[0].data.version).toBe(2);
  });

  it("an edit keeps the earlier version in history with editor and time (R4.11)", async () => {
    const args = entryArgs({ p_status: "postponed", p_support_level: null });
    const { data } = await rpc("familyCaregiver", "save_task_entry", args);
    await rpc("owner", "save_task_entry", {
      ...args,
      p_expected_version: 1,
      p_status: "completed",
    });
    const { rows } = await db.query(
      "select data ->> 'status' as status, changed_by from public.record_versions where table_name = 'task_entries' and record_id = $1",
      [data.id],
    );
    expect(rows).toEqual([
      { status: "postponed", changed_by: h.people.owner.userId },
    ]);
  });

  it("an entry stays with its task and day", async () => {
    const args = entryArgs();
    await rpc("familyCaregiver", "save_task_entry", args);
    const { error } = await rpc("familyCaregiver", "save_task_entry", {
      ...args,
      p_expected_version: 1,
      p_task_definition_id: task.lunch,
    });
    expect(error?.hint).toBe("entry_task_fixed");
  });

  it("the 2.1 rules still hold: no support level on a declined task", async () => {
    const { error } = await rpc(
      "familyCaregiver",
      "save_task_entry",
      entryArgs({ p_status: "declined" }),
    );
    expect(error?.message).toMatch(/task_entries_support_level_only_when_done/);
  });
});

describe("who may write (matrix 1.6)", () => {
  it("a helper records entries and edits only their own", async () => {
    const mine = entryArgs({ p_status: "offered", p_support_level: null });
    expect(
      (await rpc("professionalHelper", "save_task_entry", mine)).error,
    ).toBeNull();
    expect(
      (
        await rpc("professionalHelper", "save_task_entry", {
          ...mine,
          p_expected_version: 1,
          p_status: "postponed",
        })
      ).error,
    ).toBeNull();
    const theirs = entryArgs({ p_status: "offered", p_support_level: null });
    await rpc("familyCaregiver", "save_task_entry", theirs);
    const edit = await rpc("professionalHelper", "save_task_entry", {
      ...theirs,
      p_expected_version: 1,
      p_status: "postponed",
    });
    expect(edit.error?.message).toBe("You don't have access.");
    // A family caregiver may edit the helper's entry.
    expect(
      (
        await rpc("familyCaregiver", "save_task_entry", {
          ...mine,
          p_expected_version: 2,
          p_status: "completed",
        })
      ).error,
    ).toBeNull();
  });

  it("a task from another circle looks the same as a missing one", async () => {
    const other = await rpc(
      "familyCaregiver",
      "save_task_entry",
      entryArgs({ p_task_definition_id: randomUUID() }),
    );
    expect(other.error?.message).toBe("You don't have access.");
  });
});

describe("medication entries (R4.12, R2.8)", () => {
  it("a verified dose writes one audit entry, and retries of it write no more", async () => {
    const args = entryArgs({
      p_task_definition_id: task.meds,
      p_support_level: null,
      p_med_entry_type: "administration_verified",
    });
    for (let i = 0; i < 5; i++)
      expect(
        (await rpc("familyCaregiver", "save_task_entry", args)).error,
      ).toBeNull();
    const { rows } = await db.query(
      "select id from public.task_entries where client_id = $1",
      [args.p_client_id],
    );
    expect(
      await count(
        "select count(*) from public.audit_log where action = 'medication_administration_verified' and record_id = $1",
        [rows[0].id],
      ),
    ).toBe(1);
  });

  it("a helper without the grant cannot record a verified dose", async () => {
    const { error } = await rpc(
      "professionalHelper",
      "save_task_entry",
      entryArgs({
        p_task_definition_id: task.meds,
        p_support_level: null,
        p_med_entry_type: "administration_verified",
      }),
    );
    expect(error?.hint).toBe("cannot_verify_medication");
  });
});

describe("verified doses, after Suchith's review of #45 (R4.12, S-4)", () => {
  const med = (over: Record<string, unknown> = {}) =>
    entryArgs({
      p_task_definition_id: task.meds,
      p_support_level: null,
      ...over,
    });

  it("a verified dose cannot sit on a declined, postponed or not-attempted task", async () => {
    for (const status of [
      "declined",
      "postponed",
      "not_attempted",
      "offered",
      "needs_follow_up",
    ]) {
      const { error } = await rpc(
        "familyCaregiver",
        "save_task_entry",
        med({ p_status: status, p_med_entry_type: "administration_verified" }),
      );
      expect(error?.hint, status).toBe("verified_needs_completed");
    }
    // Nor can an edit change a verified dose's status to declined.
    const args = med({
      p_status: "completed",
      p_med_entry_type: "administration_verified",
    });
    await rpc("familyCaregiver", "save_task_entry", args);
    const edit = await rpc("familyCaregiver", "save_task_entry", {
      ...args,
      p_expected_version: 1,
      p_status: "declined",
    });
    expect(edit.error?.hint).toBe("verified_needs_completed");
  });

  it("the CHECK stays as the last line of defence behind the trigger's clear hint", async () => {
    const { rows } = await db.query(
      "select 1 from pg_constraint where conname = 'task_entries_verified_only_when_completed' and conrelid = 'public.task_entries'::regclass",
    );
    expect(rows).toHaveLength(1);
  });
  it("removing a verification needs the verify permission and writes its own audit entry", async () => {
    // A helper records a reminder; the family caregiver verifies it; the owner takes it back.
    const args = med({
      p_status: "completed",
      p_med_entry_type: "administration_verified",
    });
    const { data } = await rpc("familyCaregiver", "save_task_entry", args);
    const removed = await rpc("owner", "save_task_entry", {
      ...args,
      p_expected_version: 1,
      p_med_entry_type: "scheduled_reminder",
    });
    expect(removed.error).toBeNull();
    expect(
      await count(
        "select count(*) from public.audit_log where action = 'medication_verification_removed' and record_id = $1",
        [data.id],
      ),
    ).toBe(1);
    // The view no longer counts it.
    expect(
      await count(
        "select count(*) from public.medication_administrations where id = $1",
        [data.id],
      ),
    ).toBe(0);
  });

  it("a helper without the grant cannot remove a verification either", async () => {
    const args = med({
      p_status: "completed",
      p_med_entry_type: "administration_verified",
    });
    await rpc("familyCaregiver", "save_task_entry", args);
    // Make the helper the author, so only the verify rule stands in the way. The provenance
    // trigger never lets an author change, so this one setup step pauses triggers.
    await db.query("begin");
    await db.query("set local session_replication_role = replica");
    await db.query(
      "update public.task_entries set created_by = $2 where client_id = $1",
      [args.p_client_id, h.people.professionalHelper.userId],
    );
    await db.query("commit");
    const { error } = await rpc("professionalHelper", "save_task_entry", {
      ...args,
      p_expected_version: 1,
      p_med_entry_type: null,
    });
    expect(error?.hint).toBe("cannot_verify_medication");
  });
});

describe("other review points on #45", () => {
  it("an edit of an entry that does not exist looks like a missing record", async () => {
    const { error } = await rpc(
      "familyCaregiver",
      "save_task_entry",
      entryArgs({ p_expected_version: 1 }),
    );
    expect(error?.message).toBe("You don't have access.");
  });

  it("a new entry needs a task that is on the plan for that day", async () => {
    const [{ id }] = (
      await db.query(
        "insert into public.task_definitions (circle_id, name, time_group, valid_from, valid_to, origin, source_type, created_by, updated_by) values ($1, 'Clinic visit', 'morning', '2026-12-01', '2026-12-01', 'clinician_recommendation', 'caregiver', $2, $2) returning id",
        [circle.circleId, h.people.owner.userId],
      )
    ).rows;
    const before = await rpc(
      "familyCaregiver",
      "save_task_entry",
      entryArgs({ p_task_definition_id: id, p_entry_date: "2026-11-30" }),
    );
    expect(before.error?.hint).toBe("task_not_active");
    const onTheDay = await rpc(
      "familyCaregiver",
      "save_task_entry",
      entryArgs({ p_task_definition_id: id, p_entry_date: "2026-12-01" }),
    );
    expect(onTheDay.error).toBeNull();
    // Lunch was switched off by the routine save above, if that ran first; check an off task directly.
    await db.query(
      "update public.task_definitions set is_active = false where id = $1",
      [id],
    );
    const off = await rpc(
      "familyCaregiver",
      "save_task_entry",
      entryArgs({ p_task_definition_id: id, p_entry_date: "2026-12-01" }),
    );
    expect(off.error?.hint).toBe("task_not_active");
  });

  it("a routine save without an active flag keeps the current state", async () => {
    const { data } = await rpc("owner", "save_routine_template", {
      p_circle_id: circle.circleId,
      p_template_id: template.id,
      p_expected_version: template.version,
      p_name: "Daily routine",
      p_is_active: null,
      p_tasks: [
        { id: task.walk, name: "Short walk", time_group: "morning" },
        {
          id: task.meds,
          name: "Morning medicines",
          time_group: "morning",
          is_medication_related: true,
        },
      ],
    });
    template = data;
    const { rows } = await db.query(
      "select is_active from public.routine_templates where id = $1",
      [template.id],
    );
    expect(rows).toEqual([{ is_active: true }]);
  });
});

describe("a medication task never has a due time (S-4, review on #53)", () => {
  it("the routine save refuses a time on a medication task, with a clear hint", async () => {
    const { data, error } = await rpc("owner", "save_routine_template", {
      p_circle_id: circle.circleId,
      p_template_id: null,
      p_expected_version: null,
      p_name: "With a time",
      p_is_active: false,
      p_tasks: [
        {
          name: "Evening medication reminder",
          time_group: "evening",
          due_time: "20:00",
          is_medication_related: true,
        },
      ],
    });
    expect(data).toBeNull();
    expect(error?.hint).toBe("medication_time_not_allowed");
  });
  // Its own routine, so these tests depend on no other fixture (review on #68).
  const saveOwn = (
    tasks: Record<string, unknown>[],
    id: string | null = null,
    version: number | null = null,
  ) =>
    rpc("owner", "save_routine_template", {
      p_circle_id: circle.circleId,
      p_template_id: id,
      p_expected_version: version,
      p_name: "Medication time checks",
      p_is_active: false,
      p_tasks: tasks,
    });
  it("the message says how to fix it", async () => {
    const { error } = await saveOwn([
      {
        name: "Pills",
        time_group: "morning",
        due_time: "08:00",
        is_medication_related: true,
      },
    ]);
    expect(error?.message).toBe(
      "A medication reminder has no set time. Remove the time, or leave this task as not medication.",
    );
  });
  it("a medication task with no time saves; a task with a time saves when it is not medication", async () => {
    const { data, error } = await saveOwn([
      {
        name: "Morning medication reminder",
        time_group: "morning",
        is_medication_related: true,
      },
      {
        name: "Breakfast",
        time_group: "morning",
        due_time: "08:00",
        category: "meal",
      },
    ]);
    expect(error).toBeNull();
    const { rows } = await db.query(
      "select name, due_time, is_medication_related from public.task_definitions where template_id = $1 order by sort_order",
      [(data as { id: string }).id],
    );
    expect(rows).toEqual([
      {
        name: "Morning medication reminder",
        due_time: null,
        is_medication_related: true,
      },
      { name: "Breakfast", due_time: "08:00:00", is_medication_related: false },
    ]);
  });
  it("marking a timed task as medication is refused; removing the time first works", async () => {
    const first = (await saveOwn([
      { name: "Evening reminder", time_group: "evening", due_time: "20:00" },
    ])) as { data: { id: string; version: number } };
    const id = first.data.id;
    const { rows: t } = await db.query(
      "select id from public.task_definitions where template_id = $1",
      [id],
    );
    const toggle = await saveOwn(
      [
        {
          id: t[0].id,
          name: "Evening reminder",
          time_group: "evening",
          due_time: "20:00",
          is_medication_related: true,
        },
      ],
      id,
      first.data.version,
    );
    expect(toggle.error?.hint).toBe("medication_time_not_allowed");
    const fixed = await saveOwn(
      [
        {
          id: t[0].id,
          name: "Evening reminder",
          time_group: "evening",
          is_medication_related: true,
        },
      ],
      id,
      first.data.version,
    );
    expect(fixed.error).toBeNull();
    const { rows } = await db.query(
      "select due_time, is_medication_related from public.task_definitions where id = $1",
      [t[0].id],
    );
    expect(rows[0]).toEqual({ due_time: null, is_medication_related: true });
  });
  it("the table refuses it for any writer, and the CHECK holds even without the trigger", async () => {
    const insert = () =>
      db.query(
        "insert into public.task_definitions (circle_id, template_id, name, time_group, due_time, is_medication_related, source_type, created_by, updated_by) values ($1, $2, 'x', 'morning', '08:00', true, 'caregiver', $3, $3)",
        [circle.circleId, template.id, h.people.owner.userId],
      );
    await expect(insert()).rejects.toThrow(/no set time/);
    // Triggers off for this one transaction: the NOT VALID CHECK still checks new rows.
    await db.query("begin");
    try {
      await db.query("set local session_replication_role = replica");
      await expect(insert()).rejects.toThrow(
        /task_definitions_no_medication_time/,
      );
    } finally {
      await db.query("rollback");
    }
  });
  it("task entries on a medication task are unaffected", async () => {
    // The fixture's active routine has a medication task with no time.
    const { rows: t } = await db.query(
      "select id, due_time from public.task_definitions where template_id = $1 and is_medication_related and is_active",
      [template.id],
    );
    expect(t.length).toBeGreaterThan(0);
    expect(t[0].due_time).toBeNull();
    const entry = await rpc("familyCaregiver", "save_task_entry", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_task_definition_id: t[0].id,
      p_entry_date: new Date().toISOString().slice(0, 10),
      p_status: "offered",
      p_support_level: null,
    });
    expect(entry.error).toBeNull();
  });
});
describe("routine template: explicit save (R4.14)", () => {
  const save = (persona: Persona, over: Record<string, unknown>) =>
    rpc(persona, "save_routine_template", {
      p_circle_id: circle.circleId,
      p_template_id: template.id,
      p_name: "Daily routine",
      p_is_active: true,
      ...over,
    });

  it("each save bumps the version and writes one audit entry, even when only the tasks change", async () => {
    const before = await count(
      "select count(*) from public.audit_log where action = 'routine_template_saved' and record_id = $1",
      [template.id],
    );
    const tasks = [
      { id: task.walk, name: "Short walk", time_group: "morning" },
      {
        id: task.meds,
        name: "Morning medicines",
        time_group: "morning",
        is_medication_related: true,
      },
    ];
    // Only the owner saves the routine (proposed R4.19, task 2.13). A member with "Can edit the
    // plan" sends a request instead, tested in plan-task-requests.test.ts.
    const { data, error } = await save("owner", {
      p_expected_version: template.version,
      p_tasks: tasks,
    });
    expect(error).toBeNull();
    expect(data.version).toBe(template.version + 1);
    template = data;
    expect(
      await count(
        "select count(*) from public.audit_log where action = 'routine_template_saved' and record_id = $1",
        [template.id],
      ),
    ).toBe(before + 1);
    // Lunch was left out: switched off, not deleted, so its entries keep their task.
    const { rows } = await db.query(
      "select is_active from public.task_definitions where id = $1",
      [task.lunch],
    );
    expect(rows).toEqual([{ is_active: false }]);
  });

  it("a save based on an old version is refused", async () => {
    const { error } = await save("owner", {
      p_expected_version: template.version - 1,
      p_tasks: [],
    });
    expect(error?.hint).toBe("version_conflict");
  });

  it("helpers and outsiders cannot save a routine", async () => {
    for (const persona of [
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      const { error } = await save(persona, {
        p_expected_version: template.version,
        p_tasks: [],
      });
      expect(error?.message, persona).toBe("You don't have access.");
    }
  });

  it("activating a new routine switches the old one off", async () => {
    const { data, error } = await rpc("owner", "save_routine_template", {
      p_circle_id: circle.circleId,
      p_template_id: null,
      p_expected_version: null,
      p_name: "Weekend routine",
      p_is_active: true,
      p_tasks: [{ name: "Long walk", time_group: "afternoon" }],
    });
    expect(error).toBeNull();
    const { rows } = await db.query(
      "select id from public.routine_templates where circle_id = $1 and is_active",
      [circle.circleId],
    );
    expect(rows).toEqual([{ id: data.id }]);
    // A new routine writes exactly one entry.
    expect(
      await count(
        "select count(*) from public.audit_log where action = 'routine_template_saved' and record_id = $1",
        [data.id],
      ),
    ).toBe(1);
  });
});
describe("the kind of dose concern is saved (task 2.10, R4.13)", () => {
  const medArgs = (over: Record<string, unknown> = {}) =>
    entryArgs({
      p_task_definition_id: task.meds,
      p_status: "offered",
      p_support_level: null,
      ...over,
    });
  const stored = async (clientId: string) =>
    (
      await db.query(
        "select medication_concern, medication_concern_kind from public.task_entries where client_id = $1",
        [clientId],
      )
    ).rows[0];
  it("each of the three kinds is saved and read back", async () => {
    for (const kind of ["unsure", "missed", "double"]) {
      const clientId = randomUUID();
      const r = await rpc(
        "familyCaregiver",
        "save_task_entry",
        medArgs({
          p_client_id: clientId,
          p_medication_concern: true,
          p_medication_concern_kind: kind,
        }),
      );
      expect(r.error).toBeNull();
      expect(await stored(clientId)).toEqual({
        medication_concern: true,
        medication_concern_kind: kind,
      });
    }
  });
  it("a concern sent without a kind is saved as unsure", async () => {
    const clientId = randomUUID();
    const r = await rpc(
      "familyCaregiver",
      "save_task_entry",
      medArgs({ p_client_id: clientId, p_medication_concern: true }),
    );
    expect(r.error).toBeNull();
    expect((await stored(clientId)).medication_concern_kind).toBe("unsure");
  });
  it("a kind sent without a concern is dropped, and an edit that clears the concern clears the kind", async () => {
    const clientId = randomUUID();
    const first = await rpc(
      "familyCaregiver",
      "save_task_entry",
      medArgs({
        p_client_id: clientId,
        p_medication_concern: false,
        p_medication_concern_kind: "missed",
      }),
    );
    expect(first.error).toBeNull();
    expect(await stored(clientId)).toEqual({
      medication_concern: false,
      medication_concern_kind: null,
    });
    const set = await rpc(
      "familyCaregiver",
      "save_task_entry",
      medArgs({
        p_client_id: clientId,
        p_expected_version: first.data.version,
        p_medication_concern: true,
        p_medication_concern_kind: "double",
      }),
    );
    expect(set.error).toBeNull();
    expect((await stored(clientId)).medication_concern_kind).toBe("double");
    const cleared = await rpc(
      "familyCaregiver",
      "save_task_entry",
      medArgs({
        p_client_id: clientId,
        p_expected_version: set.data.version,
        p_medication_concern: false,
      }),
    );
    expect(cleared.error).toBeNull();
    expect(await stored(clientId)).toEqual({
      medication_concern: false,
      medication_concern_kind: null,
    });
  });
  it("a dose-concern entry is never a verified dose, for any kind (R4.13, S-4)", async () => {
    for (const kind of ["unsure", "missed", "double"]) {
      // The way the screen saves it: no entry type, so nothing is marked as given.
      const clientId = randomUUID();
      const saved = await rpc(
        "owner",
        "save_task_entry",
        medArgs({
          p_client_id: clientId,
          p_medication_concern: true,
          p_medication_concern_kind: kind,
        }),
      );
      expect(saved.error, kind).toBeNull();
      const row = (
        await db.query(
          "select id, med_entry_type from public.task_entries where client_id = $1",
          [clientId],
        )
      ).rows[0];
      expect(row.med_entry_type, kind).toBeNull();
      expect(
        await count(
          "select count(*) from public.medication_administrations where id = $1",
          [row.id],
        ),
        kind,
      ).toBe(0);
      // Sending a verified dose with the concern, even as the owner and "completed", is refused.
      const both = await rpc(
        "owner",
        "save_task_entry",
        medArgs({
          p_status: "completed",
          p_med_entry_type: "administration_verified",
          p_medication_concern: true,
          p_medication_concern_kind: kind,
        }),
      );
      expect(both.error?.hint, kind).toBe("dose_concern_not_verified");
      // Nor can an edit add the concern to a verified dose, or verify an entry with a concern.
      const verified = medArgs({
        p_status: "completed",
        p_med_entry_type: "administration_verified",
      });
      const first = await rpc("owner", "save_task_entry", verified);
      expect(first.error, kind).toBeNull();
      const addConcern = await rpc("owner", "save_task_entry", {
        ...verified,
        p_expected_version: first.data.version,
        p_medication_concern: true,
        p_medication_concern_kind: kind,
      });
      expect(addConcern.error?.hint, kind).toBe("dose_concern_not_verified");
      const concernFirst = medArgs({
        p_status: "completed",
        p_medication_concern: true,
        p_medication_concern_kind: kind,
      });
      const c = await rpc("owner", "save_task_entry", concernFirst);
      expect(c.error, kind).toBeNull();
      const verify = await rpc("owner", "save_task_entry", {
        ...concernFirst,
        p_expected_version: c.data.version,
        p_med_entry_type: "administration_verified",
      });
      expect(verify.error?.hint, kind).toBe("dose_concern_not_verified");
    }
    // A direct write is refused the same way.
    const clientId = randomUUID();
    await rpc(
      "owner",
      "save_task_entry",
      medArgs({
        p_client_id: clientId,
        p_medication_concern: true,
        p_medication_concern_kind: "missed",
        p_status: "completed",
      }),
    );
    await expect(
      db.query(
        "update public.task_entries set med_entry_type = 'administration_verified' where client_id = $1 and circle_id = $2",
        [clientId, circle.circleId],
      ),
    ).rejects.toMatchObject({ hint: "dose_concern_not_verified" });
  });
  it("any other kind is refused with a hint", async () => {
    const r = await rpc(
      "familyCaregiver",
      "save_task_entry",
      medArgs({
        p_medication_concern: true,
        p_medication_concern_kind: "take_extra",
      }),
    );
    expect(r.error?.hint).toBe("dose_concern_kind_invalid");
  });
  it("an older row (a concern saved before the kind existed) still passes the table rule", async () => {
    const clientId = randomUUID();
    const saved = await rpc(
      "familyCaregiver",
      "save_task_entry",
      medArgs({ p_client_id: clientId, p_medication_concern: true }),
    );
    expect(saved.error).toBeNull();
    // What a row written before the column existed looks like: a concern, and no kind.
    await db.query(
      "update public.task_entries set medication_concern_kind = null where client_id = $1 and circle_id = $2",
      [clientId, circle.circleId],
    );
    expect(await stored(clientId)).toEqual({
      medication_concern: true,
      medication_concern_kind: null,
    });
  });
  it("a professional helper saves a kind on their own entry, and cannot change another person's", async () => {
    const own = randomUUID();
    const mine = await rpc(
      "professionalHelper",
      "save_task_entry",
      medArgs({
        p_client_id: own,
        p_medication_concern: true,
        p_medication_concern_kind: "double",
      }),
    );
    expect(mine.error).toBeNull();
    expect(await stored(own)).toEqual({
      medication_concern: true,
      medication_concern_kind: "double",
    });
    const theirs = randomUUID();
    const family = await rpc(
      "familyCaregiver",
      "save_task_entry",
      medArgs({
        p_client_id: theirs,
        p_medication_concern: true,
        p_medication_concern_kind: "unsure",
      }),
    );
    expect(family.error).toBeNull();
    const edit = await rpc(
      "professionalHelper",
      "save_task_entry",
      medArgs({
        p_client_id: theirs,
        p_expected_version: family.data.version,
        p_medication_concern: true,
        p_medication_concern_kind: "missed",
      }),
    );
    expect(edit.error?.message).toBe("You don't have access.");
    expect((await stored(theirs)).medication_concern_kind).toBe("unsure");
  });
  it("the table refuses a kind without a concern, even for a direct write", async () => {
    // Its own entry with a concern, so the direct write always has a row to try (review on #129:
    // picking "the first row with a concern" matched nothing when no earlier test had made one).
    const clientId = randomUUID();
    const saved = await rpc(
      "familyCaregiver",
      "save_task_entry",
      medArgs({
        p_client_id: clientId,
        p_medication_concern: true,
        p_medication_concern_kind: "missed",
      }),
    );
    expect(saved.error).toBeNull();
    const { rows } = await db.query(
      "select id from public.task_entries where client_id = $1 and circle_id = $2",
      [clientId, circle.circleId],
    );
    expect(rows).toHaveLength(1);
    await expect(
      db.query(
        "update public.task_entries set medication_concern = false, medication_concern_kind = 'missed' where id = $1",
        [rows[0].id],
      ),
    ).rejects.toThrow(/task_entries_concern_kind_check/);
    // Refused, so the entry is unchanged.
    expect(await stored(clientId)).toEqual({
      medication_concern: true,
      medication_concern_kind: "missed",
    });
  });
});
