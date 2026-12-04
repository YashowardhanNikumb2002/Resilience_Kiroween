/**
 * Proposed task 2.13 (R4.19 proposed): a member with "Can edit the plan" asks to add a task, and
 * the owner decides. Done when: a request changes nothing until the owner approves it; the owner
 * can change the task before adding it, or decline it; only the owner and the requester read a
 * request; a member without the switch, and the owner, cannot send one; the routine save is the
 * owner's only; each step writes one audit entry with no task name in it.
 */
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
let template: string;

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
const setSwitch = (persona: Persona, on: boolean) =>
  must("owner", "set_member_access", {
    p_circle_id: circle.circleId,
    p_user_id: h.people[persona].userId,
    p_changes: { can_edit_plan: on },
  });
const request = (persona: Persona, task: Record<string, unknown>) =>
  rpc(persona, "request_plan_task", {
    p_circle_id: circle.circleId,
    p_task: task,
  });
const decide = (
  persona: Persona,
  id: string,
  decision: string,
  task: Record<string, unknown> | null = null,
) =>
  rpc(persona, "decide_plan_task_request", {
    p_circle_id: circle.circleId,
    p_id: id,
    p_decision: decision,
    p_task: task,
  });
const tasksInRoutine = async () =>
  (
    await db.query(
      "select name, time_group, due_time from public.task_definitions where template_id = $1 and is_active order by sort_order",
      [template],
    )
  ).rows;
const audits = async (action: string) =>
  (
    await db.query(
      "select metadata from public.audit_log where circle_id = $1 and action = $2 order by occurred_at",
      [circle.circleId, action],
    )
  ).rows.map((r) => r.metadata as Record<string, unknown>);

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  [{ id: template }] = await as(
    "owner",
    "insert into public.routine_templates (circle_id, name, is_active, source_type) values ($1, 'Daily', true, 'caregiver') returning id",
    [circle.circleId],
  );
  await as(
    "owner",
    "insert into public.task_definitions (circle_id, template_id, name, time_group, sort_order, source_type) values ($1, $2, 'Breakfast', 'morning', 1, 'caregiver')",
    [circle.circleId, template],
  );
});
afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("who may send a request", () => {
  it("a member without the switch, the owner and outsiders are refused", async () => {
    for (const p of [
      "familyCaregiver",
      "professionalHelper",
      "owner",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      const { error } = await request(p, {
        name: "Tea",
        time_group: "afternoon",
      });
      expect(error?.message, p).toBe("You don't have access.");
    }
  });
  it("a family caregiver and a helper with the switch can send one", async () => {
    for (const p of ["familyCaregiver", "professionalHelper"] as Persona[]) {
      await setSwitch(p, true);
      const { data, error } = await request(p, {
        name: `Tea from ${p}`,
        time_group: "afternoon",
      });
      expect(error, p).toBeNull();
      expect((data as { id: string }).id).toBeTruthy();
    }
  });
  it("the task rules apply: name, shift name, and no time on a medication reminder (S-4)", async () => {
    for (const task of [
      { name: " ", time_group: "morning" },
      { name: "x".repeat(121), time_group: "morning" },
      { name: "Walk", time_group: "named_shift" },
      { name: "Walk", time_group: "night" },
      {
        name: "Pills",
        time_group: "morning",
        is_medication_related: true,
        due_time: "08:00",
      },
      { name: "Walk", time_group: "morning", due_time: "25:99" },
    ]) {
      const { error } = await request("familyCaregiver", task);
      expect(error?.hint, JSON.stringify(task)).toBe("task_invalid");
    }
  });
  it("a request changes nothing in the routine", async () => {
    expect((await tasksInRoutine()).map((t) => t.name)).toEqual(["Breakfast"]);
  });
});

describe("who reads a request", () => {
  it("the owner reads all, the requester their own, nobody else any", async () => {
    const read = async (p: Persona) =>
      (
        await h.people[p].client
          .from("plan_task_requests")
          .select("name")
          .eq("circle_id", circle.circleId)
      ).data?.map((r) => r.name) ?? [];
    expect((await read("owner")).length).toBe(2);
    expect(await read("familyCaregiver")).toEqual(["Tea from familyCaregiver"]);
    expect(await read("professionalHelper")).toEqual([
      "Tea from professionalHelper",
    ]);
    expect(await read("nonMember")).toEqual([]);
    expect(await read("removedMember")).toEqual([]);
  });
  it("nobody writes the table directly", async () => {
    for (const p of ["owner", "familyCaregiver"] as Persona[]) {
      const { error } = await h.people[p].client
        .from("plan_task_requests")
        .insert({
          circle_id: circle.circleId,
          name: "Direct",
          time_group: "morning",
          source_type: "caregiver",
        });
      expect(error, p).not.toBeNull();
    }
  });
});

describe("the owner decides", () => {
  let fromFamily: string;
  let fromHelper: string;
  beforeAll(async () => {
    const { rows } = await db.query(
      "select id, name from public.plan_task_requests where circle_id = $1",
      [circle.circleId],
    );
    fromFamily = rows.find((r) => r.name.includes("familyCaregiver")).id;
    fromHelper = rows.find((r) => r.name.includes("professionalHelper")).id;
  });
  it("only the owner decides", async () => {
    for (const p of [
      "familyCaregiver",
      "professionalHelper",
      "nonMember",
    ] as Persona[]) {
      const { error } = await decide(p, fromFamily, "approve");
      expect(error?.message, p).toBe("You don't have access.");
    }
  });
  it("approving with changes adds the changed task to the routine and keeps the request as asked", async () => {
    const { rows: before } = await db.query(
      "select version from public.routine_templates where id = $1",
      [template],
    );
    const { error } = await decide("owner", fromFamily, "approve", {
      name: "Afternoon tea on the porch",
      time_group: "afternoon",
      due_time: "15:00",
    });
    expect(error).toBeNull();
    const added = (await tasksInRoutine()).map((t) => t.name);
    expect(added).toEqual(["Breakfast", "Afternoon tea on the porch"]);
    const { rows: req } = await db.query(
      "select name, status, decided_by, task_definition_id from public.plan_task_requests where id = $1",
      [fromFamily],
    );
    expect(req[0].name).toBe("Tea from familyCaregiver");
    expect(req[0].status).toBe("approved");
    expect(req[0].decided_by).toBe(h.people.owner.userId);
    expect(req[0].task_definition_id).toBeTruthy();
    // The routine's version moved, so an editor opened before this must reload before saving.
    const { rows: after } = await db.query(
      "select version from public.routine_templates where id = $1",
      [template],
    );
    expect(after[0].version).toBe(before[0].version + 1);
  });
  it("a request is decided once", async () => {
    const { error } = await decide("owner", fromFamily, "decline");
    expect(error?.hint).toBe("request_decided");
  });
  it("declining adds nothing", async () => {
    const { error } = await decide("owner", fromHelper, "decline");
    expect(error).toBeNull();
    expect((await tasksInRoutine()).length).toBe(2);
    const { rows } = await db.query(
      "select status, task_definition_id from public.plan_task_requests where id = $1",
      [fromHelper],
    );
    expect(rows[0]).toEqual({ status: "declined", task_definition_id: null });
  });
  it("each step writes one audit entry, with no task name in it (P-4)", async () => {
    const sent = await audits("plan_task_requested");
    const decided = await audits("plan_task_request_decided");
    expect(sent.length).toBe(2);
    expect(decided.map((m) => [m.decision, m.changed])).toEqual([
      ["approve", true],
      ["decline", false],
    ]);
    expect(JSON.stringify([...sent, ...decided])).not.toMatch(/Tea|porch/);
  });
  it("approving with no active routine is refused, and the request stays open", async () => {
    const { id } = (await must("familyCaregiver", "request_plan_task", {
      p_circle_id: circle.circleId,
      p_task: { name: "Music", time_group: "evening" },
    })) as { id: string };
    await db.query(
      "update public.routine_templates set is_active = false where id = $1",
      [template],
    );
    try {
      const { error } = await decide("owner", id, "approve");
      expect(error?.hint).toBe("no_active_routine");
      const { rows } = await db.query(
        "select status from public.plan_task_requests where id = $1",
        [id],
      );
      expect(rows[0].status).toBe("pending");
    } finally {
      await db.query(
        "update public.routine_templates set is_active = true where id = $1",
        [template],
      );
    }
  });
});

describe("limits and refusals", () => {
  it("a person has at most 20 requests waiting, and a decision is one of approve or decline", async () => {
    // Brings the helper to 20 waiting (earlier tests left some), then the next one is refused.
    for (let i = 0; i < 25; i += 1) {
      const { error } = await request("professionalHelper", {
        name: `Cap ${i}`,
        time_group: "evening",
      });
      if (error) {
        expect(error.hint).toBe("too_many_open");
        break;
      }
    }
    const { rows } = await db.query(
      "select count(*)::int as n from public.plan_task_requests where circle_id = $1 and created_by = $2 and status = 'pending'",
      [circle.circleId, h.people.professionalHelper.userId],
    );
    expect(rows[0].n).toBe(20);
    const over = await request("professionalHelper", {
      name: "One too many",
      time_group: "evening",
    });
    expect(over.error?.hint).toBe("too_many_open");
    const { rows: one } = await db.query(
      "select id from public.plan_task_requests where circle_id = $1 and status = 'pending' limit 1",
      [circle.circleId],
    );
    const bad = await decide("owner", one[0].id, "maybe");
    expect(bad.error).not.toBeNull();
    const { rows: still } = await db.query(
      "select status from public.plan_task_requests where id = $1",
      [one[0].id],
    );
    expect(still[0].status).toBe("pending");
  });
  it("a bad value for the medication flag is a refused task, not a server error", async () => {
    const { error } = await request("familyCaregiver", {
      name: "Odd flag",
      time_group: "morning",
      is_medication_related: "perhaps",
    });
    expect(error?.hint).toBe("task_invalid");
  });
  it("the owner of another circle cannot decide this circle's request", async () => {
    const other = await seedCircle(h);
    try {
      const { rows } = await db.query(
        "select id from public.plan_task_requests where circle_id = $1 and status = 'pending' limit 1",
        [circle.circleId],
      );
      // The owner of the other circle is the same test person, so ask for the other circle's id
      // with this circle's request: the request must not be found there.
      const { error } = await rpc("owner", "decide_plan_task_request", {
        p_circle_id: other.circleId,
        p_id: rows[0].id,
        p_decision: "decline",
        p_task: null,
      });
      expect(error).not.toBeNull();
      const { rows: still } = await db.query(
        "select status from public.plan_task_requests where id = $1",
        [rows[0].id],
      );
      expect(still[0].status).toBe("pending");
    } finally {
      await other.remove();
    }
  });
});
describe("two decisions at the same moment", () => {
  it("one request decided twice at once adds one task, and the other call is told it was decided", async () => {
    const { id } = (await must("familyCaregiver", "request_plan_task", {
      p_circle_id: circle.circleId,
      p_task: { name: "Both at once", time_group: "morning" },
    })) as { id: string };
    const [a, b] = await Promise.all([
      decide("owner", id, "approve"),
      decide("owner", id, "approve"),
    ]);
    const errors = [a.error, b.error];
    expect(errors.filter((e) => e === null).length).toBe(1);
    expect(errors.find((e) => e !== null)?.hint).toBe("request_decided");
    const { rows } = await db.query(
      "select count(*)::int as n from public.task_definitions where template_id = $1 and name = 'Both at once'",
      [template],
    );
    expect(rows[0].n).toBe(1);
  });
  it("an approval and a routine save at once both finish, and the save is refused only by its old version", async () => {
    const { id } = (await must("familyCaregiver", "request_plan_task", {
      p_circle_id: circle.circleId,
      p_task: { name: "Next to a save", time_group: "evening" },
    })) as { id: string };
    const { rows: t } = await db.query(
      "select version from public.routine_templates where id = $1",
      [template],
    );
    // Read the task list first, so the two calls start together.
    const { rows: current } = await db.query(
      "select id, name, time_group from public.task_definitions where template_id = $1 and is_active order by sort_order",
      [template],
    );
    const [approve, save] = await Promise.all([
      decide("owner", id, "approve"),
      rpc("owner", "save_routine_template", {
        p_circle_id: circle.circleId,
        p_template_id: template,
        p_expected_version: t[0].version,
        p_name: "Daily",
        p_is_active: true,
        p_tasks: current,
      }),
    ]);
    // Whichever ran second either saw a moved version (the save) or ran after it (the approval).
    // Neither deadlocks, and the new task is never switched off by the save.
    expect(approve.error).toBeNull();
    if (save.error) expect(save.error.hint).toBe("version_conflict");
    const { rows } = await db.query(
      "select is_active from public.task_definitions where template_id = $1 and name = 'Next to a save'",
      [template],
    );
    expect(rows).toEqual([{ is_active: true }]);
  });
});

describe("the routine save is the owner's only (R4.19, proposed)", () => {
  it("a member with the switch on cannot save the routine directly", async () => {
    for (const p of ["familyCaregiver", "professionalHelper"] as Persona[]) {
      await setSwitch(p, true);
      const { error } = await rpc(p, "save_routine_template", {
        p_circle_id: circle.circleId,
        p_template_id: template,
        p_expected_version: 99,
        p_name: "Daily",
        p_is_active: true,
        p_tasks: [],
      });
      expect(error?.hint, p).toBe("not_owner");
    }
  });
});
