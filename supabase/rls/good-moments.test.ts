/**
 * good_moments_v (task 3.10's database half, OD-38, R14.11, R5.15), with the persona checks task
 * 3.8 asks for: a professional helper reads only their own good moments, as with ABC records.
 *
 * Observations go in through the database connection, acting as a named person.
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
async function observe(
  persona: Persona,
  tags: string[],
  note: string | null,
): Promise<string> {
  await db.query("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: h.people[persona].userId, role: "authenticated" }),
    ]);
    const { rows } = await db.query(
      "insert into public.abc_observations (circle_id, client_id, source, consequence, source_type) values ($1, $2, 'bar', $3, 'caregiver') returning id",
      [circle.circleId, randomUUID(), note],
    );
    for (const tag of tags)
      await db.query(
        "insert into public.abc_observation_tags (abc_id, tag_key, circle_id) values ($1, $2, $3)",
        [rows[0].id, tag, circle.circleId],
      );
    await db.query("commit");
    return rows[0].id;
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}
const read = async (p: Persona) =>
  ((
    await h.people[p].client
      .from("good_moments_v")
      .select("id, tag_key, note, author_id")
      .eq("circle_id", circle.circleId)
  ).data ?? []) as {
    id: string;
    tag_key: string;
    note: string | null;
    author_id: string;
  }[];

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  ids.family = await observe(
    "familyCaregiver",
    ["felt_close"],
    "Looked at his bus photos together.",
  );
  ids.helper = await observe(
    "professionalHelper",
    ["enjoyable_activity", "shared_a_laugh"],
    null,
  );
  ids.concern = await observe(
    "familyCaregiver",
    ["agitation"],
    "Upset at the door.",
  );
}, 60_000);

afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("good_moments_v", () => {
  it("lists positive tags only, one row per tag, with the 'What helped?' note and its author", async () => {
    const rows = await read("owner");
    expect(rows.map((r) => [r.id, r.tag_key]).sort()).toEqual(
      [
        [ids.family, "felt_close"],
        [ids.helper, "enjoyable_activity"],
        [ids.helper, "shared_a_laugh"],
      ].sort(),
    );
    expect(rows.find((r) => r.id === ids.family)).toMatchObject({
      note: "Looked at his bus photos together.",
      author_id: h.people.familyCaregiver.userId,
    });
    expect(rows.some((r) => r.id === ids.concern)).toBe(false);
  });
  it("owners and family caregivers read every good moment; a professional helper only their own (3.8)", async () => {
    expect(await read("familyCaregiver")).toHaveLength(3);
    const helper = await read("professionalHelper");
    expect(new Set(helper.map((r) => r.id))).toEqual(new Set([ids.helper]));
  });
  it("outsiders read nothing, and nobody writes through the view", async () => {
    for (const p of ["nonMember", "removedMember"] as Persona[])
      expect(await read(p), p).toEqual([]);
    const { error } = await h.people.owner.client
      .from("good_moments_v")
      .insert({ circle_id: circle.circleId });
    expect(error).not.toBeNull();
  });
  it("has no photo column, and the view runs as the caller", async () => {
    const { rows } = await db.query(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'good_moments_v' order by column_name",
    );
    expect(rows.map((r) => r.column_name)).toEqual([
      "author_id",
      "circle_id",
      "id",
      "note",
      "observed_at",
      "shift_id",
      "tag_key",
    ]);
  });
});
