/**
 * Task 5.1: the progress views (R8.1, R8.2, R8.4, R8.5, R8.7, R4.9).
 * Done when: a schema test finds no forbidden column name, and a helper reads counts only.
 *
 * Task entries go in through save_task_entry() and handoffs through their functions, as each
 * persona. ABC rows go in through the database connection, acting as a named person, because
 * their writer comes in 3.2. The circle's time zone is America/Chicago, so times are chosen at
 * midday UTC to fall on the same calendar day.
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
const DAY = "2026-11-25";
// Handoffs are submitted, read and closed at the real time, so the summary period runs to
// tomorrow (UTC) to include today in the circle's time zone.
const UNTIL = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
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
const entry = (
  persona: Persona,
  taskId: string,
  status: string,
  support: string | null,
  date = DAY,
  shiftId: string | null = null,
) =>
  must(persona, "save_task_entry", {
    p_circle_id: circle.circleId,
    p_client_id: randomUUID(),
    p_expected_version: null,
    p_task_definition_id: taskId,
    p_entry_date: date,
    p_status: status,
    p_support_level: support,
    p_shift_id: shiftId,
  });
async function observation(
  persona: Persona,
  tag: string,
  outcome: string | null,
) {
  const [{ id }] = await as(
    persona,
    "insert into public.abc_observations (circle_id, client_id, observed_at, source, behavior, outcome, source_type) values ($1, gen_random_uuid(), $2, 'form', 'Private note text.', $3, 'caregiver') returning id",
    [circle.circleId, `${DAY}T18:00:00Z`, outcome],
  );
  await db.query(
    "insert into public.abc_observation_tags (abc_id, tag_key, circle_id) values ($1, $2, $3)",
    [id, tag, circle.circleId],
  );
  return id as string;
}
const DETAILED = [
  "progress_task_support_v",
  "progress_status_counts_v",
  "progress_comfort_observations_v",
  "progress_handoff_continuity_v",
];
const read = async (persona: Persona, view: string) => {
  const { data, error } = await h.people[persona].client
    .from(view)
    .select("*")
    .eq("circle_id", circle.circleId);
  expect(error, `${persona} ${view}`).toBeNull();
  return data as Record<string, unknown>[];
};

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
  for (const [key, name, med] of [
    ["walk", "Short walk", false],
    ["bath", "Bath", false],
    ["meds", "Morning medicines", true],
  ] as const) {
    [{ id: ids[key] }] = await as(
      "owner",
      "insert into public.task_definitions (circle_id, template_id, name, time_group, is_medication_related, source_type) values ($1, $2, $3, 'morning', $4, 'caregiver') returning id",
      [c, ids.template, name, med],
    );
  }
  // Sam's shift on DAY, with a walk postponed so the handoff carries one item over.
  ids.shift = (
    (await must("owner", "save_shift", {
      p_circle_id: c,
      p_shift_id: null,
      p_expected_version: null,
      p_shift_date: DAY,
      p_starts_at: `${DAY}T14:00:00Z`,
      p_ends_at: `${DAY}T22:00:00Z`,
      p_label: "Day",
      p_caregiver_ids: [h.people.familyCaregiver.userId],
    })) as { id: string }
  ).id;
  // Two walks on DAY by Sam: the later one is the support level shown for that day.
  await entry(
    "familyCaregiver",
    ids.walk,
    "completed",
    "verbal_cue_or_reassurance",
  );
  await entry(
    "familyCaregiver",
    ids.walk,
    "completed",
    "partial_physical_assistance",
  );
  await entry("familyCaregiver", ids.bath, "declined", null);
  await entry("owner", ids.meds, "completed", "independent");
  // Needs follow-up with a support level: not a completed entry, so not in the support view.
  await entry(
    "familyCaregiver",
    ids.bath,
    "needs_follow_up",
    "full_assistance",
    "2026-11-24",
  );
  await entry("familyCaregiver", ids.walk, "postponed", null, DAY, ids.shift);
  await entry(
    "professionalHelper",
    ids.walk,
    "completed",
    "independent",
    "2026-11-26",
  );
  ids.closeObs = await observation("familyCaregiver", "felt_close", null);
  ids.calmedObs = await observation("owner", "agitation", "more_comfortable");
  ids.helperGood = await observation(
    "professionalHelper",
    "enjoyable_activity",
    null,
  );
  ids.helperConcern = await observation(
    "professionalHelper",
    "repeated_questions",
    null,
  );
  // The handoff: submitted by Sam, read by the owner, its carried-over item closed by Sam.
  const draft = (await must("familyCaregiver", "save_handoff_draft", {
    p_circle_id: c,
    p_client_id: randomUUID(),
    p_expected_version: null,
    p_shift_id: ids.shift,
    p_coverage_caregiver_id: h.people.familyCaregiver.userId,
    p_coverage_date: DAY,
    p_coverage_start: `${DAY}T14:00:00Z`,
    p_coverage_end: `${DAY}T22:00:00Z`,
    p_exceptions: "Walk postponed (rain).",
    p_next_shift_priorities: "Offer the walk.",
  })) as { id: string; version: number };
  ids.handoff = draft.id;
  await must("familyCaregiver", "submit_handoff", {
    p_handoff_id: draft.id,
    p_expected_version: draft.version,
  });
  await must("owner", "mark_handoff_read", { p_handoff_id: draft.id });
  ids.carried = (
    await db.query(
      "select id from public.carried_over_items where handoff_id = $1 and task_name = 'Short walk'",
      [draft.id],
    )
  ).rows[0].id;
  await must("familyCaregiver", "close_carried_over_item", {
    p_item_id: ids.carried,
    p_how: "completed",
  });
}, 60_000);

afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("schema guard (5.1 done-when, R8.5)", () => {
  it("no table or view column anywhere in public is named score, stage, decline, severity, rank or risk", async () => {
    const { rows } = await db.query(
      `select table_name, column_name from information_schema.columns
        where table_schema = 'public' and column_name ~* '(score|stage|decline|severity|rank|risk)'`,
    );
    expect(rows).toEqual([]);
  });
  it("the comfort view carries no free text", async () => {
    const { rows } = await db.query(
      `select column_name from information_schema.columns
        where table_schema = 'public' and table_name = 'progress_comfort_observations_v' order by column_name`,
    );
    expect(rows.map((r) => r.column_name)).toEqual([
      "circle_id",
      "observation_id",
      "observed_at",
      "observed_on",
      "outcome",
      "recorded_by",
      "source",
      "tag_keys",
    ]);
  });
});

describe("the indicators (R8.1), for owners and family caregivers", () => {
  it("support level per task and day: the latest completed entry, with who recorded it (R8.7)", async () => {
    const rows = await read("owner", "progress_task_support_v");
    const pick = (task: string, date: string) =>
      rows.find((r) => r.task_definition_id === task && r.entry_date === date);
    expect(pick(ids.walk, DAY)).toMatchObject({
      support_level: "partial_physical_assistance",
      recorded_by: h.people.familyCaregiver.userId,
    });
    expect(pick(ids.walk, "2026-11-26")).toMatchObject({
      support_level: "independent",
      recorded_by: h.people.professionalHelper.userId,
    });
    // A declined task has no support level, so it is not in this view (R4.6).
    expect(rows.some((r) => r.task_definition_id === ids.bath)).toBe(false);
    // Not a completed entry, so not shown, even with a support level (review on #56).
    expect(
      rows.some(
        (r) =>
          r.task_definition_id === ids.bath && r.entry_date === "2026-11-24",
      ),
    ).toBe(false);
    // One row per task and day, never one number across tasks (R4.9).
    expect(rows).toHaveLength(3);
  });
  it("status counts per day, status and recorder", async () => {
    const rows = await read("familyCaregiver", "progress_status_counts_v");
    const n = (status: string, who: Persona, date = DAY) =>
      rows.find(
        (r) =>
          r.entry_date === date &&
          r.status === status &&
          r.recorded_by === h.people[who].userId,
      )?.entries;
    expect(n("completed", "familyCaregiver")).toBe(2);
    expect(n("declined", "familyCaregiver")).toBe(1);
    expect(n("postponed", "familyCaregiver")).toBe(1);
    expect(n("completed", "owner")).toBe(1);
    expect(n("completed", "professionalHelper", "2026-11-26")).toBe(1);
  });
  it("comfort observations: positive tags and more comfortable outcomes, from every caregiver", async () => {
    // A family caregiver reads the same rows as the owner (review on #56).
    const family = await read(
      "familyCaregiver",
      "progress_comfort_observations_v",
    );
    expect(family).toHaveLength(3);
    const rows = await read("owner", "progress_comfort_observations_v");
    expect(new Set(rows.map((r) => r.observation_id))).toEqual(
      new Set([ids.closeObs, ids.calmedObs, ids.helperGood]),
    );
    const calmed = rows.find((r) => r.observation_id === ids.calmedObs)!;
    expect(calmed).toMatchObject({
      observed_on: DAY,
      outcome: "more_comfortable",
      tag_keys: ["agitation"],
    });
  });
  it("handoff continuity: submitted, read and carried-over items closed", async () => {
    const rows = await read("owner", "progress_handoff_continuity_v");
    expect(rows.map((r) => [r.event, r.record_id]).sort()).toEqual(
      [
        ["carried_over_closed", ids.carried],
        ["handoff_read", ids.handoff],
        ["handoff_submitted", ids.handoff],
      ].sort(),
    );
  });
  it("handoff dates are the circle's calendar day, not the UTC day (review on #56 and #61)", async () => {
    // Fixed instants between 00:00 and 06:00 UTC, when Chicago is still on the day before, so
    // the test cannot pass by the UTC date happening to match. Rolled back afterwards.
    await db.query("begin");
    try {
      // A submitted handoff is fixed for everyone, so skip the triggers for the backdate only.
      await db.query("set local session_replication_role = replica");
      await db.query(
        "update public.handoffs set submitted_at = '2026-11-26T03:00:00Z' where id = $1",
        [ids.handoff],
      );
      await db.query(
        "update public.handoff_reads set read_at = '2026-11-26T04:00:00Z' where handoff_id = $1",
        [ids.handoff],
      );
      await db.query(
        "update public.carried_over_items set closed_at = '2026-11-26T05:00:00Z' where id = $1",
        [ids.carried],
      );
      await db.query("set local session_replication_role = origin");
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: h.people.owner.userId, role: "authenticated" }),
      ]);
      const { rows } = await db.query(
        "select event, event_on::text as event_on from public.progress_handoff_continuity_v where circle_id = $1 order by event",
        [circle.circleId],
      );
      expect(rows).toEqual([
        { event: "carried_over_closed", event_on: "2026-11-25" },
        { event: "handoff_read", event_on: "2026-11-25" },
        { event: "handoff_submitted", event_on: "2026-11-25" },
      ]);
    } finally {
      await db.query("rollback");
    }
  });
});

describe("a helper reads counts only (5.1 done-when, matrix: summary only)", () => {
  it("the detailed views return nothing to a professional helper, even for rows they wrote", async () => {
    for (const view of DETAILED)
      expect(await read("professionalHelper", view), view).toEqual([]);
  });
  it("the summary gives every member counts for the circle, with no notes, names or ids", async () => {
    for (const p of [
      "professionalHelper",
      "owner",
      "familyCaregiver",
    ] as Persona[]) {
      const rows = (await must(p, "progress_summary_counts", {
        p_circle_id: circle.circleId,
        p_from: DAY,
        p_to: UNTIL,
      })) as { on_date: string; measure: string; entries: number }[];
      for (const r of rows)
        expect(Object.keys(r).sort(), p).toEqual([
          "entries",
          "measure",
          "on_date",
        ]);
      const n = (measure: string, date = DAY) =>
        rows.find((r) => r.on_date === date && r.measure === measure)?.entries;
      // Counts include rows the helper cannot read one by one (others' ABC records).
      expect(n("comfort_observations"), p).toBe(3);
      expect(n("tasks_completed"), p).toBe(3);
      expect(n("tasks_completed", "2026-11-26"), p).toBe(1);
      const total = (measure: string) =>
        rows
          .filter((r) => r.measure === measure)
          .reduce((a, r) => a + r.entries, 0);
      expect(total("handoffs_submitted"), p).toBe(1);
      expect(total("handoffs_read"), p).toBe(1);
      expect(total("carried_over_closed"), p).toBe(1);
    }
  });
  it("outsiders are refused, and the period is bounded", async () => {
    for (const p of ["nonMember", "removedMember"] as Persona[]) {
      for (const c of [circle.circleId, randomUUID()]) {
        const { error } = await rpc(p, "progress_summary_counts", {
          p_circle_id: c,
          p_from: DAY,
          p_to: DAY,
        });
        expect(error?.message, p).toBe("You don't have access.");
      }
      for (const view of DETAILED)
        expect(await read(p, view), `${p} ${view}`).toEqual([]);
    }
    const { error } = await rpc("owner", "progress_summary_counts", {
      p_circle_id: circle.circleId,
      p_from: "2026-01-01",
      p_to: "2026-12-31",
    });
    expect(error?.hint).toBe("period_invalid");
  });
});

describe("no leaks across circles (review on #56)", () => {
  it("a member of another circle reads none of this circle's progress rows", async () => {
    const other = (
      await db.query(
        "insert into public.care_circles (name, time_zone, created_by) values ('Other circle (test)', 'UTC', $1) returning id",
        [h.people.owner.userId],
      )
    ).rows[0].id;
    try {
      await db.query(
        "insert into public.memberships (circle_id, user_id, role, can_verify_medication, invited_by) values ($1, $2, 'owner', true, null)",
        [other, h.people.nonMember.userId],
      );
      for (const view of DETAILED) {
        const { data } = await h.people.nonMember.client
          .from(view)
          .select("circle_id");
        expect(
          (data ?? []).filter((r) => r.circle_id === circle.circleId),
          view,
        ).toEqual([]);
      }
      const { error } = await rpc("nonMember", "progress_summary_counts", {
        p_circle_id: circle.circleId,
        p_from: DAY,
        p_to: DAY,
      });
      expect(error?.message).toBe("You don't have access.");
    } finally {
      await db.query("delete from public.care_circles where id = $1", [other]);
    }
  });
});
