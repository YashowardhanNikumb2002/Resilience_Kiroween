/**
 * Task 1.2 done-when: an update or delete on `audit_log` is rejected for every role, and each
 * action that exists so far creates one entry. Actions on tables that do not exist yet are
 * tested with those tables.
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

interface Entry {
  id: number;
  circle_id: string | null;
  actor_id: string | null;
  action: string;
  record_table: string | null;
  record_id: string | null;
  metadata: Record<string, unknown>;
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

async function circleEntries(): Promise<Entry[]> {
  const { rows } = await db.query<Entry>(
    "select * from public.audit_log where circle_id = $1 order by id",
    [circle.circleId],
  );
  return rows;
}

const countOf = (entries: Entry[], action: string) =>
  entries.filter((e) => e.action === action).length;

describe("each existing action creates one entry", () => {
  it("seeding wrote member_invited, member_removed and consent_changed once each", async () => {
    const entries = await circleEntries();
    expect(countOf(entries, "member_invited")).toBe(1);
    expect(countOf(entries, "member_removed")).toBe(1);
    expect(countOf(entries, "consent_changed")).toBe(1);
    const removed = entries.find((e) => e.action === "member_removed")!;
    expect(removed.actor_id).toBe(h.people.owner.userId);
    expect(removed.metadata).toMatchObject({
      user_id: h.people.removedMember.userId,
    });
  });

  it("every sign-in wrote one sign_in entry with no IP address or browser details", async () => {
    for (const persona of Object.keys(h.people) as Persona[]) {
      const { rows } = await db.query<Entry>(
        "select * from public.audit_log where action = 'sign_in' and actor_id = $1",
        [h.people[persona].userId],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].circle_id).toBeNull();
      expect(rows[0].metadata).toEqual({});
    }
  });

  it("role_changed, invite_accepted and a consent revocation each add exactly one entry", async () => {
    const admin = serviceClient(h.stack);
    const before = await circleEntries();

    const role = await admin
      .from("memberships")
      .update({ role: "family_caregiver", can_verify_medication: true })
      .eq("circle_id", circle.circleId)
      .eq("user_id", h.people.professionalHelper.userId);
    expect(role.error).toBeNull();
    const accept = await admin
      .from("invitations")
      .update({
        accepted_by: h.people.nonMember.userId,
        accepted_at: new Date().toISOString(),
      })
      .eq("circle_id", circle.circleId);
    expect(accept.error).toBeNull();
    const revoke = await admin
      .from("consents")
      .update({ revoked_at: new Date().toISOString() })
      .eq("circle_id", circle.circleId);
    expect(revoke.error).toBeNull();

    const added = (await circleEntries()).slice(before.length);
    expect(added.map((e) => e.action)).toEqual([
      "role_changed",
      "invite_accepted",
      "consent_changed",
    ]);
    expect(added[0].metadata).toMatchObject({
      from: "professional_helper",
      to: "family_caregiver",
    });
    expect(added[2].metadata).toEqual({ change: "revoked" });
  });

  it("an unrelated update (marking the owner away) writes nothing", async () => {
    const before = (await circleEntries()).length;
    await db.query(
      "update public.memberships set is_away = true where circle_id = $1 and role = 'owner'",
      [circle.circleId],
    );
    expect((await circleEntries()).length).toBe(before);
  });
});

describe("review on PR #16", () => {
  it("the seeded consent entry records the purposes and opt-ins, and no free text", async () => {
    const entry = (await circleEntries()).find(
      (e) => e.action === "consent_changed",
    )!;
    expect(entry.metadata).toEqual({
      change: "recorded",
      purpose_care_coordination: true,
      purpose_personalized_guidance: true,
      allow_ai_assistance: false,
      allow_deidentified_trends: false,
    });
  });

  it("one update that removes a member and changes the role writes both entries", async () => {
    const before = (await circleEntries()).length;
    await db.query(
      `update public.memberships set removed_at = now(), removed_by = $2, role = 'professional_helper',
         can_verify_medication = false
       where circle_id = $1 and user_id = $3`,
      [circle.circleId, h.people.owner.userId, h.people.familyCaregiver.userId],
    );
    const added = (await circleEntries()).slice(before);
    expect(added.map((e) => e.action).sort()).toEqual([
      "member_removed",
      "role_changed",
    ]);
  });

  it("entries outlive the circle they describe", async () => {
    const other = await db.query(
      "insert into public.care_circles (name, time_zone) values ('Short-lived test circle', 'UTC') returning id",
    );
    const id = other.rows[0].id as string;
    await db.query(
      `insert into public.invitations (circle_id, role, code_hash, invited_by, expires_at)
       values ($1, 'family_caregiver', md5(random()::text), $2, now() + interval '1 day')`,
      [id, h.people.owner.userId],
    );
    await db.query("delete from public.care_circles where id = $1", [id]);
    const { rows } = await db.query(
      "select action from public.audit_log where circle_id = $1",
      [id],
    );
    expect(rows.map((r) => r.action)).toEqual(["member_invited"]);
  });
});

describe("who reads the log (R2.9)", () => {
  it("the owner reads the circle's entries; no one else in or outside the circle does", async () => {
    const counts: Record<string, number> = {};
    for (const persona of Object.keys(h.people) as Persona[]) {
      const { data, error } = await h.people[persona].client
        .from("audit_log")
        .select("id")
        .eq("circle_id", circle.circleId);
      expect(error).toBeNull();
      counts[persona] = data!.length;
    }
    expect(counts.owner).toBeGreaterThan(0);
    expect(counts).toMatchObject({
      familyCaregiver: 0,
      professionalHelper: 0,
      nonMember: 0,
      removedMember: 0,
    });
  });

  it("each person reads their own sign-in entries and nobody else's", async () => {
    for (const persona of Object.keys(h.people) as Persona[]) {
      const { data, error } = await h.people[persona].client
        .from("audit_log")
        .select("actor_id")
        .is("circle_id", null);
      expect(error).toBeNull();
      expect(data!.length).toBeGreaterThan(0);
      expect(new Set(data!.map((r) => r.actor_id))).toEqual(
        new Set([h.people[persona].userId]),
      );
    }
  });
});

describe("append-only for every role", () => {
  it("postgres (the table owner) cannot update, delete or truncate", async () => {
    for (const sql of [
      "update public.audit_log set action = 'sign_in' where circle_id = $1",
      "delete from public.audit_log where circle_id = $1",
    ]) {
      await expect(db.query(sql, [circle.circleId])).rejects.toThrow(
        /cannot be changed or deleted/,
      );
    }
    await expect(db.query("truncate public.audit_log")).rejects.toThrow(
      /cannot be changed or deleted/,
    );
  });

  it("the service role cannot update or delete", async () => {
    const admin = serviceClient(h.stack);
    const upd = await admin
      .from("audit_log")
      .update({ action: "sign_in" })
      .eq("circle_id", circle.circleId);
    expect(upd.error?.message).toMatch(/cannot be changed or deleted/);
    const del = await admin
      .from("audit_log")
      .delete()
      .eq("circle_id", circle.circleId);
    expect(del.error?.message).toMatch(/cannot be changed or deleted/);
  });

  it("signed-in users cannot insert, update or delete, and cannot call the writer", async () => {
    const owner = h.people.owner.client;
    const ins = await owner
      .from("audit_log")
      .insert({ circle_id: circle.circleId, action: "sign_in" });
    expect(ins.error?.code).toBe("42501");
    const upd = await owner
      .from("audit_log")
      .update({ action: "sign_in" })
      .eq("circle_id", circle.circleId);
    expect(upd.error?.code).toBe("42501");
    const del = await owner
      .from("audit_log")
      .delete()
      .eq("circle_id", circle.circleId);
    expect(del.error?.code).toBe("42501");
    const rpc = await owner.rpc("write_audit", {
      p_circle_id: circle.circleId,
      p_action: "sign_in",
      p_record_table: "x",
      p_record_id: circle.circleId,
    });
    expect(rpc.error).not.toBeNull();
  });
});
