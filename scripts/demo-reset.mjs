// `npm run demo:reset`: put the demo back to its starting state (task 1.10, R12.3). Run by Yash only.
//
//   1. Refuse unless the target host is on DEMO_RESET_ALLOWED_HOSTS (checked before any request).
//   2. Create or update the demo accounts through the Auth API. Passwords come from the
//      DEMO_PASSWORD_* variables named in the seed file and are never printed.
//   3. Call reset_demo() with the seed, which replaces the demo circle in one transaction.
//
// Reads .env.local if it exists (see .env.example). The service-role key stays in this script.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SEED_PATH = fileURLToPath(
  new URL("../seed/demo-v1.json", import.meta.url),
);
const MIN_PASSWORD_LENGTH = 12;

/** Returns an error message, or null when the target may be reset. Makes no requests. */
export function checkTarget(url, allowedHosts) {
  let host;
  try {
    host = new URL(url).host;
  } catch {
    return "NEXT_PUBLIC_SUPABASE_URL is missing or not a URL.";
  }
  const allowed = String(allowedHosts ?? "")
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean);
  if (allowed.length === 0)
    return "DEMO_RESET_ALLOWED_HOSTS is empty, so no host may be reset.";
  if (!allowed.includes(host)) {
    return `Refused: ${host} is not on DEMO_RESET_ALLOWED_HOSTS. Nothing was changed.`;
  }
  return null;
}

/** Returns the problems with the demo passwords, without ever including a value. */
export function checkPasswords(seed, env) {
  const problems = [];
  for (const m of seed.members) {
    const value = env[m.password_env];
    if (!value) problems.push(`${m.password_env} is not set.`);
    else if (value.length < MIN_PASSWORD_LENGTH) {
      problems.push(
        `${m.password_env} must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      );
    }
  }
  return problems;
}

async function findUserByEmail(admin, email) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) throw new Error(`Could not list accounts: ${error.message}`);
    const found = data.users.find((u) => u.email === email);
    if (found) return found;
    if (data.users.length < 200) return null;
  }
  return null;
}

export async function resetDemo(env = process.env, log = console.log) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const target = checkTarget(url, env.DEMO_RESET_ALLOWED_HOSTS);
  if (target) throw new Error(target);
  if (!env.SUPABASE_SERVICE_ROLE_KEY)
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set.");
  const seed = JSON.parse(readFileSync(SEED_PATH, "utf8"));
  const pw = checkPasswords(seed, env);
  if (pw.length) throw new Error(pw.join(" "));

  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const userIds = {};
  for (const m of seed.members) {
    const existing = await findUserByEmail(admin, m.email);
    // app_metadata marks accounts our own scripts create, so the invite-only hook lets them through
    // (OD-39). A normal sign-up cannot set app metadata.
    const attrs = {
      password: env[m.password_env],
      email_confirm: true,
      app_metadata: { resilience_seed: true },
    };
    const { data, error } = existing
      ? await admin.auth.admin.updateUserById(existing.id, attrs)
      : await admin.auth.admin.createUser({ email: m.email, ...attrs });
    if (error || !data.user)
      throw new Error(`Could not set up the account for ${m.key}.`);
    userIds[m.key] = data.user.id;
  }

  const { data: circleId, error } = await admin.rpc("reset_demo", {
    p_seed: seed,
    p_user_ids: userIds,
  });
  if (error) throw new Error(`reset_demo failed: ${error.message}`);
  log(
    `Demo reset on ${new URL(url).host}: circle ${circleId}, seed version ${seed.seed_version} (${seed.status}).`,
  );
  log(
    `Accounts: ${seed.members.map((m) => `${m.email} (${m.role})`).join(", ")}. Passwords are in your environment.`,
  );
  return { circleId, userIds };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  resetDemo().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
