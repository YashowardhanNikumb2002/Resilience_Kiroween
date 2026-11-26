/**
 * Task 1.3: provenance and edit history.
 *
 * The done-when names a profile field, but profile tables come in task 1.6. These tests check
 * the same triggers on `consents`, the first table on the design's history list. When 1.6 adds
 * `profile_fields`, it attaches the same triggers and adds a profile case here.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  createHarness,
  seedCircle,
  serviceClient,
  type Harness,
  type Persona,
  type SeededCircle,
} from "./harness";

let h: Harness;
let circle: SeededCircle;
let db: pg.Client;

interface Consent {
  id: string;
  created_by: string;
  created_at: string;
  source_type: string;
  updated_by: string;
  updated_at: string;
  version: number;
  allow_ai_assistance: boolean;
}

/** Runs SQL as the given person: their role and token claims, inside one transaction. */
async function asPerson<T>(
  persona: Persona,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  await db.query("begin");
  try {
    await db.query("select set_config('role', 'authenticated', true)");
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: h.people[persona].userId, role: "authenticated" }),
    ]);
    const { rows } = await db.query(sql, params);
    await db.query("commit");
    return rows as T[];
  } catch (error) {
    await db.query("rollback");
    throw error;
  }
}

async function consent(): Promise<Consent> {
  const { rows } = await db.query<Consent>(
    "select * from public.consents where circle_id = $1",
    [circle.circleId],
  );
  return rows[0];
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

describe("provenance on insert (section 4.3)", () => {
  it("records author, time, source type and version 1", async () => {
    const c = await consent();
    expect(c).toMatchObject({
      created_by: h.people.owner.userId,
      updated_by: h.people.owner.userId,
      source_type: "seed",
      version: 1,
    });
    expect(c.created_at).toBeTruthy();
  });

  it("a signed-in person is always the author, whatever they send", async () => {
    // Direct writes are refused for app roles (1.1), so this checks the trigger itself by
    // inserting as the owner with the table grant added inside a rolled-back transaction.
    await db.query("begin");
    try {
      await db.query("grant insert on public.consents to authenticated");
      await db.query(
        "create policy tmp_insert on public.consents for insert to authenticated with check (true)",
      );
      await db.query("select set_config('role', 'authenticated', true)");
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: h.people.owner.userId, role: "authenticated" }),
      ]);
      const { rows } = await db.query(
        `insert into public.consents (circle_id, given_by, created_by, source_type, decision_maker_type,
           assent_status, consent_date, purpose_care_coordination, purpose_personalized_guidance, revoked_at)
         values ($1, $2, $3, 'caregiver', 'person', 'given', current_date, true, true, now())
         returning created_by, version`,
        [
          circle.circleId,
          h.people.owner.userId,
          h.people.familyCaregiver.userId,
        ],
      );
      expect(rows[0]).toEqual({
        created_by: h.people.owner.userId,
        version: 1,
      });
    } finally {
      await db.query("rollback");
    }
  });

  it("a record without an author is refused", async () => {
    await expect(
      db.query(
        `insert into public.consents (circle_id, given_by, source_type, decision_maker_type, assent_status,
           consent_date, purpose_care_coordination, purpose_personalized_guidance)
         values ($1, $2, 'seed', 'person', 'given', current_date, true, true)`,
        [circle.circleId, h.people.owner.userId],
      ),
    ).rejects.toThrow(/needs an author/);
  });
});

describe("edit history (R3.3, done-when on consents)", () => {
  it("an edit keeps the previous value readable, with editor and time", async () => {
    const before = await consent();
    await db.query(
      "update public.consents set allow_ai_assistance = true, updated_by = $2, version = $3 where id = $1",
      [before.id, h.people.familyCaregiver.userId, before.version],
    );
    const after = await consent();
    expect(after).toMatchObject({
      allow_ai_assistance: true,
      version: 2,
      updated_by: h.people.familyCaregiver.userId,
      created_by: before.created_by,
    });
    expect(after.created_at).toEqual(before.created_at);

    const history = await asPerson<{
      version: number;
      data: Consent;
      changed_by: string;
      changed_at: string;
    }>(
      "owner",
      "select version, data, changed_by, changed_at from public.record_versions where table_name = 'consents' and record_id = $1",
      [before.id],
    );
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      version: 1,
      changed_by: h.people.familyCaregiver.userId,
      data: { allow_ai_assistance: false, version: 1 },
    });
    expect(history[0].changed_at).toBeTruthy();
  });

  it("an edit based on an old version is refused (E-5)", async () => {
    const c = await consent();
    await expect(
      db.query(
        "update public.consents set allow_ai_assistance = false, version = $2 where id = $1",
        [c.id, c.version - 1],
      ),
    ).rejects.toThrow(/changed since it was opened/);
    expect((await consent()).version).toBe(c.version);
  });

  it("created_by and created_at cannot be changed", async () => {
    const c = await consent();
    await db.query(
      "update public.consents set created_by = $2, created_at = now() - interval '1 year', version = $3 where id = $1",
      [c.id, h.people.nonMember.userId, c.version],
    );
    const after = await consent();
    expect(after.created_by).toBe(c.created_by);
    expect(after.created_at).toEqual(c.created_at);
  });

  it("an update that changes nothing writes no version", async () => {
    const count = async () =>
      (
        await db.query(
          "select count(*)::int as n from public.record_versions where record_id = $1",
          [(await consent()).id],
        )
      ).rows[0].n as number;
    const before = await count();
    const c = await consent();
    await db.query(
      "update public.consents set allow_ai_assistance = allow_ai_assistance, version = $2 where id = $1",
      [c.id, c.version],
    );
    expect(await count()).toBe(before);
  });
});

/**
 * Runs SQL as a signed-in person with a temporary write grant and policy on consents, inside a
 * transaction that is always rolled back. App roles cannot write consents directly (1.1), so this
 * is how the triggers are tested against a real signed-in person.
 */
async function asPersonWithWrite<T>(
  persona: Persona,
  sql: string,
  params: unknown[] = [],
) {
  await db.query("begin");
  try {
    await db.query("grant insert, update on public.consents to authenticated");
    await db.query(
      "create policy tmp_write_i on public.consents for insert to authenticated with check (true)",
    );
    await db.query(
      "create policy tmp_write_u on public.consents for update to authenticated using (true)",
    );
    await db.query("select set_config('role', 'authenticated', true)");
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: h.people[persona].userId, role: "authenticated" }),
    ]);
    return (await db.query(sql, params)).rows as T[];
  } finally {
    await db.query("rollback");
  }
}

describe("source type and editor cannot be faked (review on PR #21)", () => {
  for (const source of [
    "clinician_summary",
    "clinician_recommendation",
    "seed",
  ]) {
    it(`a signed-in person cannot create a record with source ${source}`, async () => {
      await expect(
        asPersonWithWrite(
          "owner",
          `insert into public.consents (circle_id, given_by, source_type, decision_maker_type, assent_status,
             consent_date, purpose_care_coordination, purpose_personalized_guidance)
           values ($1, $2, $3, 'person', 'given', current_date, true, true)`,
          [circle.circleId, h.people.owner.userId, source],
        ),
      ).rejects.toThrow(/can only be set by the system/);
    });
  }

  it("an edit cannot change the source type", async () => {
    const c = await consent();
    const rows = await asPersonWithWrite<{ source_type: string }>(
      "owner",
      "update public.consents set source_type = 'clinician_summary', allow_deidentified_trends = true, version = $2 where id = $1 returning source_type",
      [c.id, c.version],
    );
    expect(rows[0].source_type).toBe(c.source_type);
  });

  it("a signed-in editor is recorded, whatever updated_by they send", async () => {
    const c = await consent();
    const rows = await asPersonWithWrite<{ updated_by: string }>(
      "owner",
      "update public.consents set allow_deidentified_trends = not allow_deidentified_trends, updated_by = $2, version = $3 where id = $1 returning updated_by",
      [c.id, h.people.nonMember.userId, c.version],
    );
    expect(rows[0].updated_by).toBe(h.people.owner.userId);
  });

  it("a no-op update keeps the version", async () => {
    const c = await consent();
    await db.query(
      "update public.consents set allow_ai_assistance = allow_ai_assistance, version = $2 where id = $1",
      [c.id, c.version],
    );
    expect((await consent()).version).toBe(c.version);
  });
});

describe("who reads history", () => {
  it("consent history follows the consent rule: the owner only", async () => {
    for (const persona of Object.keys(h.people) as Persona[]) {
      const { data, error } = await h.people[persona].client
        .from("record_versions")
        .select("id")
        .eq("circle_id", circle.circleId);
      expect(error).toBeNull();
      if (persona === "owner") expect(data!.length).toBeGreaterThan(0);
      else expect(data, persona).toHaveLength(0);
    }
  });

  it("history of a table not yet listed is readable by nobody", async () => {
    await db.query(
      `insert into public.record_versions (circle_id, table_name, record_id, version, data, change_kind)
       values ($1, 'not_listed_yet', gen_random_uuid(), 1, '{}', 'update')`,
      [circle.circleId],
    );
    const { data } = await h.people.owner.client
      .from("record_versions")
      .select("id")
      .eq("table_name", "not_listed_yet");
    expect(data).toHaveLength(0);
  });
});

describe("history is append-only for every role", () => {
  it("postgres and the service role cannot change or delete versions", async () => {
    await expect(
      db.query(
        "update public.record_versions set version = 99 where circle_id = $1",
        [circle.circleId],
      ),
    ).rejects.toThrow(/cannot be changed or deleted/);
    await expect(db.query("truncate public.record_versions")).rejects.toThrow(
      /cannot be changed or deleted/,
    );
    const del = await serviceClient(h.stack)
      .from("record_versions")
      .delete()
      .eq("circle_id", circle.circleId);
    expect(del.error?.message).toMatch(/cannot be changed or deleted/);
  });

  it("signed-in users cannot write history", async () => {
    const ins = await h.people.owner.client.from("record_versions").insert({
      circle_id: circle.circleId,
      table_name: "consents",
      record_id: circle.circleId,
      version: 1,
      data: {},
      change_kind: "update",
    });
    expect(ins.error?.code).toBe("42501");
  });
});
