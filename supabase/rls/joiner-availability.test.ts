/**
 * Task 1.12, OD-44, R15.9: a joining caregiver's own availability, at the database layer. The
 * onboarding step and the More page are on the 2.4 branch (#113); these tests check the done-when
 * rules those screens rely on: a newly joined helper saves their own, the owner sees it, another
 * member can neither read nor change it, and skipping it blocks nothing.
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
const rpc = (persona: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[persona].client.rpc(fn, args);
const save = (
  persona: Persona,
  slots: unknown,
  limits: string | null,
  version: number | null,
) =>
  rpc(persona, "save_my_availability", {
    p_circle_id: circle.circleId,
    p_days_and_hours: slots,
    p_limits: limits,
    p_expected_version: version,
  });
const rowOf = async (persona: Persona) =>
  (
    await db.query(
      "select * from public.caregiver_availability where circle_id = $1 and member_id = $2",
      [circle.circleId, h.people[persona].userId],
    )
  ).rows[0];
const readsHelperRow = async (persona: Persona) =>
  (
    (
      await h.people[persona].client
        .from("caregiver_availability")
        .select("id")
        .eq("circle_id", circle.circleId)
        .eq("member_id", h.people.professionalHelper.userId)
    ).data ?? []
  ).length;
const mornings = [
  { days: ["mon", "tue", "wed", "thu", "fri"], from: "07:00", to: "11:00" },
];
beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
});
afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});
describe("skipping availability blocks nothing (R15.9)", () => {
  it("a helper with no availability finishes onboarding", async () => {
    expect(await rowOf("professionalHelper")).toBeUndefined();
    for (const part of [
      "understand_change",
      "support_a_choice",
      "notice_context",
      "coordinate_care",
    ]) {
      const r = await rpc("professionalHelper", "complete_onboarding_part", {
        p_part: part,
      });
      expect(r.error, part).toBeNull();
    }
    const done = await rpc("professionalHelper", "my_onboarding_complete", {});
    expect(done.data).toBe(true);
  });
  it("and is still a full member who reads their care circle", async () => {
    const { data } = await h.people.professionalHelper.client
      .from("care_circles")
      .select("id")
      .eq("id", circle.circleId);
    expect(data ?? []).toHaveLength(1);
  });
});
describe("a newly joined helper saves their own availability", () => {
  it("saves days, hours and limits; the owner sees them", async () => {
    const r = await save("professionalHelper", mornings, "No lifting.", null);
    expect(r.error).toBeNull();
    const row = await rowOf("professionalHelper");
    expect(row.days_and_hours).toEqual(mornings);
    expect(row.limits).toBe("No lifting.");
    expect(row.created_by).toBe(h.people.professionalHelper.userId);
    expect(await readsHelperRow("owner")).toBe(1);
    expect(await readsHelperRow("professionalHelper")).toBe(1);
  });
  it("edits it later with the version it opened", async () => {
    const v = (await rowOf("professionalHelper")).version;
    const r = await save("professionalHelper", mornings, null, v);
    expect(r.error).toBeNull();
    const row = await rowOf("professionalHelper");
    expect(row.limits).toBeNull();
    expect(row.version).toBe(v + 1);
    const stale = await save("professionalHelper", mornings, "Old", v);
    expect(stale.error?.message).toBe(
      "This record changed since it was opened.",
    );
  });
});
describe("another member can neither read nor change it", () => {
  it("a family caregiver and people outside read nothing of the helper's row", async () => {
    for (const persona of [
      "familyCaregiver",
      "nonMember",
      "removedMember",
    ] as const)
      expect(await readsHelperRow(persona), persona).toBe(0);
  });
  it("saving as another member writes only that member's own row", async () => {
    const before = await rowOf("professionalHelper");
    const r = await save(
      "familyCaregiver",
      [{ days: ["sat"], from: "09:00", to: "12:00" }],
      null,
      null,
    );
    expect(r.error).toBeNull();
    const after = await rowOf("professionalHelper");
    expect(after.days_and_hours).toEqual(before.days_and_hours);
    expect(after.version).toBe(before.version);
    expect((await rowOf("familyCaregiver")).days_and_hours).toEqual([
      { days: ["sat"], from: "09:00", to: "12:00" },
    ]);
  });
  it("nobody changes a row directly, not even the owner or the helper", async () => {
    for (const persona of [
      "owner",
      "familyCaregiver",
      "professionalHelper",
    ] as const) {
      const r = await h.people[persona].client
        .from("caregiver_availability")
        .update({ limits: "Changed directly" })
        .eq("member_id", h.people.professionalHelper.userId);
      expect(r.error?.code, persona).toBe("42501");
    }
    expect((await rowOf("professionalHelper")).limits).toBeNull();
  });
  it("people outside the circle cannot save in it", async () => {
    for (const persona of ["nonMember", "removedMember"] as const) {
      const r = await save(persona, mornings, null, null);
      expect(r.error?.message, persona).toBe("You don't have access.");
    }
  });
});
