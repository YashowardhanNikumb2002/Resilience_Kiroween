/**
 * Task 3.8: the phase 3 security-rule tests that the table and function tests did not cover
 * (R5.11, R5.12, R14.2, R14.10). The five people run each rule through the real API, so row
 * level security and the function checks run as they do in the app.
 *
 * Covered here: who may close a carried-over item (and what it writes to the audit log), the
 * helper limits on handoff addenda, reads, and profile-note proposals, who decides a profile
 * note, the owner-only bar cards with a real card, and a removed member's old observation.
 * The read matrix, the no-direct-writes sweep and the role sweep for every function are in
 * matrix.test.ts. Everything else per table is in observations, bar, shifts and handoffs tests.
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
import { signAndSubmit } from "./handoff-helpers";
let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
const ids: Record<string, string> = {};
const DENIED = "You don't have access.";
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
const audit = async (action: string, recordId: string) =>
  (
    await db.query(
      "select metadata from public.audit_log where action = $1 and record_id = $2",
      [action, recordId],
    )
  ).rows.map((r) => r.metadata as Record<string, unknown>);
async function shift(date: string, caregiver: Persona) {
  const s = await must("owner", "save_shift", {
    p_circle_id: circle.circleId,
    p_shift_id: null,
    p_expected_version: null,
    p_shift_date: date,
    p_starts_at: `${date}T14:00:00Z`,
    p_ends_at: `${date}T22:00:00Z`,
    p_label: "Day",
    p_caregiver_ids: [h.people[caregiver].userId],
  });
  return (s as { id: string }).id;
}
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
  shiftId: string,
  date: string,
) {
  await as(
    persona,
    "insert into public.task_entries (circle_id, task_definition_id, entry_date, shift_id, client_id, status, source_type) values ($1, $2, $3, $4, $5, $6, 'caregiver')",
    [circle.circleId, taskId, date, shiftId, randomUUID(), status],
  );
}
async function draft(persona: Persona, shiftId: string, date: string) {
  return (await must(persona, "save_handoff_draft", {
    p_circle_id: circle.circleId,
    p_client_id: randomUUID(),
    p_expected_version: null,
    p_shift_id: shiftId,
    p_coverage_caregiver_id: h.people[persona].userId,
    p_coverage_date: date,
    p_coverage_start: `${date}T14:00:00Z`,
    p_coverage_end: `${date}T22:00:00Z`,
    p_exceptions: "Walk postponed.",
    p_next_shift_priorities: "Offer the walk.",
  })) as { id: string; version: number };
}
async function submitted(persona: Persona, shiftId: string, date: string) {
  const d = await draft(persona, shiftId, date);
  await signAndSubmit(h.people[persona].client, d.id);
  return d.id;
}
const item = async (handoffId: string, taskName: string) =>
  (
    await db.query(
      "select id from public.carried_over_items where handoff_id = $1 and task_name = $2",
      [handoffId, taskName],
    )
  ).rows[0].id as string;
const itemRow = async (itemId: string) =>
  (
    await db.query(
      "select state, closed_by, close_reason from public.carried_over_items where id = $1",
      [itemId],
    )
  ).rows[0];
const count = async (sql: string, params: unknown[]) =>
  Number((await db.query(sql, params)).rows[0].count);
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
  [{ id: ids.template }] = await as(
    "owner",
    "insert into public.routine_templates (circle_id, name, is_active, source_type) values ($1, 'Daily', true, 'caregiver') returning id",
    [c],
  );
  // Shift one: the helper works it and writes the handoff. Shift two: a family caregiver does.
  ids.s1 = await shift("2026-11-25", "professionalHelper");
  ids.s2 = await shift("2026-11-26", "familyCaregiver");
  ids.s3 = await shift("2026-11-27", "familyCaregiver");
  const t = {
    walk: await task("Short walk"),
    tea: await task("Afternoon tea"),
    reading: await task("Read together"),
    stretch: await task("Gentle stretch"),
    meds1: await task("Morning medicines", true),
    meds2: await task("Evening medicines", true),
  };
  await entry("professionalHelper", t.walk, "postponed", ids.s1, "2026-11-25");
  await entry("professionalHelper", t.tea, "postponed", ids.s1, "2026-11-25");
  await entry(
    "professionalHelper",
    t.reading,
    "postponed",
    ids.s1,
    "2026-11-25",
  );
  await entry(
    "professionalHelper",
    t.meds1,
    "not_attempted",
    ids.s1,
    "2026-11-25",
  );
  await entry("familyCaregiver", t.stretch, "postponed", ids.s2, "2026-11-26");
  await entry(
    "familyCaregiver",
    t.meds2,
    "not_attempted",
    ids.s2,
    "2026-11-26",
  );
  ids.h1 = await submitted("professionalHelper", ids.s1, "2026-11-25");
  ids.h2 = await submitted("familyCaregiver", ids.s2, "2026-11-26");
  ids.draft = (await draft("familyCaregiver", ids.s3, "2026-11-27")).id;
}, 90_000);
afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});
describe("who may close a carried-over item (R5.10, 3.7)", () => {
  it("the fixture carries one to-do per postponed task and one medication check per shift", async () => {
    const { rows } = await db.query(
      "select task_name, kind, state from public.carried_over_items where circle_id = $1 order by task_name",
      [circle.circleId],
    );
    expect(rows.map((r) => [r.task_name, r.kind, r.state])).toEqual([
      ["Afternoon tea", "todo", "open"],
      ["Evening medicines", "medication_check", "open"],
      ["Gentle stretch", "todo", "open"],
      ["Morning medicines", "medication_check", "open"],
      ["Read together", "todo", "open"],
      ["Short walk", "todo", "open"],
    ]);
  });
  it("a person outside the circle or removed from it is refused, exactly as for a missing item", async () => {
    const real = await item(ids.h2, "Gentle stretch");
    for (const p of ["nonMember", "removedMember"] as Persona[]) {
      for (const how of ["completed", "closed"]) {
        const a = await rpc(p, "close_carried_over_item", {
          p_item_id: real,
          p_how: how,
          p_reason: "No longer needed.",
        });
        const b = await rpc(p, "close_carried_over_item", {
          p_item_id: randomUUID(),
          p_how: how,
          p_reason: "No longer needed.",
        });
        expect(a.error?.message, `${p} ${how}`).toBe(DENIED);
        expect(a.error, `${p} ${how}`).toEqual(b.error);
      }
    }
    expect((await itemRow(real)).state).toBe("open");
    expect(await audit("carried_over_closed", real)).toEqual([]);
  });
  it("a helper who was not on the shift can mark an item done but cannot close it unfinished", async () => {
    const stretch = await item(ids.h2, "Gentle stretch");
    const denied = await rpc("professionalHelper", "close_carried_over_item", {
      p_item_id: stretch,
      p_how: "closed",
      p_reason: "Not today.",
    });
    expect(denied.error?.message).toBe(DENIED);
    expect((await itemRow(stretch)).state).toBe("open");
    await must("professionalHelper", "close_carried_over_item", {
      p_item_id: stretch,
      p_how: "completed",
    });
    expect(await itemRow(stretch)).toEqual({
      state: "completed",
      closed_by: h.people.professionalHelper.userId,
      close_reason: null,
    });
  });
  it("a helper who was on the shift can close an unfinished item with a reason; the audit entry holds no free text", async () => {
    const tea = await item(ids.h1, "Afternoon tea");
    const reason = "Refused twice and then fell asleep.";
    await must("professionalHelper", "close_carried_over_item", {
      p_item_id: tea,
      p_how: "closed",
      p_reason: reason,
    });
    expect(await itemRow(tea)).toEqual({
      state: "closed",
      closed_by: h.people.professionalHelper.userId,
      close_reason: reason,
    });
    const entries = await audit("carried_over_closed", tea);
    expect(entries).toEqual([{ how: "closed", kind: "todo" }]);
    expect(JSON.stringify(entries)).not.toContain("asleep");
  });
  it("a blank reason is refused for closing, and a helper off the shift is refused before any change", async () => {
    const reading = await item(ids.h1, "Read together");
    for (const reason of [undefined, "", "   "]) {
      const { error } = await rpc(
        "professionalHelper",
        "close_carried_over_item",
        {
          p_item_id: reading,
          p_how: "closed",
          p_reason: reason,
        },
      );
      expect(error?.hint, String(reason)).toBe("reason_required");
    }
    expect((await itemRow(reading)).state).toBe("open");
    // Take the helper off shift one: they may no longer close its items unfinished.
    await db.query(
      "delete from public.shift_assignments where shift_id = $1 and user_id = $2",
      [ids.s1, h.people.professionalHelper.userId],
    );
    try {
      const { error } = await rpc(
        "professionalHelper",
        "close_carried_over_item",
        {
          p_item_id: reading,
          p_how: "closed",
          p_reason: "Not needed.",
        },
      );
      expect(error?.message).toBe(DENIED);
      expect((await itemRow(reading)).state).toBe("open");
    } finally {
      await db.query(
        "insert into public.shift_assignments (shift_id, circle_id, user_id) values ($1, $2, $3)",
        [ids.s1, circle.circleId, h.people.professionalHelper.userId],
      );
    }
  });
  it("an owner or a family caregiver closes any item with a reason, and the item is then not open", async () => {
    const reading = await item(ids.h1, "Read together");
    await must("owner", "close_carried_over_item", {
      p_item_id: reading,
      p_how: "closed",
      p_reason: "Not needed this week.",
    });
    expect((await itemRow(reading)).closed_by).toBe(h.people.owner.userId);
    const again = await rpc("familyCaregiver", "close_carried_over_item", {
      p_item_id: reading,
      p_how: "completed",
    });
    expect(again.error?.hint).toBe("item_not_open");
    expect((await audit("carried_over_closed", reading)).length).toBe(1);
    const walk = await item(ids.h1, "Short walk");
    await must("familyCaregiver", "close_carried_over_item", {
      p_item_id: walk,
      p_how: "closed",
      p_reason: "Rain all week.",
    });
    expect((await itemRow(walk)).closed_by).toBe(
      h.people.familyCaregiver.userId,
    );
  });
  it("a choice that is neither done nor close is refused", async () => {
    const meds = await item(ids.h1, "Morning medicines");
    const { error } = await rpc("owner", "close_carried_over_item", {
      p_item_id: meds,
      p_how: "dismissed",
    });
    expect(error?.hint).toBe("how_invalid");
    expect((await itemRow(meds)).state).toBe("open");
  });
  it("a medication check needs the owner, a family caregiver or a member allowed to verify medication", async () => {
    const m1 = await item(ids.h1, "Morning medicines");
    const m2 = await item(ids.h2, "Evening medicines");
    // The helper is on shift one, yet closing the check unfinished is still refused.
    for (const how of ["completed", "closed"]) {
      const { error } = await rpc(
        "professionalHelper",
        "close_carried_over_item",
        {
          p_item_id: m1,
          p_how: how,
          p_reason: "Checked.",
        },
      );
      expect(error?.message, how).toBe(DENIED);
    }
    expect((await itemRow(m1)).state).toBe("open");
    const grant = (value: boolean) =>
      db.query(
        "update public.memberships set can_verify_medication = $3 where circle_id = $1 and user_id = $2",
        [circle.circleId, h.people.professionalHelper.userId, value],
      );
    await grant(true);
    try {
      // With the grant the helper can complete it, but not close it for a shift they were not on.
      const off = await rpc("professionalHelper", "close_carried_over_item", {
        p_item_id: m2,
        p_how: "closed",
        p_reason: "Checked.",
      });
      expect(off.error?.message).toBe(DENIED);
      await must("professionalHelper", "close_carried_over_item", {
        p_item_id: m2,
        p_how: "completed",
      });
      expect((await itemRow(m2)).closed_by).toBe(
        h.people.professionalHelper.userId,
      );
      expect(await audit("carried_over_closed", m2)).toEqual([
        { how: "completed", kind: "medication_check" },
      ]);
    } finally {
      await grant(false);
    }
    await must("owner", "close_carried_over_item", {
      p_item_id: m1,
      p_how: "completed",
    });
    expect((await itemRow(m1)).state).toBe("completed");
  });
});
describe("addenda to a submitted handoff (R5.11)", () => {
  const add = (persona: Persona, handoffId: string, text = "A correction.") =>
    rpc(persona, "add_handoff_addendum", {
      p_handoff_id: handoffId,
      p_text: text,
    });
  const addenda = async (handoffId: string) =>
    (
      await db.query(
        "select author_id, text from public.handoff_addenda where handoff_id = $1",
        [handoffId],
      )
    ).rows;
  it("a helper may add to their own handoff but not to someone else's", async () => {
    expect((await add("professionalHelper", ids.h2)).error?.message).toBe(
      DENIED,
    );
    expect(await addenda(ids.h2)).toEqual([]);
    expect((await add("professionalHelper", ids.h1)).error).toBeNull();
    expect(await addenda(ids.h1)).toEqual([
      {
        author_id: h.people.professionalHelper.userId,
        text: "A correction.",
      },
    ]);
  });
  it("the owner and a family caregiver add to any submitted handoff", async () => {
    expect((await add("owner", ids.h1, "Owner note.")).error).toBeNull();
    expect(
      (await add("familyCaregiver", ids.h1, "Family note.")).error,
    ).toBeNull();
    expect((await addenda(ids.h1)).map((a) => a.text).sort()).toEqual([
      "A correction.",
      "Family note.",
      "Owner note.",
    ]);
  });
  it("outsiders and removed members are refused, the same as for a missing handoff", async () => {
    for (const p of ["nonMember", "removedMember"] as Persona[]) {
      const real = await add(p, ids.h1);
      const missing = await add(p, randomUUID());
      expect(real.error?.message, p).toBe(DENIED);
      expect(real.error, p).toEqual(missing.error);
    }
    expect(await addenda(ids.h1)).toHaveLength(3);
  });
  it("a draft takes no addendum, and a blank addendum is refused", async () => {
    expect((await add("familyCaregiver", ids.draft)).error?.hint).toBe(
      "handoff_draft",
    );
    for (const text of ["", "   "]) {
      expect((await add("owner", ids.h1, text)).error, text).not.toBeNull();
    }
    expect(await addenda(ids.h1)).toHaveLength(3);
  });
  it("an addendum leaves the submitted handoff itself unchanged", async () => {
    const before = await db.query(
      "select version, updated_at, exceptions, next_shift_priorities, status from public.handoffs where id = $1",
      [ids.h1],
    );
    await add("owner", ids.h1, "One more.");
    const after = await db.query(
      "select version, updated_at, exceptions, next_shift_priorities, status from public.handoffs where id = $1",
      [ids.h1],
    );
    expect(after.rows).toEqual(before.rows);
    expect(after.rows[0].status).toBe("submitted");
  });
});
describe("submitting a handoff (R5.4 to R5.6, R5.11)", () => {
  it("only the author submits a draft, and a submitted handoff cannot be submitted again", async () => {
    const d = (
      await db.query("select version from public.handoffs where id = $1", [
        ids.draft,
      ])
    ).rows[0];
    for (const p of ["owner", "professionalHelper"] as Persona[]) {
      const { error } = await rpc(p, "submit_handoff", {
        p_handoff_id: ids.draft,
        p_expected_version: d.version,
        p_initials: "XX",
      });
      expect(error?.message, p).toBe(DENIED);
    }
    expect(
      (
        await db.query("select status from public.handoffs where id = $1", [
          ids.draft,
        ])
      ).rows[0].status,
    ).toBe("draft");
    const again = await rpc("familyCaregiver", "submit_handoff", {
      p_handoff_id: ids.h2,
      p_expected_version: 1,
      p_initials: "SC",
    });
    expect(again.error?.hint).toBe("handoff_submitted");
    expect(await audit("handoff_submitted", ids.h2)).toHaveLength(1);
  });
});
describe("'I've read this' (OD-27)", () => {
  const reads = (persona: Persona) =>
    h.people[persona].client
      .from("handoff_reads")
      .select("user_id")
      .eq("handoff_id", ids.h2);
  it("outsiders, removed members and the author of a draft cannot mark anything read", async () => {
    for (const p of ["nonMember", "removedMember"] as Persona[]) {
      const real = await rpc(p, "mark_handoff_read", { p_handoff_id: ids.h2 });
      const missing = await rpc(p, "mark_handoff_read", {
        p_handoff_id: randomUUID(),
      });
      expect(real.error?.message, p).toBe(DENIED);
      expect(real.error, p).toEqual(missing.error);
    }
    const onDraft = await rpc("familyCaregiver", "mark_handoff_read", {
      p_handoff_id: ids.draft,
    });
    expect(onDraft.error?.message).toBe(DENIED);
    expect(
      await count(
        "select count(*) from public.handoff_reads where handoff_id = any($1)",
        [[ids.h2, ids.draft]],
      ),
    ).toBe(0);
  });
  it("a helper who may not read the handoff cannot mark it read", async () => {
    // Shift two is the last shift, and the helper is neither its author nor the next caregiver.
    const { error } = await rpc("professionalHelper", "mark_handoff_read", {
      p_handoff_id: ids.h2,
    });
    expect(error?.message).toBe(DENIED);
  });
  it("a read is recorded once per person, and owners see everyone's reads", async () => {
    await must("owner", "mark_handoff_read", { p_handoff_id: ids.h2 });
    await must("familyCaregiver", "mark_handoff_read", {
      p_handoff_id: ids.h2,
    });
    await must("familyCaregiver", "mark_handoff_read", {
      p_handoff_id: ids.h2,
    });
    expect(await audit("handoff_read", ids.h2)).toHaveLength(2);
    const seen = (await reads("owner")).data!.map((r) => r.user_id).sort();
    expect(seen).toEqual(
      [h.people.owner.userId, h.people.familyCaregiver.userId].sort(),
    );
  });
  it("a helper reads only their own rows in handoff_reads", async () => {
    await must("professionalHelper", "mark_handoff_read", {
      p_handoff_id: ids.h1,
    });
    await must("owner", "mark_handoff_read", { p_handoff_id: ids.h1 });
    const { data } = await h.people.professionalHelper.client
      .from("handoff_reads")
      .select("user_id");
    expect(data).toEqual([{ user_id: h.people.professionalHelper.userId }]);
  });
});
describe("profile notes from a handoff (R5.14, R3.8, S-6)", () => {
  const note = (
    persona: Persona,
    handoffId: string,
    group: string,
    text: string,
  ) =>
    rpc(persona, "add_profile_note_from_handoff", {
      p_handoff_id: handoffId,
      p_group: group,
      p_text: text,
    });
  const notes = async () =>
    count(
      "select count(*) from public.handoff_profile_notes where circle_id = $1",
      [circle.circleId],
    );
  const field = async (fieldId: string) =>
    (
      await db.query(
        'select "group", helper_visible, source_type from public.profile_fields where id = $1',
        [fieldId],
      )
    ).rows[0];
  it("only the person who wrote the handoff can add a note to it", async () => {
    const before = await notes();
    for (const p of [
      "owner",
      "familyCaregiver",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      const { error } = await note(p, ids.h1, "daily_support", "Likes tea.");
      expect(error?.message, p).toBe(DENIED);
    }
    const { error } = await note(
      "professionalHelper",
      ids.h2,
      "daily_support",
      "x",
    );
    expect(error?.message).toBe(DENIED);
    expect(await notes()).toBe(before);
  });
  it("a refused medication note leaves no row, even from a helper", async () => {
    const before = await notes();
    const { error } = await note(
      "professionalHelper",
      ids.h1,
      "daily_support",
      "Needs two tablets with food.",
    );
    expect(error?.hint).toBe("medication_in_note");
    expect(await notes()).toBe(before);
  });
  it("there is no group for care instructions, so a note cannot be written there", async () => {
    const before = await notes();
    const { error } = await note(
      "familyCaregiver",
      ids.h2,
      "care_instructions",
      "Keep the door closed.",
    );
    expect(error).not.toBeNull();
    expect(await notes()).toBe(before);
  });
  it("a helper's proposals stay out of the profile until an owner or family caregiver confirms", async () => {
    const daily = (await must(
      "professionalHelper",
      "add_profile_note_from_handoff",
      {
        p_handoff_id: ids.h1,
        p_group: "daily_support",
        p_text: "Likes the window seat.",
      },
    )) as { id: string; status: string; profile_field_id: string | null };
    const context = (await must(
      "professionalHelper",
      "add_profile_note_from_handoff",
      {
        p_handoff_id: ids.h1,
        p_group: "known_context",
        p_text: "Gets restless after visitors leave.",
      },
    )) as { id: string; status: string; profile_field_id: string | null };
    ids.noteDaily = daily.id;
    ids.noteContext = context.id;
    ids.noteDecline = (
      (await must("professionalHelper", "add_profile_note_from_handoff", {
        p_handoff_id: ids.h1,
        p_group: "strengths_goals",
        p_text: "Enjoys folding towels.",
      })) as { id: string }
    ).id;
    expect([daily.status, context.status]).toEqual(["proposed", "proposed"]);
    expect([daily.profile_field_id, context.profile_field_id]).toEqual([
      null,
      null,
    ]);
    expect(
      await count(
        "select count(*) from public.profile_fields where circle_id = $1 and source_type = 'handoff'",
        [circle.circleId],
      ),
    ).toBe(0);
    // The helper reads their own proposals, and the owner reads them too.
    const mine = await h.people.professionalHelper.client
      .from("handoff_profile_notes")
      .select("id");
    expect(mine.data).toHaveLength(3);
    const owners = await h.people.owner.client
      .from("handoff_profile_notes")
      .select("id");
    expect(owners.data).toHaveLength(3);
    // The audit entry names the status and group, never the text.
    const saved = await audit("handoff_profile_note_saved", ids.noteContext);
    expect(saved).toEqual([{ status: "proposed", group: "known_context" }]);
  });
  it("only an owner or a family caregiver in the circle decides a note", async () => {
    for (const p of [
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      for (const decision of ["confirm", "decline"]) {
        const real = await rpc(p, "decide_profile_note", {
          p_note_id: ids.noteDaily,
          p_decision: decision,
        });
        const missing = await rpc(p, "decide_profile_note", {
          p_note_id: randomUUID(),
          p_decision: decision,
        });
        expect(real.error?.message, `${p} ${decision}`).toBe(DENIED);
        expect(real.error, `${p} ${decision}`).toEqual(missing.error);
      }
    }
    expect(
      await count(
        "select count(*) from public.handoff_profile_notes where status = 'proposed' and circle_id = $1",
        [circle.circleId],
      ),
    ).toBe(3);
    expect(await audit("handoff_profile_note_decided", ids.noteDaily)).toEqual(
      [],
    );
  });
  it("a decision must be confirm or decline", async () => {
    const { error } = await rpc("owner", "decide_profile_note", {
      p_note_id: ids.noteDaily,
      p_decision: "approve",
    });
    expect(error?.hint).toBe("decision_invalid");
  });
  it("a confirmed note becomes a profile field marked as from a handoff; known context stays hidden from helpers", async () => {
    const daily = (await must("owner", "decide_profile_note", {
      p_note_id: ids.noteDaily,
      p_decision: "confirm",
    })) as { status: string; profile_field_id: string };
    const context = (await must("familyCaregiver", "decide_profile_note", {
      p_note_id: ids.noteContext,
      p_decision: "confirm",
    })) as { status: string; profile_field_id: string };
    expect(daily.status).toBe("confirmed");
    expect(await field(daily.profile_field_id)).toEqual({
      group: "daily_support",
      helper_visible: true,
      source_type: "handoff",
    });
    expect(await field(context.profile_field_id)).toEqual({
      group: "known_context",
      helper_visible: false,
      source_type: "handoff",
    });
    expect(
      await audit("handoff_profile_note_decided", ids.noteContext),
    ).toEqual([{ decision: "confirm" }]);
    const row = (
      await db.query(
        "select decided_by from public.handoff_profile_notes where id = $1",
        [ids.noteContext],
      )
    ).rows[0];
    expect(row.decided_by).toBe(h.people.familyCaregiver.userId);
  });
  it("a declined note writes nothing to the profile, and a decided note cannot be decided again", async () => {
    const declined = (await must("owner", "decide_profile_note", {
      p_note_id: ids.noteDecline,
      p_decision: "decline",
    })) as { status: string; profile_field_id: string | null };
    expect(declined).toEqual(
      expect.objectContaining({ status: "declined", profile_field_id: null }),
    );
    expect(
      await audit("handoff_profile_note_decided", ids.noteDecline),
    ).toEqual([{ decision: "decline" }]);
    for (const [persona, noteId, decision] of [
      ["owner", ids.noteDecline, "confirm"],
      ["familyCaregiver", ids.noteDaily, "decline"],
    ] as const) {
      const { error } = await rpc(persona, "decide_profile_note", {
        p_note_id: noteId,
        p_decision: decision,
      });
      expect(error?.hint).toBe("note_not_proposed");
    }
    expect(
      await count(
        "select count(*) from public.profile_fields where circle_id = $1 and source_type = 'handoff'",
        [circle.circleId],
      ),
    ).toBe(2);
  });
  it("a family caregiver's own note is saved at once, with the field in the right group", async () => {
    const saved = (await must(
      "familyCaregiver",
      "add_profile_note_from_handoff",
      {
        p_handoff_id: ids.h2,
        p_group: "known_context",
        p_text: "Prefers a quiet room after lunch.",
      },
    )) as { status: string; profile_field_id: string };
    expect(saved.status).toBe("saved");
    expect((await field(saved.profile_field_id)).helper_visible).toBe(false);
  });
});
describe("the bar with a real card, and a removed member's old record (R14.2, R14.10)", () => {
  const bar = async () =>
    (
      await db.query(
        "select tag_key from public.circle_bar_buttons where circle_id = $1 order by sort_order",
        [circle.circleId],
      )
    ).rows.map((r) => r.tag_key as string);
  it("a card is decided only by the owner; others are refused and the bar and card stay as they were", async () => {
    for (let i = 0; i < 4; i++) {
      await must(
        i % 2 ? "professionalHelper" : "familyCaregiver",
        "save_abc_observation",
        {
          p_circle_id: circle.circleId,
          p_client_id: randomUUID(),
          p_expected_version: null,
          p_behavior: "Saw it happen.",
          p_tag_keys: ["medication_declined"],
          p_observed_at: new Date(Date.now() - i * 3_600_000).toISOString(),
        },
      );
    }
    const cards = (await must("owner", "evaluate_bar_flags", {
      p_circle_id: circle.circleId,
    })) as { id: string; kind: string; tag_key: string }[];
    const card = cards.find((c) => c.tag_key === "medication_declined")!;
    expect(card.kind).toBe("bar_add");
    const before = await bar();
    for (const p of [
      "familyCaregiver",
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      for (const decision of ["accept", "dismiss"]) {
        const { error } = await rpc(p, "decide_bar_flag", {
          p_flag_id: card.id,
          p_decision: decision,
        });
        expect(error?.message, `${p} ${decision}`).toBe(DENIED);
      }
      const seen = await rpc(p, "evaluate_bar_flags", {
        p_circle_id: circle.circleId,
      });
      expect(seen.error?.message, p).toBe(DENIED);
    }
    expect(await bar()).toEqual(before);
    expect(
      (
        await db.query(
          "select accepted_at, dismissed_at from public.review_flags where id = $1",
          [card.id],
        )
      ).rows[0],
    ).toEqual({ accepted_at: null, dismissed_at: null });
    expect(await audit("bar_flag_decided", card.id)).toEqual([]);
  });
  it("a helper cannot reshape the bar, and an outsider cannot log on it", async () => {
    const before = await bar();
    for (const p of [
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      const { error } = await rpc(p, "save_bar_buttons", {
        p_circle_id: circle.circleId,
        p_tag_keys: [
          "agitation",
          "felt_close",
          "enjoyable_activity",
          "successful_reassurance",
        ],
      });
      expect(error?.message, p).toBe(DENIED);
    }
    for (const p of ["nonMember", "removedMember"] as Persona[]) {
      const { error } = await rpc(p, "quick_log_observation", {
        p_circle_id: circle.circleId,
        p_client_id: randomUUID(),
        p_tag_key: "agitation",
      });
      expect(error?.message, p).toBe(DENIED);
    }
    expect(await bar()).toEqual(before);
  });
  it("a removed member can no longer edit a record they wrote before they were removed", async () => {
    const client = randomUUID();
    const [{ version }] = await as(
      "removedMember",
      "insert into public.abc_observations (circle_id, client_id, source, behavior, source_type) values ($1, $2, 'form', 'Hummed in the kitchen.', 'caregiver') returning version",
      [circle.circleId, client],
    );
    const { error } = await rpc("removedMember", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: version,
      p_behavior: "Changed after removal.",
    });
    expect(error?.message).toBe(DENIED);
    expect(
      (
        await db.query(
          "select behavior from public.abc_observations where client_id = $1",
          [client],
        )
      ).rows[0].behavior,
    ).toBe("Hummed in the kitchen.");
  });
});
