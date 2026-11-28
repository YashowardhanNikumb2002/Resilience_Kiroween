/**
 * Task 1.9: property-based tests for access, against the real local database (design properties
 * 2, 9 and 13). fast-check chooses the tables, people, ids, text and sequences of member changes;
 * every request goes through the API as a signed-in person.
 *
 * On failure fast-check prints a seed and the shortest failing case. Rerun one case with
 * FC_SEED=<seed> npm run db:test:rls.
 */
import fc from "fast-check";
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
const TOKEN = "ZQXSENTINEL";
const seed = process.env.FC_SEED ? Number(process.env.FC_SEED) : undefined;
const opts = (numRuns: number) => ({ numRuns, seed, endOnFailure: true });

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
  for (const [group, key] of [
    ["identity_connection", "what_matters_to_me"],
    ["daily_support", "hearing"],
    ["known_context", "past_distress"],
  ]) {
    await must("owner", "save_profile_field", {
      p_circle_id: c,
      p_group: group,
      p_field_key: key,
      p_value_text: "Fictional value.",
      p_expected_version: null,
    });
  }
  await must("owner", "save_clinician_instruction", {
    p_circle_id: c,
    p_instruction_id: null,
    p_kind: "appointment",
    p_title: "Memory clinic",
    p_details: "Every third Tuesday.",
    p_recommended_by: "Dr. Patel's office (fictional)",
    p_recommended_on: "2026-11-01",
    p_expected_version: null,
  });
}, 60_000);

afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

const CIRCLE_TABLES = [
  "care_circles",
  "memberships",
  "invitations",
  "consents",
  "audit_log",
  "record_versions",
  "person_profiles",
  "profile_fields",
  "clinician_instructions",
] as const;
const keyColumn = (t: string) => (t === "care_circles" ? "id" : "circle_id");
const ID_TABLES = CIRCLE_TABLES.filter(
  (t) => t !== "audit_log" && t !== "record_versions",
);

async function realId(table: string): Promise<string> {
  const { rows } = await db.query(
    `select id from public.${table} where ${keyColumn(table)} = $1 limit 1`,
    [circle.circleId],
  );
  return rows[0].id;
}

// ---------------------------------------------------------------------------------------------
describe("Property 2 (B): outsiders read nothing, and cannot tell what exists (2.2, 2.3, E-3)", () => {
  it("for any circle table, any outsider and any id, a real and a random id get the same answer", async () => {
    const reals: Record<string, string> = {};
    for (const t of ID_TABLES) reals[t] = await realId(t);
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...ID_TABLES),
        fc.constantFrom<Persona>("nonMember", "removedMember"),
        fc.uuid(),
        async (table, persona, randomId) => {
          const client = h.people[persona].client;
          const cols = table === "invitations" ? "id" : "*";
          const a = await client
            .from(table)
            .select(cols)
            .eq("id", reals[table]);
          const b = await client.from(table).select(cols).eq("id", randomId);
          expect({ data: a.data, error: a.error, status: a.status }).toEqual({
            data: [],
            error: null,
            status: 200,
          });
          expect({ data: b.data, error: b.error, status: b.status }).toEqual({
            data: a.data,
            error: a.error,
            status: a.status,
          });
        },
      ),
      opts(60),
    );
  });

  it("for any write function and any record id, an outsider gets the one plain refusal", async () => {
    const reals = {
      membership: await realId("memberships"),
      field: await realId("profile_fields"),
    };
    const calls = (id: string, c: string) =>
      [
        ["remove_member", { p_membership_id: id }],
        ["change_role", { p_membership_id: id, p_role: "owner" }],
        [
          "set_profile_field_sharing",
          {
            p_field_id: id,
            p_helper_visible: true,
            p_usable_for_guidance: true,
            p_expected_version: 1,
          },
        ],
        [
          "invite_member",
          { p_circle_id: c, p_role: "owner", p_email: "prop@example.test" },
        ],
        [
          "save_profile_field",
          {
            p_circle_id: c,
            p_group: "identity_connection",
            p_field_key: "x",
            p_value_text: "x",
            p_expected_version: null,
          },
        ],
        [
          "save_clinician_instruction",
          {
            p_circle_id: c,
            p_instruction_id: null,
            p_kind: "dietary",
            p_title: "x",
            p_details: "x",
            p_recommended_by: "Dr. Patel's office (fictional)",
            p_recommended_on: "2026-11-01",
            p_expected_version: null,
          },
        ],
      ] as const;
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom<Persona>("nonMember", "removedMember"),
        fc.oneof(
          fc.uuid(),
          fc.constant(reals.membership),
          fc.constant(reals.field),
        ),
        fc.oneof(fc.uuid(), fc.constant(circle.circleId)),
        fc.nat({ max: 5 }),
        async (persona, id, circleId, i) => {
          const [fn, args] = calls(id, circleId)[i];
          const { data, error } = await rpc(persona, fn, args);
          expect(data).toBeNull();
          expect(error?.message).toBe("You don't have access.");
          expect(error?.code).toBe("42501");
        },
      ),
      opts(60),
    );
  });
});

// ---------------------------------------------------------------------------------------------
describe("Property 9 (I): the audit log is append-only and holds no free text (2.8, 2.9)", () => {
  it("for any text saved in the profile, no audit entry contains it, and each save writes one entry", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ unit: "grapheme", maxLength: 60 }),
        fc.constantFrom(
          "identity_connection",
          "daily_support",
          "known_context",
          "strengths_goals",
        ),
        fc.stringMatching(/^[a-z][a-z0-9_]{0,15}$/),
        async (text, group, key) => {
          const value = `${text}${TOKEN}`;
          const before =
            (await db.query("select max(id) as m from public.audit_log"))
              .rows[0].m ?? 0;
          const current = await db.query(
            'select version, value_text, "group" from public.profile_fields where circle_id = $1 and field_key = $2',
            [circle.circleId, `p_${key}`],
          );
          await must("owner", "save_profile_field", {
            p_circle_id: circle.circleId,
            p_group: group,
            p_field_key: `p_${key}`,
            p_value_text: value,
            p_expected_version: current.rows[0]?.version ?? null,
          });
          const { rows } = await db.query(
            "select action, metadata from public.audit_log where id > $1",
            [before],
          );
          expect(JSON.stringify(rows).toUpperCase()).not.toContain(TOKEN);
          // A save that changes the text or the group writes exactly one entry; one that repeats
          // both changes nothing and writes none (review on #26). The group counts too: fast-check
          // found a case (seed -327617719) where the same key and text moved to another group.
          const changed =
            current.rows[0]?.value_text !== value ||
            current.rows[0]?.group !== group;
          expect(rows.filter((r) => r.action === "profile_edited").length).toBe(
            changed ? 1 : 0,
          );
        },
      ),
      opts(40),
    );
  });

  it("for any update or delete by the table owner, the log does not change (the service role: audit.test.ts)", async () => {
    const snapshot = async () =>
      (
        await db.query(
          "select md5(string_agg(t::text, ',' order by id)) as h from public.audit_log t",
        )
      ).rows[0].h;
    const before = await snapshot();
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(
          "update public.audit_log set metadata = '{}'::jsonb",
          "update public.audit_log set actor_id = null",
          "update public.audit_log set action = 'sign_in'",
          "delete from public.audit_log",
          "truncate public.audit_log",
        ),
        fc.oneof(
          fc.constant(""),
          fc.constant(" where circle_id is null"),
          fc.uuid().map((u) => ` where circle_id = '${u}'`),
        ),
        async (stmt, where) => {
          const sql = stmt.startsWith("truncate") ? stmt : stmt + where;
          const r = await db.query(sql).then(
            (x) => x.rowCount,
            (e: Error) => e.message,
          );
          // Either it touched no row, or it was refused.
          expect(
            r === 0 || /cannot be changed or deleted/.test(String(r)),
          ).toBe(true);
        },
      ),
      opts(30),
    );
    expect(await snapshot()).toBe(before);
  });
});

// ---------------------------------------------------------------------------------------------
// Property 13 (M): model-based. fast-check runs random sequences of invites, role changes,
// removals and reads. The model says who is an active member with which role; after every step,
// each person's real reads must match the model. Earlier entries must stay attributed.
type Role = "owner" | "family_caregiver" | "professional_helper";
type Model = { active: Map<Persona, Role>; removedOnce: Set<Persona> };
type Real = Record<string, never>;
const CANDIDATES: Persona[] = [
  "familyCaregiver",
  "professionalHelper",
  "nonMember",
  "removedMember",
];

async function membershipIdOf(p: Persona): Promise<string> {
  const { rows } = await db.query(
    "select id from public.memberships where circle_id = $1 and user_id = $2 and removed_at is null",
    [circle.circleId, h.people[p].userId],
  );
  return rows[0].id;
}

class Join implements fc.AsyncCommand<Model, Real> {
  constructor(
    readonly p: Persona,
    readonly role: Role,
  ) {}
  check = (m: Readonly<Model>) => !m.active.has(this.p);
  async run(m: Model) {
    const code = await must("owner", "invite_member", {
      p_circle_id: circle.circleId,
      p_role: this.role,
      p_email: h.people[this.p].email,
    });
    await must(this.p, "accept_invitation", { p_code: code });
    m.active.set(this.p, this.role);
  }
  toString = () => `join(${this.p}, ${this.role})`;
}
class Remove implements fc.AsyncCommand<Model, Real> {
  constructor(readonly p: Persona) {}
  check = (m: Readonly<Model>) => m.active.has(this.p);
  async run(m: Model) {
    await must("owner", "remove_member", {
      p_membership_id: await membershipIdOf(this.p),
    });
    m.active.delete(this.p);
    m.removedOnce.add(this.p);
  }
  toString = () => `remove(${this.p})`;
}
class ChangeRole implements fc.AsyncCommand<Model, Real> {
  constructor(
    readonly p: Persona,
    readonly role: Role,
  ) {}
  check = (m: Readonly<Model>) => m.active.has(this.p);
  async run(m: Model) {
    await must("owner", "change_role", {
      p_membership_id: await membershipIdOf(this.p),
      p_role: this.role,
    });
    m.active.set(this.p, this.role);
  }
  toString = () => `role(${this.p}, ${this.role})`;
}
class Read implements fc.AsyncCommand<Model, Real> {
  constructor(readonly p: Persona) {}
  check = () => true;
  async run(m: Model) {
    const role = m.active.get(this.p);
    const client = h.people[this.p].client;
    const count = async (t: string) =>
      (
        await client
          .from(t)
          .select(t === "invitations" ? "id" : "*")
          .eq(keyColumn(t), circle.circleId)
      ).data?.length ?? -1;
    expect(await count("care_circles"), `${this} care_circles`).toBe(
      role ? 1 : 0,
    );
    expect(await count("person_profiles"), `${this} person_profiles`).toBe(
      role ? 1 : 0,
    );
    expect(
      await count("clinician_instructions"),
      `${this} clinician_instructions`,
    ).toBe(role ? 1 : 0);
    // 3 fields from setup; helpers see the 2 not in "Known context". Property 9 adds more fields,
    // so compare against the database's own counts.
    const all = Number(
      (
        await db.query(
          "select count(*) from public.profile_fields where circle_id = $1",
          [circle.circleId],
        )
      ).rows[0].count,
    );
    const visible = Number(
      (
        await db.query(
          "select count(*) from public.profile_fields where circle_id = $1 and helper_visible and review_status = 'confirmed'",
          [circle.circleId],
        )
      ).rows[0].count,
    );
    const fields =
      role === "owner" || role === "family_caregiver"
        ? all
        : role === "professional_helper"
          ? visible
          : 0;
    expect(await count("profile_fields"), `${this} profile_fields`).toBe(
      fields,
    );
    expect((await count("invitations")) > 0, `${this} invitations`).toBe(
      role === "owner",
    );
    // Role-based reads that change with a role change (review on #26): owners and family
    // caregivers see every membership row, a helper only their own; consents and the circle's
    // audit entries are owner only.
    const dbCount = async (sql: string) =>
      Number((await db.query(sql, [circle.circleId])).rows[0].count);
    const allMemberships = await dbCount(
      "select count(*) from public.memberships where circle_id = $1",
    );
    expect(await count("memberships"), `${this} memberships`).toBe(
      role === "owner" || role === "family_caregiver"
        ? allMemberships
        : role === "professional_helper"
          ? 1
          : 0,
    );
    expect(await count("consents"), `${this} consents`).toBe(
      role === "owner"
        ? await dbCount(
            "select count(*) from public.consents where circle_id = $1",
          )
        : 0,
    );
    expect((await count("audit_log")) > 0, `${this} audit_log`).toBe(
      role === "owner",
    );
    // Earlier entries stay attributed: every past membership row of a removed person is kept.
    if (m.removedOnce.has(this.p)) {
      const { rows } = await db.query(
        "select count(*) from public.memberships where circle_id = $1 and user_id = $2 and removed_at is not null and removed_by is not null",
        [circle.circleId, h.people[this.p].userId],
      );
      expect(Number(rows[0].count), `${this} attribution`).toBeGreaterThan(0);
    }
  }
  toString = () => `read(${this.p})`;
}

describe("Property 13 (M): removal is immediate and non-destructive (2.5)", () => {
  it("for any sequence of joins, role changes, removals and reads, each person sees exactly what the model allows", async () => {
    const persona = fc.constantFrom(...CANDIDATES);
    const role = fc.constantFrom<Role>(
      "owner",
      "family_caregiver",
      "professional_helper",
    );
    const commands = [
      fc.tuple(persona, role).map(([p, r]) => new Join(p, r)),
      persona.map((p) => new Remove(p)),
      fc.tuple(persona, role).map(([p, r]) => new ChangeRole(p, r)),
      persona.map((p) => new Read(p)),
      persona.map((p) => new Read(p)),
    ];
    await fc.assert(
      fc.asyncProperty(
        fc.commands(commands, { maxCommands: 10 }),
        async (cmds) => {
          // Start every run from the same state: only the original owner is active.
          await db.query(
            `update public.memberships set removed_at = now(), removed_by = $2
            where circle_id = $1 and removed_at is null and user_id <> $2`,
            [circle.circleId, h.people.owner.userId],
          );
          await db.query(
            "update public.invitations set cancelled_at = now() where circle_id = $1 and accepted_at is null and cancelled_at is null",
            [circle.circleId],
          );
          const model: Model = {
            active: new Map(),
            removedOnce: new Set(CANDIDATES.filter((p) => p !== "nonMember")),
          };
          await fc.asyncModelRun(() => ({ model, real: {} }), cmds);
        },
      ),
      opts(40),
    );
  }, 300_000);
});
