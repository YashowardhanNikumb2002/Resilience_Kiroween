/**
 * Security-rule test harness (task 0.11).
 *
 * Creates five fictional people, signs each one in through the real Supabase Auth API, and
 * returns a database client per person that carries that person's real token, so row-level
 * security runs exactly as it does in the app.
 *
 * Local only. Keys and URLs come from `supabase status`, never from environment variables, so
 * the harness cannot reach a hosted project by mistake. It also refuses any URL that is not on
 * this machine. The service-role client is used only to create and delete the test people.
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const PERSONAS = [
  "owner",
  "familyCaregiver",
  "professionalHelper",
  "nonMember",
  "removedMember",
] as const;
export type Persona = (typeof PERSONAS)[number];

export interface LocalStack {
  apiUrl: string;
  anonKey: string;
  serviceRoleKey: string;
  dbUrl: string;
}

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

/**
 * A random test password that meets the sign-up rule in supabase/config.toml (8+ characters with
 * upper, lower, digit and symbol). Random base64url alone often has no symbol and is refused.
 */
export function testPassword(): string {
  return `${randomBytes(18).toString("base64url")}aA1!`;
}

export function assertLocal(url: string): void {
  const host = new URL(url).hostname;
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(
      `The security-rule harness only runs against a local stack. Refused: ${host}`,
    );
  }
}

/** Parses `supabase status -o env` output (lines like KEY="value"). */
export function parseStatusEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const match = /^([A-Z_]+)="?(.*?)"?$/.exec(line.trim());
    if (match) out[match[1]] = match[2];
  }
  return out;
}

export function readLocalStack(): LocalStack {
  let text: string;
  try {
    text = execFileSync("supabase", ["status", "-o", "env"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw new Error(
      "The local database is not running. Start it with `npm run db:start`, then run the tests again.",
    );
  }
  const env = parseStatusEnv(text);
  const stack = {
    apiUrl: env.API_URL,
    anonKey: env.ANON_KEY ?? env.PUBLISHABLE_KEY,
    serviceRoleKey: env.SERVICE_ROLE_KEY ?? env.SECRET_KEY,
    dbUrl: env.DB_URL,
  };
  for (const [name, value] of Object.entries(stack)) {
    if (!value) throw new Error(`\`supabase status\` did not report ${name}.`);
  }
  assertLocal(stack.apiUrl);
  assertLocal(stack.dbUrl);
  return stack;
}

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false },
};

export function serviceClient(stack: LocalStack): SupabaseClient {
  return createClient(stack.apiUrl, stack.serviceRoleKey, clientOptions);
}

export function anonClient(stack: LocalStack): SupabaseClient {
  return createClient(stack.apiUrl, stack.anonKey, clientOptions);
}

export interface SignedInPersona {
  persona: Persona;
  userId: string;
  email: string;
  client: SupabaseClient;
}

export interface Harness {
  stack: LocalStack;
  people: Record<Persona, SignedInPersona>;
  cleanup: () => Promise<void>;
}

/** Creates the five people with random one-time passwords and signs each one in. */
export async function createHarness(
  stack: LocalStack = readLocalStack(),
): Promise<Harness> {
  const admin = serviceClient(stack);
  const run = randomBytes(4).toString("hex");
  const created: string[] = [];
  const people = {} as Record<Persona, SignedInPersona>;

  const cleanup = async () => {
    for (const id of created) await admin.auth.admin.deleteUser(id);
  };

  try {
    for (const persona of PERSONAS) {
      const email = `rls-${persona.toLowerCase()}-${run}@example.test`;
      const password = testPassword();
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        // Marks an account our own scripts created, so the invite-only hook lets it through (OD-39).
        app_metadata: { resilience_seed: true },
      });
      if (error || !data.user)
        throw new Error(`Could not create test person ${persona}.`);
      created.push(data.user.id);

      const client = anonClient(stack);
      const signIn = await client.auth.signInWithPassword({ email, password });
      if (signIn.error || !signIn.data.session) {
        throw new Error(`Test person ${persona} could not sign in.`);
      }
      people[persona] = { persona, userId: data.user.id, email, client };
    }
  } catch (error) {
    await cleanup();
    throw error;
  }

  return { stack, people, cleanup };
}

export interface SeededCircle {
  circleId: string;
  helperUserId: string;
  /** Deletes the circle and everything in it (cascade). Call before `harness.cleanup()`. */
  remove: () => Promise<void>;
}

/**
 * Seeds one fictional care circle for the five people (task 1.1):
 * owner, family caregiver and professional helper are active members; the removed member is
 * added and then removed while already signed in; the non-member has no membership.
 * Also adds one invitation and one consent record. Uses the service role, like the seed script.
 */
export async function seedCircle(h: Harness): Promise<SeededCircle> {
  const admin = serviceClient(h.stack);
  const p = h.people;
  const must = <T>(
    r: { data: T; error: { message: string } | null },
    what: string,
  ): T => {
    if (r.error)
      throw new Error(`Seeding failed at ${what}: ${r.error.message}`);
    return r.data;
  };

  must(
    await admin.from("user_profiles").upsert(
      PERSONAS.map((persona) => ({
        id: p[persona].userId,
        display_name: `Test ${persona}`,
      })),
    ),
    "user_profiles",
  );
  const circle = must(
    await admin
      .from("care_circles")
      .insert({
        name: "Test circle",
        time_zone: "America/Chicago",
        created_by: p.owner.userId,
      })
      .select("id")
      .single(),
    "care_circles",
  );
  if (!circle)
    throw new Error("Seeding failed at care_circles: no row returned.");
  const circleId = circle.id as string;
  const remove = async () => {
    await admin.from("care_circles").delete().eq("id", circleId);
  };

  try {
    must(
      await admin.from("memberships").insert(
        [
          {
            circle_id: circleId,
            user_id: p.owner.userId,
            role: "owner",
            can_verify_medication: true,
          },
          {
            circle_id: circleId,
            user_id: p.familyCaregiver.userId,
            role: "family_caregiver",
            can_verify_medication: true,
            can_see_trends: true,
            invited_by: p.owner.userId,
          },
          {
            circle_id: circleId,
            user_id: p.professionalHelper.userId,
            role: "professional_helper",
            can_see_trends: true,
            invited_by: p.owner.userId,
          },
          {
            circle_id: circleId,
            user_id: p.removedMember.userId,
            role: "professional_helper",
            invited_by: p.owner.userId,
          },
        ],
        { defaultToNull: false },
      ),
      "memberships",
    );
    // Removed after signing in: the session stays valid, but it must grant nothing (R2.5).
    must(
      await admin
        .from("memberships")
        .update({
          removed_at: new Date().toISOString(),
          removed_by: p.owner.userId,
        })
        .eq("circle_id", circleId)
        .eq("user_id", p.removedMember.userId),
      "removal",
    );
    must(
      await admin.from("invitations").insert({
        circle_id: circleId,
        role: "family_caregiver",
        code_hash: randomBytes(32).toString("hex"),
        invited_by: p.owner.userId,
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      }),
      "invitations",
    );
    must(
      await admin.from("consents").insert({
        circle_id: circleId,
        given_by: p.owner.userId,
        created_by: p.owner.userId,
        source_type: "seed",
        decision_maker_type: "legal_decision_maker",
        assent_status: "given",
        consent_date: new Date().toISOString().slice(0, 10),
        purpose_care_coordination: true,
        purpose_personalized_guidance: true,
      }),
      "consents",
    );
  } catch (error) {
    await remove();
    throw error;
  }
  return { circleId, helperUserId: p.professionalHelper.userId, remove };
}
