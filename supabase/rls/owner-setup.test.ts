/**
 * Task 1.13 (database half), OD-44, R15.8: the owner's first-time setup. Each step is read from
 * the real records, so stopping after any step and coming back lands on the same step. The person
 * who is not in the seeded circle plays a new owner here: their circles go in through the database
 * connection, then every step runs through the real API as that person.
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
const made: string[] = [];
const rpc = (persona: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[persona].client.rpc(fn, args);
type Progress = {
  required: boolean;
  demo: boolean;
  finished_at: string | null;
  steps: { key: string; done: boolean; optional: boolean }[];
  next: string | null;
  can_finish: boolean;
};
async function progress(persona: Persona, circleId: string) {
  const { data, error } = await rpc(persona, "owner_setup_progress", {
    p_circle_id: circleId,
  });
  if (error) throw new Error(`owner_setup_progress: ${error.message}`);
  return data as Progress;
}
const doneOf = (p: Progress) =>
  Object.fromEntries(p.steps.map((s) => [s.key, s.done]));
/** A new circle whose only member is the "new owner" (the person outside the seeded circle). */
async function newCircle(name: string) {
  const owner = h.people.nonMember.userId;
  const { rows } = await db.query(
    "insert into public.care_circles (name, time_zone, created_by) values ($1, 'America/Chicago', $2) returning id",
    [name, owner],
  );
  const id = rows[0].id as string;
  made.push(id);
  await db.query(
    "insert into public.memberships (circle_id, user_id, role, can_verify_medication) values ($1, $2, 'owner', true)",
    [id, owner],
  );
  return id;
}
async function essentialsDone(circleId: string) {
  const owner = h.people.nonMember.userId;
  const r = await rpc("nonMember", "save_person_profile", {
    p_circle_id: circleId,
    p_preferred_name: "Hal",
    p_expected_version: null,
  });
  if (r.error) throw new Error(r.error.message);
  for (const section of [
    "identity_connection",
    "daily_support",
    "hearing_vision",
    "stressful_situations",
  ])
    await db.query(
      "insert into public.intake_forms (circle_id, section, status, submitted_at, created_by, source_type) values ($1, $2, 'submitted', now(), $3, 'caregiver')",
      [circleId, section, owner],
    );
}
const invite = (circleId: string) =>
  rpc("nonMember", "invite_member", {
    p_circle_id: circleId,
    p_role: "professional_helper",
    p_email: "new-helper@example.test",
  });
const addShift = (circleId: string) =>
  rpc("nonMember", "save_shift", {
    p_circle_id: circleId,
    p_shift_id: null,
    p_expected_version: null,
    p_shift_date: "2099-06-01",
    p_starts_at: "2099-06-01T08:00:00Z",
    p_ends_at: "2099-06-01T16:00:00Z",
    p_label: "Day",
    p_caregiver_ids: [h.people.nonMember.userId],
  });
const finishAudits = async (circleId: string) =>
  (
    await db.query(
      "select metadata from public.audit_log where action = 'owner_setup_finished' and record_id = $1",
      [circleId],
    )
  ).rows;
beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
});
afterAll(async () => {
  for (const id of made)
    await db?.query("delete from public.care_circles where id = $1", [id]);
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});
describe("a new owner goes through the steps in order (R15.8)", () => {
  let c: string;
  it("starts with only the circle done, and the profile next", async () => {
    c = await newCircle("New owner's circle");
    const p = await progress("nonMember", c);
    expect(p.required).toBe(true);
    expect(p.demo).toBe(false);
    expect(p.steps.map((s) => s.key)).toEqual([
      "circle",
      "profile",
      "caregivers",
      "schedule",
      "access",
    ]);
    expect(doneOf(p)).toEqual({
      circle: true,
      profile: false,
      caregivers: false,
      schedule: false,
      access: false,
    });
    expect(p.next).toBe("profile");
    expect(p.can_finish).toBe(false);
  });
  it("cannot finish while a required step is open", async () => {
    const r = await rpc("nonMember", "finish_owner_setup", { p_circle_id: c });
    expect(r.error?.hint).toBe("setup_steps_open");
    expect(await finishAudits(c)).toHaveLength(0);
  });
  it("a profile alone is not enough: the four Essentials sections must be sent too", async () => {
    await rpc("nonMember", "save_person_profile", {
      p_circle_id: c,
      p_preferred_name: "Hal",
      p_expected_version: null,
    });
    expect((await progress("nonMember", c)).next).toBe("profile");
  });
  it("after the Essentials, it comes back at the caregivers step", async () => {
    const owner = h.people.nonMember.userId;
    for (const section of [
      "identity_connection",
      "daily_support",
      "hearing_vision",
      "stressful_situations",
    ])
      await db.query(
        "insert into public.intake_forms (circle_id, section, status, submitted_at, created_by, source_type) values ($1, $2, 'submitted', now(), $3, 'caregiver')",
        [c, section, owner],
      );
    const p = await progress("nonMember", c);
    expect(doneOf(p).profile).toBe(true);
    expect(p.next).toBe("caregivers");
  });
  it("one invite link counts, before anyone has joined", async () => {
    expect((await invite(c)).error).toBeNull();
    expect((await progress("nonMember", c)).next).toBe("schedule");
  });
  it("one shift completes the schedule; access is optional, so the owner may finish", async () => {
    expect((await addShift(c)).error).toBeNull();
    const p = await progress("nonMember", c);
    expect(p.next).toBe("access");
    expect(p.can_finish).toBe(true);
    expect(p.required).toBe(true);
  });
  it("finishing writes one audit entry and the setup is no longer needed", async () => {
    const r = await rpc("nonMember", "finish_owner_setup", { p_circle_id: c });
    expect(r.error).toBeNull();
    const p = await progress("nonMember", c);
    expect(p.required).toBe(false);
    expect(p.finished_at).not.toBeNull();
    expect(p.next).toBeNull();
    expect(doneOf(p).access).toBe(true);
    expect(await finishAudits(c)).toHaveLength(1);
  });
  it("finishing again keeps the first time and writes no second entry", async () => {
    const before = (await progress("nonMember", c)).finished_at;
    const r = await rpc("nonMember", "finish_owner_setup", { p_circle_id: c });
    expect(r.error).toBeNull();
    expect((r.data as { finished_at: string }).finished_at).toBe(before);
    expect(await finishAudits(c)).toHaveLength(1);
  });
});
describe("a step done another way counts, and a cancelled invite does not", () => {
  it("a shift made before the invite still leaves the caregivers step open, and the owner resumes there", async () => {
    const c = await newCircle("Out of order");
    await essentialsDone(c);
    expect((await addShift(c)).error).toBeNull();
    const p = await progress("nonMember", c);
    expect(doneOf(p).schedule).toBe(true);
    expect(p.next).toBe("caregivers");
    expect(p.can_finish).toBe(false);
  });
  it("a cancelled invite link does not count", async () => {
    const c = await newCircle("Cancelled invite");
    expect((await invite(c)).error).toBeNull();
    const { rows } = await db.query(
      "select id from public.invitations where circle_id = $1",
      [c],
    );
    const r = await rpc("nonMember", "cancel_invitation", {
      p_invitation_id: rows[0].id,
    });
    expect(r.error).toBeNull();
    expect(doneOf(await progress("nonMember", c)).caregivers).toBe(false);
  });
  it("a circle that already has members has the caregivers step done", async () => {
    const p = await progress("owner", circle.circleId);
    expect(doneOf(p).caregivers).toBe(true);
    expect(p.required).toBe(true);
  });
});
describe("the seeded demo owner skips the setup", () => {
  it("a circle with a demo key never needs the setup", async () => {
    const c = await newCircle("Demo-like circle");
    await db.query(
      "update public.care_circles set demo_key = $1 where id = $2",
      [`test-${randomUUID().slice(0, 8)}`, c],
    );
    const p = await progress("nonMember", c);
    expect(p.demo).toBe(true);
    expect(p.required).toBe(false);
  });
});
describe("only the owner reads or finishes the setup", () => {
  it("every other role, and anyone outside, gets the same refusal", async () => {
    for (const persona of [
      "familyCaregiver",
      "professionalHelper",
      "removedMember",
      "nonMember",
    ] as const) {
      for (const fn of ["owner_setup_progress", "finish_owner_setup"]) {
        const r = await rpc(persona, fn, { p_circle_id: circle.circleId });
        expect(r.error?.message, `${persona} ${fn}`).toBe(
          "You don't have access.",
        );
      }
    }
    // The seeded circle's owner is not in the new owner's circles.
    const r = await rpc("owner", "owner_setup_progress", {
      p_circle_id: made[0],
    });
    expect(r.error?.message).toBe("You don't have access.");
    const missing = await rpc("owner", "owner_setup_progress", {
      p_circle_id: randomUUID(),
    });
    expect(missing.error?.message).toBe("You don't have access.");
  });
  it("the step helper itself cannot be called by app users", async () => {
    const r = await rpc("owner", "owner_setup_steps", {
      p_circle_id: circle.circleId,
    });
    expect(r.error).not.toBeNull();
  });
});
