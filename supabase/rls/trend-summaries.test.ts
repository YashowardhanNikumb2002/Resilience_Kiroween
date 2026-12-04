/**
 * Task 5.3: the trend_summaries cache (design "AI week summary", step 9, R8.13, R8.21, R2.6).
 * Done when: a helper reads no trend_summaries row, and neither does anyone outside the circle.
 * Also: only save_trend_summary() writes, only for someone who may see trends, only with the
 * circle's AI opt-in on, and one row per circle and period.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  createHarness,
  PERSONAS,
  seedCircle,
  type Harness,
  type Persona,
  type SeededCircle,
} from "./harness";

let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const OUTPUT = {
  summary: "{person} had good moments this week.",
  went_well: null,
  needs_change: null,
  times_of_day: null,
};
const rpc = (persona: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[persona].client.rpc(fn, args);
const save = (persona: Persona, hash = HASH_A, extra = {}) =>
  rpc(persona, "save_trend_summary", {
    p_circle_id: circle.circleId,
    p_period_start: "2026-11-24",
    p_period_end: "2026-11-30",
    p_facts_hash: hash,
    p_output: OUTPUT,
    p_ai_model_id: "gpt-6-luna",
    ...extra,
  });
const readCount = async (persona: Persona) => {
  const { data, error } = await h.people[persona].client
    .from("trend_summaries")
    .select("id, facts_hash")
    .eq("circle_id", circle.circleId);
  expect(error, persona).toBeNull();
  return data?.length ?? 0;
};
const setAi = async (on: boolean) => {
  const { rows } = await db.query(
    "select version from public.consents where circle_id = $1 and revoked_at is null",
    [circle.circleId],
  );
  const { error } = await rpc("owner", "save_consent", {
    p_circle_id: circle.circleId,
    p_expected_version: rows[0]?.version ?? null,
    p_decision_maker_type: "legal_decision_maker",
    p_assent_status: "given",
    p_purpose_care_coordination: true,
    p_purpose_personalized_guidance: true,
    p_allow_ai_assistance: on,
    p_allow_deidentified_trends: false,
  });
  if (error) throw new Error(`save_consent: ${error.message} (${error.hint})`);
};
const setTrends = async (persona: Persona, on: boolean) => {
  const { error } = await rpc("owner", "set_member_access", {
    p_circle_id: circle.circleId,
    p_user_id: h.people[persona].userId,
    p_changes: { can_see_trends: on },
  });
  if (error) throw new Error(`set_member_access: ${error.message}`);
};

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  await setAi(true);
  const { error } = await save("owner");
  if (error) throw new Error(`save_trend_summary: ${error.message}`);
}, 60_000);
afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("who reads trend_summaries (R8.13, R8.21)", () => {
  it("the owner and a family caregiver with Can see trends read the row; a helper and outsiders read none", async () => {
    const expected: Record<Persona, number> = {
      owner: 1,
      familyCaregiver: 1,
      // The seeded helper has Can see trends on, and still reads nothing: helpers keep counts.
      professionalHelper: 0,
      nonMember: 0,
      removedMember: 0,
    };
    for (const p of PERSONAS) expect(await readCount(p), p).toBe(expected[p]);
  });
  it("a family caregiver without Can see trends reads none and cannot write", async () => {
    await setTrends("familyCaregiver", false);
    try {
      expect(await readCount("familyCaregiver")).toBe(0);
      const { error } = await save("familyCaregiver");
      expect(error?.message).toBe("You don't have access.");
    } finally {
      await setTrends("familyCaregiver", true);
    }
  });
});

describe("who writes (design step 9)", () => {
  it("a helper and outsiders are refused by save_trend_summary()", async () => {
    for (const p of [
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as const) {
      const { error } = await save(p);
      expect(error?.message, p).toBe("You don't have access.");
    }
  });
  it("direct insert, update and delete are refused for everyone", async () => {
    for (const p of PERSONAS) {
      const t = h.people[p].client.from("trend_summaries");
      const ins = await t.insert({
        circle_id: circle.circleId,
        period_start: "2026-11-24",
        period_end: "2026-11-30",
        facts_hash: HASH_B,
        output: OUTPUT,
        ai_model_id: "x",
      });
      expect(ins.error, `${p} insert`).not.toBeNull();
      await t.update({ output: {} }).eq("circle_id", circle.circleId);
      await t.delete().eq("circle_id", circle.circleId);
    }
    const { rows } = await db.query(
      "select output from public.trend_summaries where circle_id = $1",
      [circle.circleId],
    );
    expect(rows).toEqual([{ output: OUTPUT }]);
  });
  it("with the AI opt-in off, nobody can write", async () => {
    await setAi(false);
    try {
      const { error } = await save("owner");
      expect(error?.message).toBe("You don't have access.");
      expect(error?.hint).toBe("ai_not_allowed");
    } finally {
      await setAi(true);
    }
  });
  it("bad values are refused", async () => {
    for (const extra of [
      { p_facts_hash: "not-a-hash" },
      { p_ai_model_id: "bad model id!" },
      { p_output: [] },
      { p_period_start: "2026-12-01" },
      { p_period_start: "2026-01-01" },
    ]) {
      const { error } = await save("owner", HASH_A, extra);
      expect(error?.code, JSON.stringify(extra)).toBe("22023");
    }
  });
  it("the same hash keeps one row; a new hash replaces the old row for that period", async () => {
    expect((await save("familyCaregiver", HASH_A)).error).toBeNull();
    const count = async () =>
      (
        await db.query(
          "select facts_hash from public.trend_summaries where circle_id = $1",
          [circle.circleId],
        )
      ).rows.map((r) => r.facts_hash);
    expect(await count()).toEqual([HASH_A]);
    expect((await save("owner", HASH_B)).error).toBeNull();
    expect(await count()).toEqual([HASH_B]);
  });
});
