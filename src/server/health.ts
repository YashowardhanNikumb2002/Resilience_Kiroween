import "server-only";
import { createClient } from "@supabase/supabase-js";
import { safeLog, safeLogError } from "./safe-log";

/**
 * Health check (task 0.12, design "Keep-alive and health check", HC-4).
 * Calls the database's `health_ping()` as a signed-out visitor, so a green result means the site,
 * the API and the database all answer. Returns only a status and a fixed code, never an error
 * message (E-8). Uses the public key only, never the service-role key.
 */
export type HealthResult =
  { status: "ok" } | { status: "error"; code: "DB_UNAVAILABLE" };

export async function checkHealth(
  url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
): Promise<HealthResult> {
  const started = Date.now();
  let ok = false;
  try {
    if (url && key) {
      const client = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      // A hanging database gives a clean 503 after 5 seconds (review on #31).
      const { data, error } = await client
        .rpc("health_ping")
        .abortSignal(AbortSignal.timeout(5_000));
      ok = !error && data === "ok";
    }
  } catch {
    ok = false;
  }
  const latencyMs = Math.min(Date.now() - started, 600_000);
  if (ok) {
    safeLog("health_check", {
      route: "/api/health",
      code: "OK",
      status: 200,
      latencyMs,
    });
    return { status: "ok" };
  }
  safeLogError("health_check", {
    route: "/api/health",
    code: "DB_UNAVAILABLE",
    status: 503,
    latencyMs,
  });
  return { status: "error", code: "DB_UNAVAILABLE" };
}
