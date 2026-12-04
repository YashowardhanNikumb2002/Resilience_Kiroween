/**
 * Task 3.12 (database half), OD-44, R16: the "Prepare for the next caregiver" task, each
 * caregiver's own card, and the "Who is with me next" lookup. Functions run through the real API
 * as each persona. Rows that have no function yet (a handoff's chosen next caregiver) go in
 * through the database connection.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { signAndSubmit } from "./handoff-helpers";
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
async function must(
  persona: Persona,
  fn: string,
  args: Record<string, unknown>,
) {
  const { data, error } = await rpc(persona, fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as Record<string, unknown>;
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
const setPrep = (
  persona: Persona,
  shiftId: string,
  enabled: boolean,
  lead = 10,
  circleId = circle.circleId,
) =>
  rpc(persona, "set_shift_prep", {
    p_circle_id: circleId,
    p_shift_id: shiftId,
    p_enabled: enabled,
    p_lead_minutes: lead,
  });
const updatePrep = (
  persona: Persona,
  shiftId: string,
  version: number,
  status: string,
  line: string | null = null,
  lead = 10,
) =>
  rpc(persona, "update_shift_prep", {
    p_circle_id: circle.circleId,
    p_shift_id: shiftId,
    p_expected_version: version,
    p_status: status,
    p_friendly_line: line,
    p_lead_minutes: lead,
  });
const prepRow = async (shiftId: string) =>
  (
    await db.query(
      "select * from public.shift_prep_tasks where shift_id = $1",
      [shiftId],
    )
  ).rows[0];
const auditOf = async (action: string, recordId: string) =>
  (
    await db.query(
      "select metadata from public.audit_log where action = $1 and record_id = $2 order by id desc",
      [action, recordId],
    )
  ).rows;
const card = (persona: Persona, shiftId: string, circleId = circle.circleId) =>
  rpc(persona, "next_caregiver_card", {
    p_circle_id: circleId,
    p_shift_id: shiftId,
  });
beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  other = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  // A: the family caregiver, 08:00 to 16:00. B: the helper the next day. C: the owner, later still.
  ids.a = (await must("owner", "save_shift", shiftArgs({}))).id as string;
  ids.b = (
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
  ).id as string;
  ids.c = (
    await must(
      "owner",
      "save_shift",
      shiftArgs({
        p_shift_date: "2099-05-03",
        p_starts_at: "2099-05-03T08:00:00Z",
        p_ends_at: "2099-05-03T16:00:00Z",
        p_caregiver_ids: [h.people.owner.userId],
      }),
    )
  ).id as string;
  // A shift in the other circle, to try crossing circles.
  const [{ id }] = (
    await db.query(
      `insert into public.shifts (circle_id, shift_date, starts_at, ends_at, source_type, created_by)
       values ($1, '2099-05-01', '2099-05-01T08:00:00Z', '2099-05-01T16:00:00Z', 'caregiver', $2) returning id`,
      [other.circleId, h.people.owner.userId],
    )
  ).rows;
  ids.foreign = id;
});
afterAll(async () => {
  await db?.end();
  await other?.remove();
  await circle?.remove();
  await h?.cleanup();
});
describe("adding the task to a shift (R16.1)", () => {
  it("only the owner adds or removes it; others are refused", async () => {
    for (const persona of ["familyCaregiver", "professionalHelper"] as const) {
      const r = await setPrep(persona, ids.a, true);
      expect(r.error?.message, persona).toBe("You don't have access.");
    }
    expect((await setPrep("nonMember", ids.a, true)).error).not.toBeNull();
    expect((await setPrep("removedMember", ids.a, true)).error).not.toBeNull();
    expect(await prepRow(ids.a)).toBeUndefined();
  });
  it("creates one pending row with the default lead time and writes one audit entry", async () => {
    const r = await setPrep("owner", ids.a, true);
    expect(r.error).toBeNull();
    const row = await prepRow(ids.a);
    expect(row.status).toBe("pending");
    expect(row.lead_minutes).toBe(10);
    expect(row.friendly_line).toBeNull();
    expect(row.version).toBe(1);
    expect(row.source_type).toBe("caregiver");
    const audit = await auditOf("shift_prep_set", row.id);
    expect(audit).toHaveLength(1);
    expect(audit[0].metadata).toMatchObject({
      enabled: true,
      lead_minutes: 10,
    });
  });
  it("adding it again keeps the one row and changes only the lead time", async () => {
    expect((await setPrep("owner", ids.a, true, 15)).error).toBeNull();
    const { rows } = await db.query(
      "select count(*)::int as n from public.shift_prep_tasks where shift_id = $1",
      [ids.a],
    );
    expect(rows[0].n).toBe(1);
    const row = await prepRow(ids.a);
    expect(row.lead_minutes).toBe(15);
    expect(row.status).toBe("pending");
  });
  it("refuses a lead time outside 1 to 60 and a shift of another circle", async () => {
    for (const lead of [0, 61, -5]) {
      const r = await setPrep("owner", ids.b, true, lead);
      expect(r.error?.message, String(lead)).toBe(
        "Choose a lead time between 1 and 60 minutes.",
      );
    }
    expect((await setPrep("owner", ids.foreign, true)).error?.message).toBe(
      "You don't have access.",
    );
    expect(await prepRow(ids.b)).toBeUndefined();
  });
  it("the database refuses a row written directly, by any signed-in person", async () => {
    const r = await h.people.owner.client
      .from("shift_prep_tasks")
      .insert({ circle_id: circle.circleId, shift_id: ids.b });
    expect(r.error).not.toBeNull();
    const u = await h.people.owner.client
      .from("shift_prep_tasks")
      .update({ status: "done" })
      .eq("shift_id", ids.a)
      .select();
    expect(u.data ?? []).toHaveLength(0);
    expect((await prepRow(ids.a)).status).toBe("pending");
  });
});
describe("who reads it", () => {
  it("every member of the circle reads it; people outside read nothing", async () => {
    for (const persona of [
      "owner",
      "familyCaregiver",
      "professionalHelper",
    ] as const) {
      const { data } = await h.people[persona].client
        .from("shift_prep_tasks")
        .select("shift_id")
        .eq("shift_id", ids.a);
      expect(data ?? [], persona).toHaveLength(1);
    }
    for (const persona of ["nonMember", "removedMember"] as const) {
      const { data } = await h.people[persona].client
        .from("shift_prep_tasks")
        .select("shift_id")
        .eq("shift_id", ids.a);
      expect(data ?? [], persona).toHaveLength(0);
    }
  });
});
describe("marking it done or not needed (R16.5)", () => {
  it("a caregiver on the shift marks it done, and the row records who and when", async () => {
    const v = (await prepRow(ids.a)).version;
    const r = await updatePrep("familyCaregiver", ids.a, v, "done");
    expect(r.error).toBeNull();
    const row = await prepRow(ids.a);
    expect(row.status).toBe("done");
    expect(row.completed_by).toBe(h.people.familyCaregiver.userId);
    expect(row.completed_at).not.toBeNull();
    expect(row.version).toBe(v + 1);
  });
  it("changing the line later keeps who marked it done and when", async () => {
    const before = await prepRow(ids.a);
    const r = await updatePrep(
      "owner",
      ids.a,
      before.version,
      "done",
      "He is coming soon.",
      15,
    );
    expect(r.error).toBeNull();
    const row = await prepRow(ids.a);
    expect(row.completed_by).toBe(before.completed_by);
    expect(new Date(row.completed_at).getTime()).toBe(
      new Date(before.completed_at).getTime(),
    );
    expect(row.friendly_line).toBe("He is coming soon.");
  });
  it("'not needed today' records the same, and 'pending' clears it", async () => {
    let row = await prepRow(ids.a);
    expect(
      (await updatePrep("owner", ids.a, row.version, "not_needed", null, 15))
        .error,
    ).toBeNull();
    row = await prepRow(ids.a);
    expect(row.status).toBe("not_needed");
    expect(row.completed_by).toBe(h.people.owner.userId);
    expect(row.friendly_line).toBeNull();
    expect(
      (await updatePrep("owner", ids.a, row.version, "pending", null, 15))
        .error,
    ).toBeNull();
    row = await prepRow(ids.a);
    expect(row.status).toBe("pending");
    expect(row.completed_by).toBeNull();
    expect(row.completed_at).toBeNull();
  });
  it("a caregiver who is not on the shift is refused, whatever their role", async () => {
    const v = (await prepRow(ids.a)).version;
    const helper = await updatePrep("professionalHelper", ids.a, v, "done");
    expect(helper.error?.message).toBe("You don't have access.");
    // The family caregiver is on shift A but not on shift B.
    expect((await setPrep("owner", ids.b, true)).error).toBeNull();
    const vb = (await prepRow(ids.b)).version;
    const family = await updatePrep("familyCaregiver", ids.b, vb, "done");
    expect(family.error?.message).toBe("You don't have access.");
    expect(
      (await updatePrep("nonMember", ids.a, v, "done")).error,
    ).not.toBeNull();
    expect(
      (await updatePrep("removedMember", ids.a, v, "done")).error,
    ).not.toBeNull();
    expect((await prepRow(ids.a)).status).toBe("pending");
    expect((await prepRow(ids.b)).status).toBe("pending");
  });
  it("the helper can update the shift they are on", async () => {
    const vb = (await prepRow(ids.b)).version;
    expect(
      (await updatePrep("professionalHelper", ids.b, vb, "done")).error,
    ).toBeNull();
    expect((await prepRow(ids.b)).status).toBe("done");
  });
  it("a stale version is refused and nothing changes", async () => {
    const row = await prepRow(ids.a);
    const r = await updatePrep("owner", ids.a, row.version - 1, "done");
    expect(r.error?.message).toBe("This record changed since it was opened.");
    expect((await prepRow(ids.a)).status).toBe("pending");
  });
  it("refuses a bad lead time, a line over 200 characters and a shift with no task", async () => {
    const v = (await prepRow(ids.a)).version;
    expect(
      (await updatePrep("owner", ids.a, v, "pending", null, 0)).error?.message,
    ).toBe("Choose a lead time between 1 and 60 minutes.");
    expect(
      (await updatePrep("owner", ids.a, v, "pending", "x".repeat(201))).error
        ?.message,
    ).toBe("Write a short line, up to 200 characters.");
    expect(
      (await updatePrep("owner", ids.c, 1, "pending")).error?.message,
    ).toBe("This shift has no preparation task.");
  });
  it("the audit entries never hold the friendly line", async () => {
    const row = await prepRow(ids.a);
    const text = "A line that must stay out of the audit log";
    expect(
      (await updatePrep("owner", ids.a, row.version, "pending", text, 15))
        .error,
    ).toBeNull();
    const { rows } = await db.query(
      "select metadata from public.audit_log where record_id = $1 and action = 'shift_prep_updated'",
      [row.id],
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toContain("must stay out");
  });
});
describe("removing the task", () => {
  it("the owner removes it, with one audit entry; others cannot", async () => {
    const row = await prepRow(ids.b);
    expect(
      (await setPrep("professionalHelper", ids.b, false)).error,
    ).not.toBeNull();
    expect((await setPrep("owner", ids.b, false)).error).toBeNull();
    expect(await prepRow(ids.b)).toBeUndefined();
    const audit = await auditOf("shift_prep_set", row.id);
    expect(audit.some((a) => a.metadata.enabled === false)).toBe(true);
    // Removing it again is a quiet no-op.
    const again = await setPrep("owner", ids.b, false);
    expect(again.error).toBeNull();
    expect(await auditOf("shift_prep_set", row.id)).toHaveLength(audit.length);
  });
});
describe("each caregiver's own card (R16.3, R16.4)", () => {
  it("the card starts empty, and a caregiver saves their own", async () => {
    const { rows } = await db.query(
      "select count(*)::int as n from public.memberships where circle_id = $1 and (preferred_name is not null or relationship_to_person is not null or photo_placeholder_key is not null)",
      [circle.circleId],
    );
    expect(rows[0].n).toBe(0);
    const r = await rpc("professionalHelper", "save_my_member_card", {
      p_circle_id: circle.circleId,
      p_preferred_name: "  Dee  ",
      p_relationship_to_person: "aide",
      p_photo_placeholder_key: "warm-4",
    });
    expect(r.error).toBeNull();
    const m = (
      await db.query(
        "select * from public.memberships where circle_id = $1 and user_id = $2",
        [circle.circleId, h.people.professionalHelper.userId],
      )
    ).rows[0];
    expect(m.preferred_name).toBe("Dee");
    expect(m.relationship_to_person).toBe("aide");
    expect(m.photo_placeholder_key).toBe("warm-4");
    // Another member's card is untouched.
    const o = (
      await db.query(
        "select preferred_name from public.memberships where circle_id = $1 and user_id = $2",
        [circle.circleId, h.people.owner.userId],
      )
    ).rows[0];
    expect(o.preferred_name).toBeNull();
  });
  it("the audit entry records that a card was saved, not the words", async () => {
    const m = (
      await db.query(
        "select id from public.memberships where circle_id = $1 and user_id = $2",
        [circle.circleId, h.people.professionalHelper.userId],
      )
    ).rows[0];
    const audit = await auditOf("member_card_saved", m.id);
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit[0].metadata)).not.toContain("Dee");
  });
  it("a blank value clears the field; a bad picture key or long text is refused", async () => {
    const args = (over: Record<string, unknown>) => ({
      p_circle_id: circle.circleId,
      p_preferred_name: "Dee",
      p_relationship_to_person: "aide",
      p_photo_placeholder_key: "warm-4",
      ...over,
    });
    expect(
      (
        await rpc(
          "professionalHelper",
          "save_my_member_card",
          args({ p_relationship_to_person: "   " }),
        )
      ).error,
    ).toBeNull();
    const m = (
      await db.query(
        "select relationship_to_person from public.memberships where circle_id = $1 and user_id = $2",
        [circle.circleId, h.people.professionalHelper.userId],
      )
    ).rows[0];
    expect(m.relationship_to_person).toBeNull();
    for (const bad of [
      args({ p_photo_placeholder_key: "https://example.com/a.png" }),
      args({ p_photo_placeholder_key: "../x" }),
      args({ p_preferred_name: "n".repeat(61) }),
    ]) {
      expect(
        (await rpc("professionalHelper", "save_my_member_card", bad)).error,
      ).not.toBeNull();
    }
  });
  it("someone outside the circle cannot save a card in it", async () => {
    for (const persona of ["nonMember", "removedMember"] as const) {
      const r = await rpc(persona, "save_my_member_card", {
        p_circle_id: circle.circleId,
        p_preferred_name: "Nobody",
        p_relationship_to_person: null,
        p_photo_placeholder_key: null,
      });
      expect(r.error?.message, persona).toBe("You don't have access.");
    }
  });
});
describe("who is with me next (R16.3, R16.7)", () => {
  it("shows the next person on the schedule to every member, with the card fields and no email", async () => {
    for (const persona of [
      "owner",
      "familyCaregiver",
      "professionalHelper",
    ] as const) {
      const r = await card(persona, ids.a);
      expect(r.error, persona).toBeNull();
      const c = r.data as Record<string, unknown>;
      expect(c.found).toBe(true);
      expect(c.source).toBe("schedule");
      expect(c.next_shift_id).toBe(ids.b);
      expect(c.preferred_name).toBe("Dee");
      expect(c.relationship_to_person).toBeNull();
      expect(c.photo_placeholder_key).toBe("warm-4");
      expect(Object.keys(c).sort()).toEqual(
        [
          "found",
          "next_shift_id",
          "photo_placeholder_key",
          "preferred_name",
          "relationship_to_person",
          "source",
          "starts_at",
        ].sort(),
      );
      expect(JSON.stringify(c)).not.toMatch(/@/);
    }
  });
  it("falls back to the display name when no preferred name is set", async () => {
    const c = (await card("owner", ids.b)).data as Record<string, unknown>;
    expect(c.found).toBe(true);
    expect(c.next_shift_id).toBe(ids.c);
    expect(c.preferred_name).toBe("Test owner");
  });
  it("says no one is assigned yet when there is no later shift", async () => {
    const c = (await card("owner", ids.c)).data as Record<string, unknown>;
    expect(c).toEqual({ found: false });
  });
  it("skips a later shift of the same person", async () => {
    const same = (
      await must(
        "owner",
        "save_shift",
        shiftArgs({
          p_shift_date: "2099-05-01",
          p_starts_at: "2099-05-01T20:00:00Z",
          p_ends_at: "2099-05-01T23:00:00Z",
          p_caregiver_ids: [h.people.familyCaregiver.userId],
        }),
      )
    ).id as string;
    const c = (await card("owner", ids.a)).data as Record<string, unknown>;
    expect(c.next_shift_id).toBe(ids.b);
    await db.query("delete from public.shifts where id = $1", [same]);
  });
  it("uses the next caregiver the handoff names, when that person is still in the circle", async () => {
    await db.query(
      `insert into public.handoffs (circle_id, shift_id, client_id, next_caregiver_id, created_by, source_type)
       values ($1, $2, $3, $4, $5, 'caregiver')`,
      [
        circle.circleId,
        ids.a,
        randomUUID(),
        h.people.owner.userId,
        h.people.familyCaregiver.userId,
      ],
    );
    const c = (await card("familyCaregiver", ids.a)).data as Record<
      string,
      unknown
    >;
    expect(c.source).toBe("handoff");
    expect(c.preferred_name).toBe("Test owner");
    expect(c.next_shift_id).toBe(ids.c);
    // A person who has left the circle is not shown.
    await db.query(
      "update public.handoffs set next_caregiver_id = $1 where shift_id = $2",
      [h.people.removedMember.userId, ids.a],
    );
    const d = (await card("familyCaregiver", ids.a)).data as Record<
      string,
      unknown
    >;
    expect(d.source).toBe("schedule");
    expect(d.next_shift_id).toBe(ids.b);
  });
  it("is refused to people outside the circle and for a shift of another circle", async () => {
    for (const persona of ["nonMember", "removedMember"] as const) {
      expect((await card(persona, ids.a)).error?.message, persona).toBe(
        "You don't have access.",
      );
    }
    expect((await card("owner", ids.foreign)).error?.message).toBe(
      "You don't have access.",
    );
  });
});

describe("the handoff carries the preparation task (R16.5, task 3.12)", () => {
  type Handoffish = {
    prep?: { status: string } | null;
    hidden_parts?: string[];
  };
  const signoff = async (persona: Persona) =>
    (await must(persona, "handoff_signoff", {
      p_handoff_id: ids.handoff,
    })) as Handoffish;
  const setAccess = (persona: Persona, parts: string[]) =>
    must("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people[persona].userId,
      p_changes: { handoff_sections: parts },
    });
  beforeAll(async () => {
    // D: the owner's shift, with the task. E: the helper works next. The family caregiver is on
    // neither shift. The owner writes the handoff, so no one else is its author.
    ids.d = (
      await must(
        "owner",
        "save_shift",
        shiftArgs({
          p_shift_date: "2099-06-01",
          p_starts_at: "2099-06-01T08:00:00Z",
          p_ends_at: "2099-06-01T16:00:00Z",
          p_caregiver_ids: [h.people.owner.userId],
        }),
      )
    ).id as string;
    ids.e = (
      await must(
        "owner",
        "save_shift",
        shiftArgs({
          p_shift_date: "2099-06-02",
          p_starts_at: "2099-06-02T08:00:00Z",
          p_ends_at: "2099-06-02T16:00:00Z",
          p_caregiver_ids: [h.people.professionalHelper.userId],
        }),
      )
    ).id as string;
    expect((await setPrep("owner", ids.d, true)).error).toBeNull();
    const draft = (await must("owner", "save_handoff_draft", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_shift_id: ids.d,
      p_coverage_caregiver_id: h.people.owner.userId,
      p_coverage_date: "2099-06-01",
      p_coverage_start: "2099-06-01T08:00:00Z",
      p_coverage_end: "2099-06-01T16:00:00Z",
      p_next_caregiver_id: h.people.professionalHelper.userId,
    })) as { id: string };
    ids.handoff = draft.id;
  });
  it("the summary the writer sees shows the task as pending, and a pending task does not block submitting", async () => {
    const summary = (await must("owner", "handoff_summary", {
      p_shift_id: ids.d,
    })) as Handoffish;
    expect(summary.prep).toMatchObject({ status: "pending" });
    await signAndSubmit(h.people.owner.client, ids.handoff, "MO");
    expect((await signoff("owner")).prep).toMatchObject({ status: "pending" });
  });
  it("shows done, then not needed today, as the caregiver on the shift marks it", async () => {
    const row = await prepRow(ids.d);
    expect(
      (await updatePrep("owner", ids.d, row.version, "done")).error,
    ).toBeNull();
    expect((await signoff("owner")).prep).toMatchObject({ status: "done" });
    const again = await prepRow(ids.d);
    expect(
      (await updatePrep("owner", ids.d, again.version, "not_needed")).error,
    ).toBeNull();
    expect((await signoff("owner")).prep).toMatchObject({
      status: "not_needed",
    });
  });
  it("is part of the task summary: a family caregiver without that part does not get it, and is told the part is hidden; with the part they do", async () => {
    await setAccess("familyCaregiver", ["good_moments", "incident_details"]);
    const without = await signoff("familyCaregiver");
    expect(without.prep ?? null).toBeNull();
    expect(without.hidden_parts).toEqual(["task_summary"]);
    await setAccess("familyCaregiver", ["task_summary"]);
    expect((await signoff("familyCaregiver")).prep).toMatchObject({
      status: "not_needed",
    });
    await setAccess("familyCaregiver", []);
    expect((await signoff("familyCaregiver")).prep ?? null).toBeNull();
  });
  it("the next caregiver always gets it, even with every part off (R5.12)", async () => {
    await setAccess("professionalHelper", []);
    expect((await signoff("professionalHelper")).prep).toMatchObject({
      status: "not_needed",
    });
  });
  it("someone outside the care circle cannot read the preparation status", async () => {
    const { data, error } = await rpc("nonMember", "handoff_signoff", {
      p_handoff_id: ids.handoff,
    });
    expect(data).toBeNull();
    expect(error?.message).toBe("You don't have access.");
  });
  it("a shift with no preparation task gives null, and the friendly line never appears", async () => {
    expect(
      (await must("owner", "handoff_summary", {
        p_shift_id: ids.c,
      })) as Handoffish,
    ).toMatchObject({ prep: null });
    await updatePrep(
      "owner",
      ids.d,
      (await prepRow(ids.d)).version,
      "done",
      "A line that must stay out of the handoff",
    );
    expect(JSON.stringify(await signoff("owner"))).not.toContain(
      "must stay out",
    );
  });
});
