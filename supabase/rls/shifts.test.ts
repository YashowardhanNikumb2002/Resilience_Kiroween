/**
 * Task 3.6 (database half): shifts, assignments, coverage and the start panel (R5.1 to R5.3).
 * Functions run through the real API as each persona. Task rows go in through the database
 * connection, acting as a named person, because this branch is cut from main before 2.2.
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
const ids: Record<string, string> = {};

const rpc = (persona: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[persona].client.rpc(fn, args);

async function as(persona: Persona, sql: string, params: unknown[] = []) {
  await db.query("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: h.people[persona].userId, role: "authenticated" }),
    ]);
    const { rows } = await db.query(sql, params);
    await db.query("commit");
    return rows;
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

const shiftArgs = (over: Record<string, unknown>) => ({
  p_circle_id: circle.circleId,
  p_shift_id: null,
  p_expected_version: null,
  p_shift_date: "2026-11-25",
  p_starts_at: "2026-11-25T14:00:00Z",
  p_ends_at: "2026-11-25T22:00:00Z",
  p_label: "Day",
  p_caregiver_ids: [h.people.familyCaregiver.userId],
  ...over,
});

async function task(name: string, medication = false) {
  const [{ id }] = await as(
    "owner",
    "insert into public.task_definitions (circle_id, template_id, name, time_group, is_medication_related, source_type) values ($1, $2, $3, 'morning', $4, 'caregiver') returning id",
    [circle.circleId, ids.template, name, medication],
  );
  return id as string;
}

async function entry(
  persona: Persona,
  taskId: string,
  status: string,
  shiftId: string | null,
  opts: { flag?: boolean; date?: string } = {},
) {
  await as(
    persona,
    "insert into public.task_entries (circle_id, task_definition_id, entry_date, shift_id, client_id, status, follow_up_flag, source_type) values ($1, $2, $6, $3, $4, $5, $7, 'caregiver')",
    [
      circle.circleId,
      taskId,
      shiftId,
      randomUUID(),
      status,
      opts.date ?? "2026-11-25",
      opts.flag ?? false,
    ],
  );
}
beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  const c = circle.circleId;
  [{ id: ids.template }] = await as(
    "owner",
    "insert into public.routine_templates (circle_id, name, is_active, source_type) values ($1, 'Daily', true, 'caregiver') returning id",
    [c],
  );
  ids.walk = await task("Short walk");
  ids.bath = await task("Bath");
  ids.meds = await task("Morning medicines", true);
  ids.lunch = await task("Lunch");

  // Yesterday: Sam's shift. Today: the helper's shift.
  const y = await rpc("owner", "save_shift", shiftArgs({}));
  if (y.error) throw new Error(y.error.message);
  ids.yesterday = y.data.id;
  const t = await rpc(
    "owner",
    "save_shift",
    shiftArgs({
      p_shift_date: "2026-11-26",
      p_starts_at: "2026-11-26T14:00:00Z",
      p_ends_at: "2026-11-26T22:00:00Z",
      p_caregiver_ids: [h.people.professionalHelper.userId],
    }),
  );
  if (t.error) throw new Error(t.error.message);
  ids.today = t.data.id;
  // start_shift() opens two hours before a shift and closes when it ends, so today's shift is
  // moved to run now. Its date stays 2026-11-26 for the panel's date rules.
  await db.query(
    "update public.shifts set starts_at = now() - interval '1 hour', ends_at = now() + interval '7 hours' where id = $1",
    [ids.today],
  );

  await entry("familyCaregiver", ids.walk, "postponed", ids.yesterday);
  await entry("familyCaregiver", ids.bath, "declined", ids.yesterday);
  await entry("familyCaregiver", ids.meds, "not_attempted", ids.yesterday);
  await entry("familyCaregiver", ids.lunch, "completed", ids.yesterday);

  // A profile with one helper-visible field and one hidden "Known context" field.
  await rpc("owner", "save_person_profile", {
    p_circle_id: c,
    p_preferred_name: "Hal",
    p_expected_version: null,
  });
  await rpc("owner", "save_profile_field", {
    p_circle_id: c,
    p_group: "daily_support",
    p_field_key: "likes_tea",
    p_value_text: "Tea at 3.",
    p_expected_version: null,
  });
  await rpc("owner", "save_profile_field", {
    p_circle_id: c,
    p_group: "known_context",
    p_field_key: "past_distress",
    p_value_text: "Loud rooms.",
    p_expected_version: null,
  });
}, 30_000);

afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("the start panel (R5.2)", () => {
  it("a caregiver starting a shift sees the previous shift's unfinished items before anything else (done-when)", async () => {
    const start = await rpc("professionalHelper", "start_shift", {
      p_shift_id: ids.today,
    });
    expect(start.error).toBeNull();
    const { data, error } = await rpc(
      "professionalHelper",
      "shift_start_panel",
      { p_shift_id: ids.today },
    );
    expect(error).toBeNull();
    expect(data.previous_shift_id).toBe(ids.yesterday);
    expect(data.sections.map((s: { key: string }) => s.key)).toEqual([
      "carried_over",
      "latest_handoff",
      "follow_ups",
      "profile_updates",
    ]);
    const items = data.sections[0].items as {
      task_name: string;
      kind: string;
      status: string;
    }[];
    // To-dos first, then information. Completed tasks do not carry over.
    expect(items.map((i) => [i.task_name, i.kind])).toEqual([
      ["Short walk", "to_do"],
      ["Morning medicines", "medication_check"],
      ["Bath", "information"],
    ]);
  });

  it("a medication task never carries over as a to-do: it is a medication check (S-4, 3.7)", async () => {
    const { data } = await rpc("familyCaregiver", "shift_start_panel", {
      p_shift_id: ids.today,
    });
    const meds = data.sections[0].items.find(
      (i: { task_name: string }) => i.task_name === "Morning medicines",
    );
    expect(meds.kind).toBe("medication_check");
  });

  it("each section follows the caller's read rules: a helper sees no hidden profile field", async () => {
    const keys = async (p: Persona) => {
      const { data } = await rpc(p, "shift_start_panel", {
        p_shift_id: ids.today,
      });
      return data.sections[3].items
        .map((i: { field_key: string }) => i.field_key)
        .sort();
    };
    expect(await keys("owner")).toEqual(["likes_tea", "past_distress"]);
    expect(await keys("professionalHelper")).toEqual(["likes_tea"]);
  });

  it("outsiders get the same refusal for a real and a missing shift (E-3)", async () => {
    for (const p of ["nonMember", "removedMember"] as Persona[]) {
      for (const id of [ids.today, randomUUID()]) {
        const { error } = await rpc(p, "shift_start_panel", { p_shift_id: id });
        expect(error?.message, p).toBe("You don't have access.");
      }
    }
  });
});

describe("follow-ups, after Suchith's review of #47 (R5.2, S-4)", () => {
  it("a flagged medication task is information, and a flagged completed entry from the previous shift is not lost", async () => {
    await entry("familyCaregiver", ids.meds, "completed", ids.yesterday, {
      flag: true,
    });
    await entry("familyCaregiver", ids.lunch, "completed", ids.yesterday, {
      flag: true,
    });
    const { data } = await rpc("familyCaregiver", "shift_start_panel", {
      p_shift_id: ids.today,
    });
    const follow = data.sections[2].items as {
      task_name: string;
      kind: string;
      task_entry_id: string;
    }[];
    expect(follow.find((i) => i.task_name === "Morning medicines")?.kind).toBe(
      "information",
    );
    expect(follow.find((i) => i.task_name === "Lunch")?.kind).toBe("to_do");
    // Items already in "carried over" are not repeated.
    const carried = data.sections[0].items.map(
      (i: { task_entry_id: string }) => i.task_entry_id,
    );
    for (const i of follow) expect(carried).not.toContain(i.task_entry_id);
  });

  it("a flagged declined entry with no shift, from an older day, is listed as information", async () => {
    await entry("familyCaregiver", ids.bath, "declined", null, {
      flag: true,
      date: "2026-11-20",
    });
    const { data } = await rpc("familyCaregiver", "shift_start_panel", {
      p_shift_id: ids.today,
    });
    const old = (
      data.sections[2].items as {
        task_name: string;
        kind: string;
        entry_date: string;
      }[]
    ).find((i) => i.task_name === "Bath" && i.entry_date === "2026-11-20");
    expect(old?.kind).toBe("information");
  });
  it("only entries up to this shift, and none from this shift itself", async () => {
    await entry("professionalHelper", ids.walk, "offered", ids.today, {
      flag: true,
      date: "2026-11-26",
    });
    await entry("familyCaregiver", ids.walk, "offered", null, {
      flag: true,
      date: "2026-11-30",
    });
    const { data } = await rpc("familyCaregiver", "shift_start_panel", {
      p_shift_id: ids.today,
    });
    const items = data.sections[2].items as {
      entry_date: string;
      task_entry_id: string;
    }[];
    expect(items.map((i) => i.entry_date)).not.toContain("2026-11-30");
    const fromToday = (
      await db.query(
        "select id from public.task_entries where shift_id = $1 and follow_up_flag",
        [ids.today],
      )
    ).rows.map((r) => r.id);
    expect(fromToday).toHaveLength(1);
    for (const i of items) expect(fromToday).not.toContain(i.task_entry_id);
  });
});

describe("shift audit entries and edits after a start (review on #47)", () => {
  it("saving and starting a shift each write one audit entry", async () => {
    const n = async (action: string, id: string) =>
      Number(
        (
          await db.query(
            "select count(*) from public.audit_log where action = $1 and record_id = $2",
            [action, id],
          )
        ).rows[0].count,
      );
    expect(await n("shift_saved", ids.today)).toBe(1);
    expect(await n("shift_started", ids.today)).toBe(1);
  });

  it("the shift_saved entry names who is on the shift and who was taken off, ids only (review on #47)", async () => {
    const s = await rpc(
      "owner",
      "save_shift",
      shiftArgs({
        p_shift_date: "2099-03-01",
        p_starts_at: "2099-03-01T08:00:00Z",
        p_ends_at: "2099-03-01T16:00:00Z",
        p_caregiver_ids: [
          h.people.familyCaregiver.userId,
          h.people.professionalHelper.userId,
        ],
      }),
    );
    await rpc(
      "owner",
      "save_shift",
      shiftArgs({
        p_shift_id: s.data.id,
        p_expected_version: 1,
        p_shift_date: "2099-03-01",
        p_starts_at: "2099-03-01T08:00:00Z",
        p_ends_at: "2099-03-01T16:00:00Z",
        p_caregiver_ids: [h.people.familyCaregiver.userId],
      }),
    );
    const { rows } = await db.query(
      "select metadata from public.audit_log where action = 'shift_saved' and record_id = $1 order by id desc limit 1",
      [s.data.id],
    );
    expect(rows[0].metadata.caregiver_ids).toEqual([
      h.people.familyCaregiver.userId,
    ]);
    expect(rows[0].metadata.removed_ids).toEqual([
      h.people.professionalHelper.userId,
    ]);
  });
  it("the caregiver who started a shift stays on it", async () => {
    const current = (
      await db.query("select version from public.shifts where id = $1", [
        ids.today,
      ])
    ).rows[0].version;
    const { error } = await rpc(
      "owner",
      "save_shift",
      shiftArgs({
        p_shift_id: ids.today,
        p_expected_version: current,
        p_shift_date: "2026-11-26",
        p_starts_at: "2026-11-26T14:00:00Z",
        p_ends_at: "2026-11-26T22:00:00Z",
        p_caregiver_ids: [h.people.familyCaregiver.userId],
      }),
    );
    expect(error?.hint).toBe("shift_starter_kept");
  });
});

describe("starting a shift", () => {
  it("starting twice keeps the first start", async () => {
    const first = (
      await db.query(
        "select started_at, started_by from public.shifts where id = $1",
        [ids.today],
      )
    ).rows[0];
    expect(first.started_by).toBe(h.people.professionalHelper.userId);
    await rpc("owner", "start_shift", { p_shift_id: ids.today });
    const again = (
      await db.query(
        "select started_at, started_by from public.shifts where id = $1",
        [ids.today],
      )
    ).rows[0];
    expect(again).toEqual(first);
  });

  it("a shift opens two hours before it begins and closes when it ends (review on #47)", async () => {
    const ended = await rpc("familyCaregiver", "start_shift", {
      p_shift_id: ids.yesterday,
    });
    expect(ended.error?.hint).toBe("shift_ended");
    const later = await rpc(
      "owner",
      "save_shift",
      shiftArgs({
        p_shift_date: "2099-02-01",
        p_starts_at: "2099-02-01T08:00:00Z",
        p_ends_at: "2099-02-01T16:00:00Z",
      }),
    );
    expect(later.error).toBeNull();
    const early = await rpc("familyCaregiver", "start_shift", {
      p_shift_id: later.data.id,
    });
    expect(early.error?.hint).toBe("shift_not_open_yet");
    const soon = await rpc(
      "owner",
      "save_shift",
      shiftArgs({ p_shift_date: "2099-02-02" }),
    );
    await db.query(
      "update public.shifts set starts_at = now() + interval '90 minutes', ends_at = now() + interval '9 hours' where id = $1",
      [soon.data.id],
    );
    const ok = await rpc("familyCaregiver", "start_shift", {
      p_shift_id: soon.data.id,
    });
    expect(ok.error).toBeNull();
  });
  it("an owner who starts a shift they are not on can still edit it (re-review on #47)", async () => {
    const s = await rpc(
      "owner",
      "save_shift",
      shiftArgs({ p_shift_date: "2099-02-03" }),
    );
    await db.query(
      "update public.shifts set starts_at = now() - interval '1 hour', ends_at = now() + interval '7 hours' where id = $1",
      [s.data.id],
    );
    expect(
      (await rpc("owner", "start_shift", { p_shift_id: s.data.id })).error,
    ).toBeNull();
    const { version } = (
      await db.query("select version from public.shifts where id = $1", [
        s.data.id,
      ])
    ).rows[0];
    const edit = await rpc(
      "owner",
      "save_shift",
      shiftArgs({
        p_shift_id: s.data.id,
        p_expected_version: version,
        p_shift_date: "2099-02-03",
        p_caregiver_ids: [h.people.professionalHelper.userId],
      }),
    );
    expect(edit.error).toBeNull();
  });
  it("only an assigned caregiver or the owner starts a shift", async () => {
    const { error } = await rpc("familyCaregiver", "start_shift", {
      p_shift_id: ids.today,
    });
    expect(error?.message).toBe("You don't have access.");
  });
});

describe("who creates and edits shifts (R5.1, matrix 1.6)", () => {
  it("a family caregiver creates a shift only when they are on it, and cannot edit shifts", async () => {
    const other = await rpc(
      "familyCaregiver",
      "save_shift",
      shiftArgs({ p_caregiver_ids: [h.people.professionalHelper.userId] }),
    );
    expect(other.error?.message).toBe("You don't have access.");
    const own = await rpc(
      "familyCaregiver",
      "save_shift",
      shiftArgs({
        p_shift_date: "2026-11-27",
        p_starts_at: "2026-11-27T14:00:00Z",
        p_ends_at: "2026-11-27T22:00:00Z",
      }),
    );
    expect(own.error).toBeNull();
    const edit = await rpc(
      "familyCaregiver",
      "save_shift",
      shiftArgs({
        p_shift_id: own.data.id,
        p_expected_version: 1,
        p_label: "x",
      }),
    );
    expect(edit.error?.message).toBe("You don't have access.");
  });

  it("a helper cannot create shifts, and everyone on a shift must be in the circle", async () => {
    const helper = await rpc(
      "professionalHelper",
      "save_shift",
      shiftArgs({ p_caregiver_ids: [h.people.professionalHelper.userId] }),
    );
    expect(helper.error?.message).toBe("You don't have access.");
    const outsider = await rpc(
      "owner",
      "save_shift",
      shiftArgs({ p_caregiver_ids: [h.people.nonMember.userId] }),
    );
    expect(outsider.error?.hint).toBe("caregiver_not_member");
    const removed = await rpc(
      "owner",
      "save_shift",
      shiftArgs({ p_caregiver_ids: [h.people.removedMember.userId] }),
    );
    expect(removed.error?.hint).toBe("caregiver_not_member");
  });

  it("an edit needs the version it was based on, and changes the caregivers", async () => {
    const s = await rpc(
      "owner",
      "save_shift",
      shiftArgs({
        p_shift_date: "2026-11-28",
        p_starts_at: "2026-11-28T14:00:00Z",
        p_ends_at: "2026-11-28T22:00:00Z",
      }),
    );
    const stale = await rpc(
      "owner",
      "save_shift",
      shiftArgs({ p_shift_id: s.data.id, p_expected_version: 2 }),
    );
    expect(stale.error?.hint).toBe("version_conflict");
    const ok = await rpc(
      "owner",
      "save_shift",
      shiftArgs({
        p_shift_id: s.data.id,
        p_expected_version: 1,
        p_caregiver_ids: [h.people.professionalHelper.userId],
      }),
    );
    expect(ok.error).toBeNull();
    const { rows } = await db.query(
      "select user_id from public.shift_assignments where shift_id = $1",
      [s.data.id],
    );
    expect(rows).toEqual([{ user_id: h.people.professionalHelper.userId }]);
  });

  it("a shift ends after it starts", async () => {
    const { error } = await rpc(
      "owner",
      "save_shift",
      shiftArgs({ p_ends_at: "2026-11-25T13:00:00Z" }),
    );
    expect(error?.message).toMatch(/shifts_ends_after_start/);
  });
});

describe("coverage and links", () => {
  it("upcoming coverage lists shifts that have not ended, with their caregivers (R5.1)", async () => {
    const future = await rpc(
      "owner",
      "save_shift",
      shiftArgs({
        p_shift_date: "2099-01-01",
        p_starts_at: "2099-01-01T08:00:00Z",
        p_ends_at: "2099-01-01T16:00:00Z",
      }),
    );
    const { data } = await h.people.professionalHelper.client
      .from("upcoming_coverage_v")
      .select("shift_id, caregiver_ids")
      .eq("circle_id", circle.circleId);
    const ids_ = (data ?? []).map((r) => r.shift_id);
    expect(ids_).toContain(future.data.id);
    expect(ids_).not.toContain(ids.yesterday);
    expect(
      data!.find((r) => r.shift_id === future.data.id)!.caregiver_ids,
    ).toEqual([h.people.familyCaregiver.userId]);
  });

  it("a task entry cannot point at another circle's shift", async () => {
    const other = (
      await db.query(
        "insert into public.care_circles (name, time_zone, created_by) values ('Other circle (test)', 'UTC', $1) returning id",
        [h.people.owner.userId],
      )
    ).rows[0].id;
    try {
      const [{ id: otherShift }] = (
        await db.query(
          "insert into public.shifts (circle_id, shift_date, starts_at, ends_at, source_type, created_by, updated_by) values ($1, '2026-11-25', '2026-11-25T08:00:00Z', '2026-11-25T10:00:00Z', 'caregiver', $2, $2) returning id",
          [other, h.people.owner.userId],
        )
      ).rows;
      await expect(
        entry("familyCaregiver", ids.walk, "offered", otherShift),
      ).rejects.toThrow(/same care circle/);
    } finally {
      await db.query("delete from public.care_circles where id = $1", [other]);
    }
  });
});
