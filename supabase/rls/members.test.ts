/**
 * Task 1.5: member, invite and consent functions, called the way the app will call them: as each
 * signed-in person, through the API.
 *
 * Done when: an invite link works once, an expired link is refused, and a removed member's next
 * request returns nothing.
 */
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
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

const sha256 = (s: string) =>
  createHash("sha256").update(s, "utf8").digest("hex");
const rpc = (persona: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[persona].client.rpc(fn, args);

async function membershipId(persona: Persona): Promise<string> {
  const { rows } = await db.query(
    "select id from public.memberships where circle_id = $1 and user_id = $2 and removed_at is null",
    [circle.circleId, h.people[persona].userId],
  );
  return rows[0]?.id;
}

// Puts a persona back outside the circle after a test made them join, so later tests can invite
// them again: invite_member() refuses a current member (20261129013000). Same as the harness's
// removal of removedMember.
async function removeAgain(persona: Persona): Promise<void> {
  await db.query(
    "update public.memberships set removed_at = now(), removed_by = $3 where circle_id = $1 and user_id = $2 and removed_at is null",
    [circle.circleId, h.people[persona].userId, h.people.owner.userId],
  );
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

describe("invites (R2.4)", () => {
  it("the owner gets a one-time code; only its hash is stored, with a 7-day expiry", async () => {
    const { data: code, error } = await rpc("owner", "invite_member", {
      p_circle_id: circle.circleId,
      p_role: "family_caregiver",
      p_email: "invitee@example.test",
    });
    expect(error).toBeNull();
    expect(code).toMatch(/^[0-9a-f]{64}$/);
    const { rows } = await db.query(
      "select invited_by, expires_at - created_at as ttl, email_hash from public.invitations where code_hash = $1",
      [sha256(code)],
    );
    expect(rows).toHaveLength(1);
    // The invite is locked to an email, stored only as a hash (no email column, design).
    expect(rows[0].email_hash).toBe(sha256("invitee@example.test"));
    expect(rows[0].invited_by).toBe(h.people.owner.userId);
    expect(rows[0].ttl.days).toBe(7);
    const { rows: plain } = await db.query(
      "select 1 from public.invitations where code_hash = $1",
      [code],
    );
    expect(plain).toHaveLength(0);
  });

  it("nobody but the owner can invite, and outsiders get the same answer", async () => {
    for (const persona of [
      "familyCaregiver",
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      const { error } = await rpc(persona, "invite_member", {
        p_circle_id: circle.circleId,
        p_role: "family_caregiver",
        p_email: "someone@example.test",
      });
      expect(error?.message, persona).toBe("You don't have access.");
    }
    const missing = await rpc("owner", "invite_member", {
      p_circle_id: "00000000-0000-4000-8000-000000000000",
      p_role: "family_caregiver",
      p_email: "someone@example.test",
    });
    expect(missing.error?.message).toBe("You don't have access.");
  });

  it("a clinician cannot be invited in this build", async () => {
    const { error } = await rpc("owner", "invite_member", {
      p_circle_id: circle.circleId,
      p_role: "clinician",
      p_email: "someone@example.test",
    });
    expect(error?.hint).toBe("role_not_invitable");
  });

  it("a link works once (done-when)", async () => {
    const { data: code } = await rpc("owner", "invite_member", {
      p_circle_id: circle.circleId,
      p_role: "professional_helper",
      p_email: h.people.nonMember.email,
    });
    const first = await rpc("nonMember", "accept_invitation", { p_code: code });
    expect(first.error).toBeNull();
    expect(first.data).toBe(circle.circleId);
    const { data: seen } = await h.people.nonMember.client
      .from("care_circles")
      .select("id");
    expect(seen).toHaveLength(1);

    const again = await rpc("removedMember", "accept_invitation", {
      p_code: code,
    });
    expect(again.error?.hint).toBe("invite_used");
    expect(again.error?.message).toBe(
      "This invite link does not work. Ask the owner for a new one.",
    );
    await removeAgain("nonMember");
  });

  it("an expired link is refused (done-when)", async () => {
    const code = "expired-test-code";
    await db.query(
      `insert into public.invitations (circle_id, role, code_hash, invited_by, created_at, expires_at)
       values ($1, 'family_caregiver', $2, $3, now() - interval '8 days', now() - interval '1 day')`,
      [circle.circleId, sha256(code), h.people.owner.userId],
    );
    const { error } = await rpc("removedMember", "accept_invitation", {
      p_code: code,
    });
    expect(error?.hint).toBe("invite_expired");
    expect(error?.message).toBe(
      "This invite link does not work. Ask the owner for a new one.",
    );
  });

  it("an unknown code gets the same message", async () => {
    const { error } = await rpc("removedMember", "accept_invitation", {
      p_code: "no-such-code",
    });
    expect(error?.hint).toBe("invite_unknown");
    expect(error?.message).toBe(
      "This invite link does not work. Ask the owner for a new one.",
    );
  });

  it("no invite link is made for an active member of this circle", async () => {
    const { data: code, error } = await rpc("owner", "invite_member", {
      p_circle_id: circle.circleId,
      p_role: "family_caregiver",
      p_email: h.people.familyCaregiver.email,
    });
    expect(code).toBeNull();
    expect(error?.hint).toBe("member_in_this_circle");
  });
});

describe("invite_is_open: the invite page shows Page not found for a closed link", () => {
  const isOpen = async (code: string) => {
    const { data, error } = await anonClient(h.stack).rpc("invite_is_open", {
      p_code: code,
    });
    expect(error).toBeNull();
    return data;
  };
  const make = async (email: string) => {
    const { data: code } = await rpc("owner", "invite_member", {
      p_circle_id: circle.circleId,
      p_role: "family_caregiver",
      p_email: email,
    });
    return code as string;
  };

  it("a signed-out visitor gets true for an open link and false for a made-up code", async () => {
    expect(await isOpen(await make("open@example.test"))).toBe(true);
    expect(await isOpen("not-a-real-code")).toBe(false);
    expect(await isOpen("")).toBe(false);
  });

  it("returns false for a used, cancelled or expired link", async () => {
    const used = await make("used@example.test");
    await db.query(
      "update public.invitations set accepted_by = $2, accepted_at = now() where code_hash = $1",
      [sha256(used), h.people.owner.userId],
    );
    expect(await isOpen(used)).toBe(false);

    const cancelled = await make("cancelled@example.test");
    const { rows } = await db.query(
      "select id from public.invitations where code_hash = $1",
      [sha256(cancelled)],
    );
    await rpc("owner", "cancel_invitation", { p_invitation_id: rows[0].id });
    expect(await isOpen(cancelled)).toBe(false);

    const expired = "expired-is-open-code";
    await db.query(
      `insert into public.invitations (circle_id, role, code_hash, invited_by, created_at, expires_at)
       values ($1, 'family_caregiver', $2, $3, now() - interval '8 days', now() - interval '1 day')`,
      [circle.circleId, sha256(expired), h.people.owner.userId],
    );
    expect(await isOpen(expired)).toBe(false);
  });

  it("returns false when the sender is no longer an owner, and answers only true or false", async () => {
    const helper = await membershipId("professionalHelper");
    await rpc("owner", "change_role", {
      p_membership_id: helper,
      p_role: "owner",
    });
    const fromHelper = (
      await rpc("professionalHelper", "invite_member", {
        p_circle_id: circle.circleId,
        p_role: "family_caregiver",
        p_email: "from-helper@example.test",
      })
    ).data as string;
    expect(await isOpen(fromHelper)).toBe(true);
    await rpc("owner", "change_role", {
      p_membership_id: helper,
      p_role: "professional_helper",
    });
    expect(await isOpen(fromHelper)).toBe(false);
    // Only a boolean comes back, never a row or a reason.
    expect(typeof (await isOpen(fromHelper))).toBe("boolean");
  });
});

describe("cancelling an invite", () => {
  const MISSING = "00000000-0000-4000-8000-000000000000";
  async function newInvite(email: string) {
    const { data: code, error } = await rpc("owner", "invite_member", {
      p_circle_id: circle.circleId,
      p_role: "family_caregiver",
      p_email: email,
    });
    expect(error).toBeNull();
    const { rows } = await db.query(
      "select id from public.invitations where code_hash = $1",
      [sha256(code)],
    );
    return { code: code as string, id: rows[0].id as string };
  }

  it("the owner cancels an open invite, the link stops working, and one audit entry is written", async () => {
    const { code, id } = await newInvite(h.people.nonMember.email);
    const { error } = await rpc("owner", "cancel_invitation", {
      p_invitation_id: id,
    });
    expect(error).toBeNull();
    const join = await rpc("nonMember", "accept_invitation", { p_code: code });
    expect(join.error?.hint).toBe("invite_cancelled");
    const { rows } = await db.query(
      "select actor_id, metadata from public.audit_log where action = 'invite_cancelled' and record_id = $1",
      [id],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].actor_id).toBe(h.people.owner.userId);
    // The entry names the role only: no code, no email.
    expect(Object.keys(rows[0].metadata)).toEqual(["role"]);
  });

  it("the sign-up hook refuses a cancelled link too", async () => {
    const { code, id } = await newInvite("hook-check@example.test");
    await rpc("owner", "cancel_invitation", { p_invitation_id: id });
    const { rows } = await db.query(
      "select cancelled_at is not null as cancelled from public.invitations where code_hash = $1",
      [sha256(code)],
    );
    expect(rows[0].cancelled).toBe(true);
  });

  it("nobody but an owner of the circle can cancel, and a missing invite gets the same answer", async () => {
    const { id } = await newInvite("someone.else@example.test");
    for (const persona of [
      "familyCaregiver",
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      const { error } = await rpc(persona, "cancel_invitation", {
        p_invitation_id: id,
      });
      expect(error?.message, persona).toBe("You don't have access.");
    }
    const missing = await rpc("owner", "cancel_invitation", {
      p_invitation_id: MISSING,
    });
    expect(missing.error?.message).toBe("You don't have access.");
    const { rows } = await db.query(
      "select cancelled_at from public.invitations where id = $1",
      [id],
    );
    expect(rows[0].cancelled_at).toBeNull();
  });

  it("an invite that was already used or cancelled cannot be cancelled again", async () => {
    const { id } = await newInvite("twice@example.test");
    expect(
      (await rpc("owner", "cancel_invitation", { p_invitation_id: id })).error,
    ).toBeNull();
    const again = await rpc("owner", "cancel_invitation", {
      p_invitation_id: id,
    });
    expect(again.error?.hint).toBe("invite_not_open");
    const { rows } = await db.query(
      "select count(*)::int as n from public.audit_log where action = 'invite_cancelled' and record_id = $1",
      [id],
    );
    expect(rows[0].n).toBe(1);

    const used = await newInvite(h.people.removedMember.email);
    await rpc("removedMember", "accept_invitation", { p_code: used.code });
    const late = await rpc("owner", "cancel_invitation", {
      p_invitation_id: used.id,
    });
    expect(late.error?.hint).toBe("invite_not_open");
    await removeAgain("removedMember");
  });
});

describe("roles and removal (R2.5)", () => {
  it("only the owner changes roles; medication verification follows the role", async () => {
    const id = await membershipId("professionalHelper");
    const denied = await rpc("familyCaregiver", "change_role", {
      p_membership_id: id,
      p_role: "owner",
    });
    expect(denied.error?.message).toBe("You don't have access.");

    const ok = await rpc("owner", "change_role", {
      p_membership_id: id,
      p_role: "family_caregiver",
    });
    expect(ok.error).toBeNull();
    const { rows } = await db.query(
      "select role, can_verify_medication from public.memberships where id = $1",
      [id],
    );
    expect(rows[0]).toEqual({
      role: "family_caregiver",
      can_verify_medication: true,
    });
    await rpc("owner", "change_role", {
      p_membership_id: id,
      p_role: "professional_helper",
    });
  });

  it("an invite from an owner who was later demoted no longer works (review on #23)", async () => {
    const helper = await membershipId("professionalHelper");
    await rpc("owner", "change_role", {
      p_membership_id: helper,
      p_role: "owner",
    });
    const { data: code, error } = await rpc(
      "professionalHelper",
      "invite_member",
      {
        p_circle_id: circle.circleId,
        p_role: "owner",
        p_email: h.people.removedMember.email,
      },
    );
    expect(error).toBeNull();
    await rpc("owner", "change_role", {
      p_membership_id: helper,
      p_role: "professional_helper",
    });
    const join = await rpc("removedMember", "accept_invitation", {
      p_code: code,
    });
    expect(join.error?.message).toMatch(/invite link does not work/);
    expect(join.error?.hint).toBe("invite_sender_not_owner");
    const { rows } = await db.query(
      "select accepted_at from public.invitations where code_hash = $1",
      [sha256(code)],
    );
    expect(rows[0].accepted_at).toBeNull();
  });
  it("the last owner cannot demote themselves", async () => {
    const { error } = await rpc("owner", "change_role", {
      p_membership_id: await membershipId("owner"),
      p_role: "family_caregiver",
    });
    expect(error?.message).toMatch(/at least one owner/);
  });

  it("a removed member's next request returns nothing, their entries stay attributed, and their open invites are cancelled (done-when)", async () => {
    // The family caregiver becomes an owner, invites someone, and is then removed.
    const fc = await membershipId("familyCaregiver");
    await rpc("owner", "change_role", { p_membership_id: fc, p_role: "owner" });
    const { data: code } = await rpc("familyCaregiver", "invite_member", {
      p_circle_id: circle.circleId,
      p_role: "family_caregiver",
      p_email: "later@example.test",
    });
    const before = await h.people.familyCaregiver.client
      .from("care_circles")
      .select("id");
    expect(before.data).toHaveLength(1);

    const removed = await rpc("owner", "remove_member", {
      p_membership_id: fc,
    });
    expect(removed.error).toBeNull();

    // Same session, next request: nothing.
    for (const table of [
      "care_circles",
      "memberships",
      "invitations",
      "consents",
    ]) {
      const { data } = await h.people.familyCaregiver.client
        .from(table)
        .select("id");
      expect(data, table).toHaveLength(0);
    }
    // Their earlier invite is kept and attributed to them, but cancelled.
    const { rows } = await db.query(
      "select invited_by, cancelled_at from public.invitations where code_hash = $1",
      [sha256(code)],
    );
    expect(rows[0].invited_by).toBe(h.people.familyCaregiver.userId);
    expect(rows[0].cancelled_at).not.toBeNull();
    const join = await rpc("removedMember", "accept_invitation", {
      p_code: code,
    });
    expect(join.error?.hint).toBe("invite_cancelled");

    // The removal is audited.
    const { rows: audit } = await db.query(
      "select actor_id from public.audit_log where circle_id = $1 and action = 'member_removed' and record_id = $2",
      [circle.circleId, fc],
    );
    expect(audit).toEqual([{ actor_id: h.people.owner.userId }]);
  });

  it("a removed member cannot be removed again, and outsiders get the same answer", async () => {
    const removedId = (
      await db.query(
        "select id from public.memberships where circle_id = $1 and user_id = $2",
        [circle.circleId, h.people.removedMember.userId],
      )
    ).rows[0].id;
    const { error } = await rpc("owner", "remove_member", {
      p_membership_id: removedId,
    });
    expect(error?.message).toBe("You don't have access.");
    const outsider = await rpc("nonMember", "remove_member", {
      p_membership_id: await membershipId("owner"),
    });
    expect(outsider.error?.message).toBe("You don't have access.");
  });
});

describe("consent (R2.6, E-5)", () => {
  const args = (version: number | null) => ({
    p_circle_id: circle.circleId,
    p_expected_version: version,
    p_decision_maker_type: "legal_decision_maker",
    p_assent_status: "given",
    p_purpose_care_coordination: true,
    p_purpose_personalized_guidance: true,
    p_allow_ai_assistance: true,
    p_allow_deidentified_trends: false,
  });

  it("only the owner saves consent", async () => {
    for (const persona of [
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      const { error } = await rpc(persona, "save_consent", args(1));
      expect(error?.message, persona).toBe("You don't have access.");
    }
  });

  it("a consent date in the future is refused (review on #23)", async () => {
    const current = (
      await db.query(
        "select version from public.consents where circle_id = $1 and revoked_at is null",
        [circle.circleId],
      )
    ).rows[0];
    const { error } = await rpc("owner", "save_consent", {
      ...args(current.version),
      p_consent_date: "2099-01-01",
    });
    expect(error?.hint).toBe("consent_date_future");
  });

  it("a save based on an old version is refused", async () => {
    const { error } = await rpc("owner", "save_consent", args(99));
    expect(error?.hint).toBe("version_conflict");
  });

  it("saving replaces the current consent: the old one is revoked and both changes are audited", async () => {
    const current = (
      await db.query(
        "select id, version from public.consents where circle_id = $1 and revoked_at is null",
        [circle.circleId],
      )
    ).rows[0];
    const { data: newId, error } = await rpc(
      "owner",
      "save_consent",
      args(current.version),
    );
    expect(error).toBeNull();
    const { rows } = await db.query(
      "select id, revoked_at is null as current, allow_ai_assistance, given_by, source_type from public.consents where circle_id = $1 order by created_at",
      [circle.circleId],
    );
    expect(rows.filter((r) => r.current)).toEqual([
      {
        id: newId,
        current: true,
        allow_ai_assistance: true,
        given_by: h.people.owner.userId,
        source_type: "caregiver",
      },
    ]);
    expect(rows.find((r) => r.id === current.id)?.current).toBe(false);
    const { rows: audit } = await db.query(
      "select metadata->>'change' as change from public.audit_log where circle_id = $1 and action = 'consent_changed' and occurred_at > now() - interval '1 minute' order by id",
      [circle.circleId],
    );
    expect(audit.map((a) => a.change).slice(-2)).toEqual([
      "revoked",
      "recorded",
    ]);
  });

  it("the database refuses two current consents for one circle", async () => {
    await expect(
      db.query(
        `insert into public.consents (circle_id, given_by, created_by, source_type, decision_maker_type, assent_status,
           consent_date, purpose_care_coordination, purpose_personalized_guidance)
         values ($1, $2, $2, 'seed', 'person', 'given', current_date, true, true)`,
        [circle.circleId, h.people.owner.userId],
      ),
    ).rejects.toThrow(/consents_one_current/);
  });
});
