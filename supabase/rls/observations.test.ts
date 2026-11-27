/**
 * Task 3.1: observation and behavior bar tables (R6.1, R6.2, R6.4, R6.7, R6.8, R14.3, R14.4,
 * R14.18). No API writes exist yet (3.2 and the ABC form add them), so rows go in through the
 * database connection, acting as a named person. Reads go through the real API.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { BEHAVIOR_TAGS, LABELS } from "../../src/content/standard-texts";
import {
  anonClient,
  createHarness,
  seedCircle,
  type Harness,
  type Persona,
  type SeededCircle,
} from "./harness";

let h: Harness;
let circle: SeededCircle;
let db: pg.Client;

/** Inserts one observation as `persona` and returns its id. */
async function observe(persona: Persona, fields: Record<string, unknown>) {
  const cols = [
    "circle_id",
    "client_id",
    "source_type",
    ...Object.keys(fields),
  ];
  const vals = [
    circle.circleId,
    randomUUID(),
    "caregiver",
    ...Object.values(fields),
  ];
  await db.query("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: h.people[persona].userId, role: "authenticated" }),
    ]);
    const { rows } = await db.query(
      `insert into public.abc_observations (${cols.join(", ")}) values (${vals.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
      vals,
    );
    await db.query("commit");
    return rows[0].id as string;
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
}, 30_000);

afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("a form save describes what happened; a bar save may not yet (R6.2, R14.3)", () => {
  it("accepts an empty-behavior row only from the bar (done-when)", async () => {
    await observe("familyCaregiver", { source: "bar", needs_finishing: true });
    await observe("familyCaregiver", { source: "bar", behavior: "" });
  });

  it("rejects an empty or blank behavior from the form (done-when)", async () => {
    for (const behavior of ["", "   ", "\n\t"]) {
      await expect(
        observe("familyCaregiver", { source: "form", behavior }),
        JSON.stringify(behavior),
      ).rejects.toThrow(/abc_observations_behavior_required_for_form/);
    }
    await expect(
      observe("familyCaregiver", { source: "form" }),
    ).rejects.toThrow(/abc_observations_behavior_required_for_form/);
  });

  it("accepts a form save that says what happened", async () => {
    await observe("familyCaregiver", {
      source: "form",
      antecedent: "Bath time, cold room.",
      behavior: "Said 'not now', pushed the towel away.",
      consequence: "Calmer after a warm towel.",
      outcome: "more_comfortable",
    });
  });

  it("a finished bar record must also say what happened before it leaves the bar source", async () => {
    const id = await observe("familyCaregiver", {
      source: "bar",
      needs_finishing: true,
    });
    await expect(
      db.query(
        "update public.abc_observations set source = 'form', needs_finishing = false where id = $1",
        [id],
      ),
    ).rejects.toThrow(/abc_observations_behavior_required_for_form/);
  });
});

describe("tags and the four checks (R6.4, R6.7, R14.18)", () => {
  it("has the R6.4 concern tags and the R14.18 positive tags, each with a label in src/content", async () => {
    const { rows } = await db.query(
      "select key, polarity, on_default_bar from public.behavior_tags order by sort_order",
    );
    const concern = rows
      .filter((r) => r.polarity === "concern")
      .map((r) => r.key);
    const positive = rows
      .filter((r) => r.polarity === "positive")
      .map((r) => r.key);
    expect(concern).toHaveLength(8);
    expect(positive).toEqual(
      expect.arrayContaining([
        "shared_a_laugh",
        "felt_close",
        "successful_reassurance",
        "enjoyable_activity",
      ]),
    );
    // Default bar: five concern and three positive tags (R14.18).
    const bar = rows.filter((r) => r.on_default_bar);
    expect(bar.filter((r) => r.polarity === "concern")).toHaveLength(5);
    expect(bar.filter((r) => r.polarity === "positive")).toHaveLength(3);
    // Every tag has its wording in one place, src/content (OI-13), with the same polarity.
    expect(
      Object.fromEntries(
        Object.entries(BEHAVIOR_TAGS).map(([k, v]) => [k, v.polarity]),
      ),
    ).toEqual(Object.fromEntries(rows.map((r) => [r.key, r.polarity])));
    expect(Object.keys(LABELS.causeCheckArea).sort()).toEqual([
      "approach",
      "body",
      "needs",
      "surroundings",
    ]);
  });

  it("no column stores a cause, a function, a diagnosis or a score (R6.7, R14.12)", async () => {
    const { rows } = await db.query(
      "select table_name, column_name from information_schema.columns where table_schema = 'public' and table_name in ('abc_observations', 'abc_observation_tags', 'abc_cause_checks', 'review_flags')",
    );
    for (const { table_name, column_name } of rows)
      expect(column_name, table_name).not.toMatch(
        /cause|function|diagnos|score|severity|risk|stage/,
      );
  });

  it("a tag or a check cannot point at another circle's observation", async () => {
    const id = await observe("owner", {
      source: "form",
      behavior: "Paced the hall.",
    });
    const other = (
      await db.query(
        "insert into public.care_circles (name, time_zone, created_by) values ('Other circle (test)', 'UTC', $1) returning id",
        [h.people.owner.userId],
      )
    ).rows[0].id;
    try {
      await expect(
        db.query(
          "insert into public.abc_observation_tags (abc_id, tag_key, circle_id) values ($1, 'agitation', $2)",
          [id, other],
        ),
      ).rejects.toThrow(/same care circle/);
      await expect(
        db.query(
          "insert into public.abc_cause_checks (observation_id, circle_id, area, item_key, source_type, created_by, updated_by) values ($1, $2, 'body', 'in_pain', 'caregiver', $3, $3)",
          [id, other, h.people.owner.userId],
        ),
      ).rejects.toThrow(/same care circle/);
    } finally {
      await db.query("delete from public.care_circles where id = $1", [other]);
    }
  });

  it("only one open Pattern noticed card per tag", async () => {
    const add =
      "insert into public.review_flags (circle_id, kind, tag_key, window_days, threshold) values ($1, 'bar_add', 'shared_a_laugh', 7, 4)";
    await db.query(add, [circle.circleId]);
    await expect(db.query(add, [circle.circleId])).rejects.toThrow(
      /review_flags_one_open/,
    );
    await db.query(
      "update public.review_flags set dismissed_by = $2, dismissed_at = now() where circle_id = $1 and tag_key = 'shared_a_laugh'",
      [circle.circleId, h.people.owner.userId],
    );
    await db.query(add, [circle.circleId]);
  });
});

describe("who reads (matrix 1.6)", () => {
  it("owners and family caregivers read every observation; a helper reads only their own", async () => {
    const mine = await observe("professionalHelper", {
      source: "bar",
      needs_finishing: true,
    });
    const theirs = await observe("familyCaregiver", {
      source: "form",
      behavior: "Asked for his wife.",
    });
    const read = async (p: Persona) =>
      (
        (
          await h.people[p].client
            .from("abc_observations")
            .select("id")
            .in("id", [mine, theirs])
        ).data ?? []
      )
        .map((r) => r.id)
        .sort();
    expect(await read("owner")).toEqual([mine, theirs].sort());
    expect(await read("familyCaregiver")).toEqual([mine, theirs].sort());
    expect(await read("professionalHelper")).toEqual([mine]);
    expect(await read("nonMember")).toEqual([]);
    expect(await read("removedMember")).toEqual([]);
  });

  it("every signed-in person reads the tag list; a signed-out visitor reads nothing", async () => {
    const { data } = await h.people.nonMember.client
      .from("behavior_tags")
      .select("key");
    expect(data!.length).toBe(12);
    const anon = await anonClient(h.stack).from("behavior_tags").select("key");
    expect(anon.data ?? []).toEqual([]);
  });

  it("nobody writes directly through the API yet", async () => {
    const { error } = await h.people.owner.client
      .from("abc_observations")
      .insert({
        circle_id: circle.circleId,
        client_id: randomUUID(),
        source: "form",
        behavior: "x",
      });
    expect(error?.code).toBe("42501");
  });
});
