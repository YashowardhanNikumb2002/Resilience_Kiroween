// `npm run library:import`: load content/library/library.json into the database (task 4.2).
// Run by Yash only.
//
//   1. Refuse unless the target host is on DEMO_RESET_ALLOWED_HOSTS (the same list of projects we
//      control as the demo reset; checked before any request).
//   2. Check the file (scripts/lib/library.mjs). Any problem stops the import, and nothing is sent.
//   3. Call import_library() with the service role. It writes everything in one transaction,
//      retires entries no longer in the file, and writes one audit entry.
//
// `npm run library:check` runs step 2 only. Reads .env.local if it exists (see .env.example).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkTarget } from "./demo-reset.mjs";
import { checkLibrary } from "./lib/library.mjs";

export const LIBRARY_PATH = fileURLToPath(
  new URL("../content/library/library.json", import.meta.url),
);

export function readLibrary(path = LIBRARY_PATH) {
  const text = readFileSync(path, "utf8");
  return { text, library: JSON.parse(text) };
}

export async function importLibrary(
  env = process.env,
  log = console.log,
  path = LIBRARY_PATH,
) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const target = checkTarget(url, env.DEMO_RESET_ALLOWED_HOSTS);
  if (target) throw new Error(target);
  if (!env.SUPABASE_SERVICE_ROLE_KEY)
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set.");
  const { text, library } = readLibrary(path);
  const problems = checkLibrary(library, text);
  if (problems.length)
    throw new Error(
      `The library file has problems:\n- ${problems.join("\n- ")}`,
    );
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await admin.rpc("import_library", {
    p_library: library,
  });
  if (error) throw new Error(`import_library failed: ${error.message}`);
  const approved = (list) => list.filter((e) => e.status === "approved").length;
  log(
    `Library imported on ${new URL(url).host}: file version ${library.version}, ${data.changed} changed, ${data.retired} retired. Approved: ${approved(library.sources)} of ${library.sources.length} sources, ${approved(library.scenario_cards)} of ${library.scenario_cards.length} cards.`,
  );
  return data;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes("--check")) {
    const { text, library } = readLibrary();
    const problems = checkLibrary(library, text);
    if (problems.length) {
      console.error(
        `The library file has problems:\n- ${problems.join("\n- ")}`,
      );
      process.exit(1);
    }
    console.log(
      `Library file OK: ${library.sources.length} sources, ${library.scenario_cards.length} cards.`,
    );
  } else {
    importLibrary().catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
  }
}
