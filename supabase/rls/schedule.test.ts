/**
 * Task 3.11 (database half), OD-44: the schedule. Only the owner picks a shift's tasks. Everyone
 * sees every shift as a time block, but reads the tasks of a shift only when they are on it or the
 * owner switched on "Can see other shifts' tasks". Anyone may send the owner a short note, which
 * changes nothing. Functions run through the real API as each persona. Rows that have no function
 * yet (tasks, the switch from task 1.14, a handoff-added task) go in through the database
 * connection, acting as a named person.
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
let other: SeededCircle;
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
async function must(
  persona: Persona,
  fn: string,
  args: Record<string, unknown>,
) {
  const { data, error } = await rpc(persona, fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as Record<string, string>;
}
const shiftArgs = (over: Record<string, unknown>) => ({
  p_circle_id: circle.circleId,
  p_shift_id: null,
  p_expected_version: null,
  p_shift_date: "2099-05-01",
  p_starts_at: "2099-05-01T08:00:00Z",
  p_ends_at: "2099-05-01T16:00:00Z",
  p_label: "Day",
  p_caregiver_ids: [h.people.familyCaregiver.userId],
  ...over,
});
async function task(circleId: string, name: string, active = true) {
  const [{ id }] = await as(
    "owner",
    "insert into public.task_definitions (circle_id, name, time_group, is_active, source_type) values ($1, $2, 'morning', $3, 'caregiver') returning id",
    [circleId, name, active],
  );
  return id as string;
}
const tasksSeenBy = async (persona: Persona, shiftId: string) => {
  const { data, error } = await h.people[persona].client
    .from("shift_tasks")
    .select("task_definition_id")
    .eq("shift_id", shiftId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.task_definition_id).sort();
};
const auditOf = async (action: string, recordId: string) =>
  (
    await db.query(
      "select metadata from public.audit_log where action = $1 and record_id = $2 order by id desc",
      [action, recordId],
    )
  ).rows;

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  other = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  ids.walk = await task(circle.circleId, "Short walk");
  ids.lunch = await task(circle.circleId, "Lunch");
  ids.bath = await task(circle.circleId, "Bath");
  ids.off = await task(circle.circleId, "Switched off task", false);
  ids.foreign = await task(other.circleId, "Another circle's task");
  // Sam (family caregiver) is on this shift. The helper is on the next one.
  ids.sam = (await must("owner", "save_shift", shiftArgs({}))).id;
  ids.helper = (
    await must(
      "owner",
      "save_shift",
      shiftArgs({
        p_shift_date: "2099-05-02",
        p_starts_at: "2099-05-02T08:00:00Z",
        p_ends_at: "2099-05-02T16:00:00Z",
        p_caregiver_ids: [h.people.professionalHelper.userId],
      }),
    )
  ).id;
  await must("owner", "set_shift_tasks", {
    p_circle_id: circle.circleId,
    p_shift_id: ids.sam,
    p_task_ids: [ids.walk, ids.lunch],
  });
  await must("owner", "set_shift_tasks", {
    p_circle_id: circle.circleId,
    p_shift_id: ids.helper,
    p_task_ids: [ids.bath],
  });
});
afterAll(async () => {
  await db?.end();
  await h?.cleanup();
});

describe("who creates shifts (R19, OD-44)", () => {
  it("only the owner saves a shift; a family caregiver or helper is refused even for their own shift", async () => {
    for (const persona of ["familyCaregiver", "professionalHelper"] as const) {
      const r = await rpc(
        persona,
        "save_shift",
        shiftArgs({ p_caregiver_ids: [h.people[persona].userId] }),
      );
      expect(r.error?.message, persona).toBe("You don't have access.");
    }
  });
});

describe("who reads a shift's tasks (R19.3)", () => {
  it("every member reads every shift as a time block", async () => {
    for (const persona of [
      "owner",
      "familyCaregiver",
      "professionalHelper",
    ] as const) {
      const { data } = await h.people[persona].client
        .from("shift_assignments")
        .select("shift_id")
        .in("shift_id", [ids.sam, ids.helper]);
      expect((data ?? []).length, persona).toBe(2);
      const shifts = await h.people[persona].client
        .from("shifts")
        .select("id")
        .in("id", [ids.sam, ids.helper]);
      expect((shifts.data ?? []).length, persona).toBe(2);
    }
  });
  it("the owner reads the tasks of every shift", async () => {
    expect(await tasksSeenBy("owner", ids.sam)).toEqual(
      [ids.walk, ids.lunch].sort(),
    );
    expect(await tasksSeenBy("owner", ids.helper)).toEqual([ids.bath]);
  });
  it("a caregiver reads the tasks of their own shift and none of another shift", async () => {
    expect(await tasksSeenBy("familyCaregiver", ids.sam)).toEqual(
      [ids.walk, ids.lunch].sort(),
    );
    expect(await tasksSeenBy("familyCaregiver", ids.helper)).toEqual([]);
    expect(await tasksSeenBy("professionalHelper", ids.helper)).toEqual([
      ids.bath,
    ]);
    expect(await tasksSeenBy("professionalHelper", ids.sam)).toEqual([]);
  });
  it("people outside the circle read nothing", async () => {
    expect(await tasksSeenBy("nonMember", ids.sam)).toEqual([]);
    expect(await tasksSeenBy("removedMember", ids.sam)).toEqual([]);
  });
  it("with 'Can see other shifts' tasks' on, a member reads every shift's tasks; switching it off takes it back at once", async () => {
    await db.query(
      "update public.memberships set can_see_other_shifts = true where circle_id = $1 and user_id = $2",
      [circle.circleId, h.people.professionalHelper.userId],
    );
    expect(await tasksSeenBy("professionalHelper", ids.sam)).toEqual(
      [ids.walk, ids.lunch].sort(),
    );
    expect(await tasksSeenBy("professionalHelper", ids.helper)).toEqual([
      ids.bath,
    ]);
    await db.query(
      "update public.memberships set can_see_other_shifts = false where circle_id = $1 and user_id = $2",
      [circle.circleId, h.people.professionalHelper.userId],
    );
    expect(await tasksSeenBy("professionalHelper", ids.sam)).toEqual([]);
  });
  it("the switch is off for everyone by default", async () => {
    const { rows } = await db.query(
      "select count(*)::int as n from public.memberships where circle_id = $1 and can_see_other_shifts",
      [circle.circleId],
    );
    expect(rows[0].n).toBe(0);
  });
  it("a member cannot write a shift's tasks or switch the setting on for themselves", async () => {
    const insert = await h.people.familyCaregiver.client
      .from("shift_tasks")
      .insert({
        circle_id: circle.circleId,
        shift_id: ids.helper,
        task_definition_id: ids.walk,
      });
    expect(insert.error?.code).toBe("42501");
    const flip = await h.people.familyCaregiver.client
      .from("memberships")
      .update({ can_see_other_shifts: true })
      .eq("user_id", h.people.familyCaregiver.userId)
      .select();
    expect(flip.error?.code === "42501" || (flip.data ?? []).length === 0).toBe(
      true,
    );
    const { rows } = await db.query(
      "select can_see_other_shifts from public.memberships where circle_id = $1 and user_id = $2",
      [circle.circleId, h.people.familyCaregiver.userId],
    );
    expect(rows[0].can_see_other_shifts).toBe(false);
  });
});

describe("picking a shift's tasks (set_shift_tasks)", () => {
  it("only the owner picks; everyone else is refused", async () => {
    for (const persona of [
      "familyCaregiver",
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as const) {
      const r = await rpc(persona, "set_shift_tasks", {
        p_circle_id: circle.circleId,
        p_shift_id: ids.sam,
        p_task_ids: [ids.bath],
      });
      expect(r.error?.message, persona).toBe("You don't have access.");
    }
    expect(await tasksSeenBy("owner", ids.sam)).toEqual(
      [ids.walk, ids.lunch].sort(),
    );
  });
  it("replaces the pick, and a second identical save changes nothing", async () => {
    const s = (
      await must(
        "owner",
        "save_shift",
        shiftArgs({
          p_shift_date: "2099-05-03",
          p_starts_at: "2099-05-03T08:00:00Z",
          p_ends_at: "2099-05-03T16:00:00Z",
        }),
      )
    ).id;
    const pick = (task_ids: string[]) =>
      must("owner", "set_shift_tasks", {
        p_circle_id: circle.circleId,
        p_shift_id: s,
        p_task_ids: task_ids,
      });
    const a = await pick([ids.walk, ids.lunch]);
    expect([a.added, a.removed]).toEqual([2, 0]);
    const b = await pick([ids.walk, ids.lunch]);
    expect([b.added, b.removed]).toEqual([0, 0]);
    const c = await pick([ids.lunch, ids.bath]);
    expect([c.added, c.removed]).toEqual([1, 1]);
    expect(await tasksSeenBy("owner", s)).toEqual([ids.lunch, ids.bath].sort());
  });
  it("refuses a switched-off task, a task of another circle, a missing task and more than 50", async () => {
    for (const bad of [[ids.off], [ids.foreign], [randomUUID()]]) {
      const r = await rpc("owner", "set_shift_tasks", {
        p_circle_id: circle.circleId,
        p_shift_id: ids.sam,
        p_task_ids: bad,
      });
      expect(r.error?.hint).toBe("task_not_in_plan");
    }
    const many = await rpc("owner", "set_shift_tasks", {
      p_circle_id: circle.circleId,
      p_shift_id: ids.sam,
      p_task_ids: Array.from({ length: 51 }, () => randomUUID()),
    });
    expect(many.error?.hint).toBe("too_many_tasks");
    expect(await tasksSeenBy("owner", ids.sam)).toEqual(
      [ids.walk, ids.lunch].sort(),
    );
  });
  it("refuses a shift of another circle, the same as a missing shift (E-3)", async () => {
    const foreignShift = (
      await must("owner", "save_shift", {
        ...shiftArgs({}),
        p_circle_id: other.circleId,
        p_caregiver_ids: [h.people.owner.userId],
      })
    ).id;
    const real = await rpc("owner", "set_shift_tasks", {
      p_circle_id: circle.circleId,
      p_shift_id: foreignShift,
      p_task_ids: [],
    });
    const missing = await rpc("owner", "set_shift_tasks", {
      p_circle_id: circle.circleId,
      p_shift_id: randomUUID(),
      p_task_ids: [],
    });
    expect(real.error?.message).toBe("You don't have access.");
    expect(missing.error?.message).toBe(real.error?.message);
  });
  it("keeps a task a handoff added when the owner changes the pick (R5.8)", async () => {
    const s = (
      await must(
        "owner",
        "save_shift",
        shiftArgs({
          p_shift_date: "2099-05-04",
          p_starts_at: "2099-05-04T08:00:00Z",
          p_ends_at: "2099-05-04T16:00:00Z",
        }),
      )
    ).id;
    const draft = await must("owner", "save_handoff_draft", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_shift_id: ids.sam,
      p_coverage_caregiver_id: h.people.familyCaregiver.userId,
      p_coverage_date: "2099-05-01",
      p_coverage_start: "2099-05-01T08:00:00Z",
      p_coverage_end: "2099-05-01T16:00:00Z",
    });
    await as(
      "owner",
      "insert into public.shift_tasks (circle_id, shift_id, task_definition_id, added_from_handoff_id, source_type) values ($1, $2, $3, $4, 'caregiver')",
      [circle.circleId, s, ids.bath, draft.id],
    );
    await must("owner", "set_shift_tasks", {
      p_circle_id: circle.circleId,
      p_shift_id: s,
      p_task_ids: [ids.walk],
    });
    expect(await tasksSeenBy("owner", s)).toEqual([ids.walk, ids.bath].sort());
  });
  it("writes one audit entry with counts only", async () => {
    const rows = await auditOf("shift_tasks_saved", ids.sam);
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(Object.keys(rows[0].metadata).sort()).toEqual([
      "added",
      "added_ids",
      "chosen",
      "removed",
      "removed_ids",
    ]);
    // Ids and counts only: the ids are task ids, not text.
    expect(rows[0].metadata.added).toBe(rows[0].metadata.added_ids.length);
    expect(rows[0].metadata.removed).toBe(rows[0].metadata.removed_ids.length);
  });
});

describe("more refusals the review of #107 asked for", () => {
  it("a removed member who was assigned to a shift reads no tasks of it", async () => {
    const s = (
      await must(
        "owner",
        "save_shift",
        shiftArgs({
          p_shift_date: "2099-06-01",
          p_starts_at: "2099-06-01T08:00:00Z",
          p_ends_at: "2099-06-01T16:00:00Z",
        }),
      )
    ).id;
    await must("owner", "set_shift_tasks", {
      p_circle_id: circle.circleId,
      p_shift_id: s,
      p_task_ids: [ids.walk],
    });
    // The API will not assign a removed member, so the row goes in directly, as it would
    // have been there from before they were removed.
    await db.query(
      "insert into public.shift_assignments (shift_id, circle_id, user_id) values ($1, $2, $3)",
      [s, circle.circleId, h.people.removedMember.userId],
    );
    expect(await tasksSeenBy("removedMember", s)).toEqual([]);
  });
  it("a note about another circle's shift is refused like a missing one (E-3)", async () => {
    const foreignShift = (
      await must("owner", "save_shift", {
        ...shiftArgs({}),
        p_circle_id: other.circleId,
        p_caregiver_ids: [h.people.owner.userId],
      })
    ).id;
    const ask = (shift: string) =>
      rpc("familyCaregiver", "suggest_schedule_change", {
        p_circle_id: circle.circleId,
        p_shift_id: shift,
        p_task_definition_id: null,
        p_text: "Hello",
      });
    const real = await ask(foreignShift);
    const missing = await ask(randomUUID());
    expect(real.error?.message).toBe("You don't have access.");
    expect(missing.error?.message).toBe(real.error?.message);
  });
  it("the owner cannot close a note of another circle by asking for it through this circle", async () => {
    const foreignShift = (
      await must("owner", "save_shift", {
        ...shiftArgs({}),
        p_circle_id: other.circleId,
        p_caregiver_ids: [h.people.owner.userId],
      })
    ).id;
    const note = await must("owner", "suggest_schedule_change", {
      p_circle_id: other.circleId,
      p_shift_id: foreignShift,
      p_task_definition_id: null,
      p_text: "A note in the other circle",
    });
    const r = await rpc("owner", "close_schedule_suggestion", {
      p_circle_id: circle.circleId,
      p_id: note.id,
    });
    expect(r.error?.message).toBe("You don't have access.");
    const row = (
      await db.query(
        "select closed_at from public.schedule_suggestions where id = $1",
        [note.id],
      )
    ).rows[0];
    expect(row.closed_at).toBeNull();
  });
  it("can_read_shift_tasks says no to a caller who is not in the circle asked about", async () => {
    const outsider = await rpc("nonMember", "can_read_shift_tasks", {
      p_circle_id: circle.circleId,
      p_shift_id: ids.sam,
    });
    expect(outsider.data).toBe(false);
    const foreign = await rpc("familyCaregiver", "can_read_shift_tasks", {
      p_circle_id: other.circleId,
      p_shift_id: ids.sam,
    });
    expect(foreign.data).toBe(false);
  });
  it("a medication task can be put on a shift, and that changes nothing about the task (S-4)", async () => {
    const [{ id: med }] = await as(
      "owner",
      "insert into public.task_definitions (circle_id, name, time_group, is_medication_related, source_type) values ($1, 'Morning medication reminder', 'morning', true, 'caregiver') returning id",
      [circle.circleId],
    );
    const s = (
      await must(
        "owner",
        "save_shift",
        shiftArgs({
          p_shift_date: "2099-06-02",
          p_starts_at: "2099-06-02T08:00:00Z",
          p_ends_at: "2099-06-02T16:00:00Z",
        }),
      )
    ).id;
    await must("owner", "set_shift_tasks", {
      p_circle_id: circle.circleId,
      p_shift_id: s,
      p_task_ids: [med],
    });
    expect(await tasksSeenBy("owner", s)).toEqual([med]);
    const t = (
      await db.query(
        "select due_time, is_medication_related from public.task_definitions where id = $1",
        [med],
      )
    ).rows[0];
    expect(t).toEqual({ due_time: null, is_medication_related: true });
  });
});
describe("notes to the owner (suggest_schedule_change, R19.6)", () => {
  const note = (persona: Persona, over: Record<string, unknown> = {}) =>
    rpc(persona, "suggest_schedule_change", {
      p_circle_id: circle.circleId,
      p_shift_id: ids.sam,
      p_task_definition_id: null,
      p_text: "Could this shift start an hour later?",
      ...over,
    });
  it("any member sends a note; it changes nothing", async () => {
    const before = await db.query(
      "select version, starts_at from public.shifts where id = $1",
      [ids.sam],
    );
    const r = await note("familyCaregiver");
    expect(r.error).toBeNull();
    ids.note = (r.data as { id: string }).id;
    expect(
      (
        await note("professionalHelper", {
          p_shift_id: null,
          p_task_definition_id: ids.walk,
        })
      ).error,
    ).toBeNull();
    expect((await note("owner")).error).toBeNull();
    const after = await db.query(
      "select version, starts_at from public.shifts where id = $1",
      [ids.sam],
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });
  it("people outside the circle are refused", async () => {
    for (const persona of ["nonMember", "removedMember"] as const) {
      expect((await note(persona)).error?.message, persona).toBe(
        "You don't have access.",
      );
    }
  });
  it("the owner reads every note, an author reads their own, nobody else reads any", async () => {
    const read = async (persona: Persona) =>
      (
        await h.people[persona].client
          .from("schedule_suggestions")
          .select("id, created_by")
          .eq("circle_id", circle.circleId)
      ).data ?? [];
    expect((await read("owner")).length).toBeGreaterThanOrEqual(3);
    const fam = await read("familyCaregiver");
    expect(fam.length).toBeGreaterThanOrEqual(1);
    expect(
      fam.every((r) => r.created_by === h.people.familyCaregiver.userId),
    ).toBe(true);
    const helper = await read("professionalHelper");
    expect(
      helper.every((r) => r.created_by === h.people.professionalHelper.userId),
    ).toBe(true);
    expect(await read("nonMember")).toEqual([]);
    expect(await read("removedMember")).toEqual([]);
  });
  it("needs exactly one target, a target in this circle, and 1 to 500 characters", async () => {
    expect(
      (await note("familyCaregiver", { p_shift_id: null })).error?.hint,
    ).toBe("one_target");
    expect(
      (await note("familyCaregiver", { p_task_definition_id: ids.walk })).error
        ?.hint,
    ).toBe("one_target");
    expect((await note("familyCaregiver", { p_text: "   " })).error?.hint).toBe(
      "text_invalid",
    );
    expect(
      (await note("familyCaregiver", { p_text: "x".repeat(501) })).error?.hint,
    ).toBe("text_invalid");
    expect(
      (
        await note("familyCaregiver", {
          p_shift_id: null,
          p_task_definition_id: ids.foreign,
        })
      ).error?.message,
    ).toBe("You don't have access.");
    expect(
      (await note("familyCaregiver", { p_shift_id: randomUUID() })).error
        ?.message,
    ).toBe("You don't have access.");
  });
  it("the audit entry holds no text (P-4)", async () => {
    const rows = await auditOf("schedule_suggested", ids.note);
    expect(rows.length).toBe(1);
    expect(rows[0].metadata).toEqual({ target: "shift" });
    expect(JSON.stringify(rows[0].metadata)).not.toContain("hour");
  });
  it("one person can have at most 20 notes waiting", async () => {
    // However many notes this person already has, they reach exactly 20 and then are refused.
    let last: { error: { hint?: string } | null } = { error: null };
    for (let i = 0; i < 25; i++) {
      last = await note("professionalHelper", { p_text: `Note ${i}` });
      if (last.error) break;
    }
    expect(last.error?.hint).toBe("too_many_open");
    const open = await db.query(
      "select count(*)::int as n from public.schedule_suggestions where circle_id = $1 and created_by = $2 and closed_at is null",
      [circle.circleId, h.people.professionalHelper.userId],
    );
    expect(open.rows[0].n).toBe(20);
  });
  it("only the owner closes a note, closing twice changes nothing, and it writes one audit entry", async () => {
    for (const persona of [
      "familyCaregiver",
      "professionalHelper",
      "nonMember",
    ] as const) {
      const r = await rpc(persona, "close_schedule_suggestion", {
        p_circle_id: circle.circleId,
        p_id: ids.note,
      });
      expect(r.error?.message, persona).toBe("You don't have access.");
    }
    expect(
      (
        await rpc("owner", "close_schedule_suggestion", {
          p_circle_id: circle.circleId,
          p_id: ids.note,
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await rpc("owner", "close_schedule_suggestion", {
          p_circle_id: circle.circleId,
          p_id: ids.note,
        })
      ).error,
    ).toBeNull();
    const row = (
      await db.query(
        "select closed_by, closed_at from public.schedule_suggestions where id = $1",
        [ids.note],
      )
    ).rows[0];
    expect(row.closed_by).toBe(h.people.owner.userId);
    expect(row.closed_at).not.toBeNull();
    expect((await auditOf("schedule_suggestion_closed", ids.note)).length).toBe(
      1,
    );
  });
  it("a note can be sent again after the owner closes some", async () => {
    const open = await db.query(
      "select count(*)::int as n from public.schedule_suggestions where circle_id = $1 and created_by = $2 and closed_at is null",
      [circle.circleId, h.people.professionalHelper.userId],
    );
    // Self-contained: fill up to 20 first, whatever earlier tests left.
    for (let i = open.rows[0].n; i < 20; i++)
      expect(
        (await note("professionalHelper", { p_text: `Fill ${i}` })).error,
      ).toBeNull();
    expect(
      (await note("professionalHelper", { p_text: "Over the limit" })).error
        ?.hint,
    ).toBe("too_many_open");
    await db.query(
      "update public.schedule_suggestions set closed_by = $2, closed_at = now() where id in (select id from public.schedule_suggestions where circle_id = $1 and created_by = $3 and closed_at is null limit 1)",
      [
        circle.circleId,
        h.people.owner.userId,
        h.people.professionalHelper.userId,
      ],
    );
    expect(
      (await note("professionalHelper", { p_text: "One more" })).error,
    ).toBeNull();
  });
});
