/**
 * Task 1.4, database half: invite-only sign-up (OD-39), profile rows for new accounts, and
 * onboarding progress (R1.1, R1.6, R1.8). Sign-ups go through the real Auth API, so the
 * Before User Created hook in supabase/config.toml runs exactly as it will for a visitor.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  anonClient,
  createHarness,
  seedCircle,
  serviceClient,
  type Harness,
  type SeededCircle,
} from "./harness";

let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
const made: string[] = [];
const sha256 = (s: string) =>
  createHash("sha256").update(s, "utf8").digest("hex");
const email = (tag: string) =>
  `signup-${tag}-${randomBytes(4).toString("hex")}@example.test`;
const PASSWORD = randomBytes(18).toString("base64url");

async function invite(
  invitee: string,
  state: "valid" | "used" | "cancelled" | "expired" = "valid",
) {
  const { data: code, error } = await h.people.owner.client.rpc(
    "invite_member",
    {
      p_circle_id: circle.circleId,
      p_role: "family_caregiver",
      p_email: invitee,
    },
  );
  if (error) throw new Error(error.message);
  const hash = sha256(code as string);
  if (state === "used") {
    await db.query(
      "update public.invitations set accepted_by = $2, accepted_at = now() where code_hash = $1",
      [hash, h.people.owner.userId],
    );
  }
  if (state === "cancelled")
    await db.query(
      "update public.invitations set cancelled_at = now() where code_hash = $1",
      [hash],
    );
  if (state === "expired") {
    await db.query(
      "update public.invitations set created_at = now() - interval '9 days', expires_at = now() - interval '1 day' where code_hash = $1",
      [hash],
    );
  }
  return code as string;
}

async function signUp(address: string, data: Record<string, unknown>) {
  const client = anonClient(h.stack);
  const result = await client.auth.signUp({
    email: address,
    password: PASSWORD,
    options: { data },
  });
  if (result.data.user?.id) made.push(result.data.user.id);
  return { client, ...result };
}

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
}, 30_000);

afterAll(async () => {
  const admin = serviceClient(h.stack);
  for (const id of made) await admin.auth.admin.deleteUser(id);
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("invite-only sign-up (OD-39)", () => {
  it("refuses a sign-up with no invite code, and creates no account", async () => {
    const address = email("none");
    const { error } = await signUp(address, {});
    expect(error?.status).toBe(403);
    expect(error?.message).toMatch(/valid invite link/);
    const { rows } = await db.query(
      "select 1 from auth.users where email = $1",
      [address],
    );
    expect(rows).toHaveLength(0);
  });

  for (const state of ["used", "cancelled", "expired"] as const) {
    it(`refuses a sign-up with a ${state} invite code`, async () => {
      const address = email(state);
      const { error } = await signUp(address, {
        invite_code: await invite(address, state),
      });
      expect(error?.status).toBe(403);
    });
  }

  it("refuses a made-up code and a visitor who claims the seed marker", async () => {
    expect(
      (await signUp(email("fake"), { invite_code: "not-a-real-code" })).error
        ?.status,
    ).toBe(403);
    expect(
      (await signUp(email("spoof"), { resilience_seed: true })).error?.status,
    ).toBe(403);
  });

  it("with a valid code: the account is created, gets a profile row, and can join the circle", async () => {
    const address = email("ok");
    const code = await invite(address);
    const { client, data, error } = await signUp(address, {
      invite_code: code,
      display_name: "Sam",
    });
    expect(error).toBeNull();
    expect(data.session).not.toBeNull(); // no email confirmation, so the person is signed in at once
    const { rows } = await db.query(
      "select display_name from public.user_profiles where id = $1",
      [data.user!.id],
    );
    expect(rows).toEqual([{ display_name: "Sam" }]);
    const joined = await client.rpc("accept_invitation", { p_code: code });
    expect(joined.error).toBeNull();
    expect(joined.data).toBe(circle.circleId);
    // Only a hash of the code is kept, so joining removes the plain code from the account.
    const meta = await db.query(
      "select raw_user_meta_data ? 'invite_code' as has_code, raw_user_meta_data ->> 'display_name' as name from auth.users where id = $1",
      [data.user!.id],
    );
    expect(meta.rows).toEqual([{ has_code: false, name: "Sam" }]);
  });

  it("one code creates one account: a second sign-up with the same code is refused", async () => {
    const firstAddress = email("first");
    const code = await invite(firstAddress);
    const first = await signUp(firstAddress, { invite_code: code });
    expect(first.error).toBeNull();
    const secondAddress = email("second");
    const second = await signUp(secondAddress, { invite_code: code });
    expect(second.error?.status).toBe(403);
    const { rows } = await db.query(
      "select 1 from auth.users where email = $1",
      [secondAddress],
    );
    expect(rows).toHaveLength(0);
    // The claim is recorded against the first account.
    const claim = await db.query(
      "select claimed_by from public.invitations where code_hash = $1",
      [sha256(code)],
    );
    expect(claim.rows).toEqual([{ claimed_by: first.data.user!.id }]);
    // The email lock already refuses the second address above. The claim is the second line of
    // defense: a new account with the right email but another id is refused too. Auth refuses
    // a duplicate email itself, so this case is checked by calling the hook directly.
    const direct = await db.query(
      "select public.hook_require_invite($1::jsonb) as result",
      [
        JSON.stringify({
          user: {
            id: randomUUID(),
            email: firstAddress,
            user_metadata: { invite_code: code },
          },
        }),
      ],
    );
    expect(direct.rows[0].result.error?.http_code).toBe(403);
  });

  it("an invite works only with the email the owner entered (option B)", async () => {
    const invitee = email("locked");
    const code = await invite(invitee);
    const otherAddress = email("other");
    const other = await signUp(otherAddress, { invite_code: code });
    expect(other.error?.status).toBe(403);
    const { rows } = await db.query(
      "select 1 from auth.users where email = $1",
      [otherAddress],
    );
    expect(rows).toHaveLength(0);
    // An existing account with another email cannot accept it either.
    const outsider = await h.people.nonMember.client.rpc("accept_invitation", {
      p_code: code,
    });
    expect(outsider.error?.hint).toBe("invite_other_email");
    // Case and spaces in the address do not matter.
    const ok = await signUp(invitee.toUpperCase(), { invite_code: code });
    expect(ok.error).toBeNull();
    const joined = await ok.client.rpc("accept_invitation", { p_code: code });
    expect(joined.error).toBeNull();
  });

  it("the owner must enter a real-looking email to invite", async () => {
    for (const bad of ["", "   ", "not-an-email", "a@b", null]) {
      const { error } = await h.people.owner.client.rpc("invite_member", {
        p_circle_id: circle.circleId,
        p_role: "family_caregiver",
        p_email: bad,
      });
      expect(error?.hint, String(bad)).toBe("email_invalid");
    }
  });

  it("a claim whose account was never created does not use up the code", async () => {
    const address = email("stale");
    const code = await invite(address);
    await db.query(
      "update public.invitations set claimed_by = gen_random_uuid(), claimed_at = now() where code_hash = $1",
      [sha256(code)],
    );
    const { error } = await signUp(address, { invite_code: code });
    expect(error).toBeNull();
  });

  it("a claimed invite can be accepted only by the account that claimed it", async () => {
    const claimerAddress = email("claimer");
    const code = await invite(claimerAddress);
    const claimer = await signUp(claimerAddress, { invite_code: code });
    expect(claimer.error).toBeNull();
    const other = await h.people.nonMember.client.rpc("accept_invitation", {
      p_code: code,
    });
    expect(other.error?.message).toMatch(/invite link does not work/);
    const mine = await claimer.client.rpc("accept_invitation", {
      p_code: code,
    });
    expect(mine.error).toBeNull();
  });

  it("nobody can call the hook through the API, signed out or in", async () => {
    const event = { user: { app_metadata: { resilience_seed: "true" } } };
    expect(
      (await anonClient(h.stack).rpc("hook_require_invite", { event })).error,
    ).not.toBeNull();
    expect(
      (await h.people.owner.client.rpc("hook_require_invite", { event })).error,
    ).not.toBeNull();
  });
});

describe("onboarding progress (R1.1, R1.6, R1.8)", () => {
  it("is complete only after all four parts, and keeps the first completion time", async () => {
    const me = h.people.familyCaregiver.client;
    expect((await me.rpc("my_onboarding_complete")).data).toBe(false);
    for (const part of [
      "understand_change",
      "support_a_choice",
      "notice_context",
    ]) {
      expect(
        (await me.rpc("complete_onboarding_part", { p_part: part })).error,
      ).toBeNull();
    }
    expect((await me.rpc("my_onboarding_complete")).data).toBe(false);
    await me.rpc("complete_onboarding_part", { p_part: "coordinate_care" });
    expect((await me.rpc("my_onboarding_complete")).data).toBe(true);

    const first = await me
      .from("onboarding_progress")
      .select("part_key, completed_at")
      .order("part_key");
    await me.rpc("complete_onboarding_part", { p_part: "understand_change" });
    const again = await me
      .from("onboarding_progress")
      .select("part_key, completed_at")
      .order("part_key");
    expect(again.data).toEqual(first.data);
  });

  it("each person reads only their own progress", async () => {
    const theirs = await h.people.owner.client
      .from("onboarding_progress")
      .select("user_id")
      .eq("user_id", h.people.familyCaregiver.userId);
    expect(theirs.data).toHaveLength(0);
  });

  it("access to circle data does not depend on onboarding (done-when, database half)", async () => {
    // The helper has done no onboarding, yet reads exactly what the permission matrix allows.
    const helper = h.people.professionalHelper.client;
    expect((await helper.rpc("my_onboarding_complete")).data).toBe(false);
    const { data } = await helper.from("care_circles").select("id");
    expect(data).toHaveLength(1);
    const { rows } = await db.query(
      `select count(*)::int as n from pg_policies
        where schemaname = 'public' and tablename <> 'onboarding_progress'
          and (coalesce(qual, '') || coalesce(with_check, '')) ilike '%onboarding%'`,
    );
    expect(rows[0].n).toBe(0);
  });
});
