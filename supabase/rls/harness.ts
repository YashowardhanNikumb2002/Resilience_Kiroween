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
      const password = randomBytes(18).toString("base64url");
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error || !data.user)
        throw new Error(`Could not create test person ${persona}.`);
      created.push(data.user.id);

      const client = anonClient(stack);
      const signIn = await client.auth.signInWithPassword({ email, password });
      if (signIn.error || !signIn.data.session) {
        throw new Error(`Test person ${persona} could not sign in.`);
      }
      people[persona] = { persona, userId: data.user.id, client };
    }
  } catch (error) {
    await cleanup();
    throw error;
  }

  return { stack, people, cleanup };
}
