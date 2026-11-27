import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CircleRole } from "@/content/standard-texts";
import { serverClient } from "./supabase";

/**
 * Request checks for route handlers (task 1.4, R2.1, R2.2, R2.3, E-3, E-9).
 * Every handler calls requireUser() first, and requireRole() where the action is limited by role:
 *
 *   const auth = await requireUser();
 *   if (!auth.ok) return auth.response;
 *   const access = await requireRole(auth, circleId, ["owner"]);
 *   if (!access.ok) return access.response;
 *
 * These checks give a clear early answer. They do not replace the database rules: every query
 * still runs as the signed-in user, and row-level security decides what comes back.
 */

export type AuthedUser = {
  ok: true;
  userId: string;
  email: string | null;
  /** Client signed in as this user (user JWT, public key). Never the service-role key. */
  supabase: SupabaseClient;
};
export type Denied = { ok: false; response: Response };

const NO_STORE = { "cache-control": "no-store" };

/** No valid session (E-9). The screen keeps the draft and goes to sign-in with returnTo. */
export function sessionExpired(): Response {
  return Response.json(
    { status: "error", code: "SESSION_EXPIRED" },
    { status: 401, headers: NO_STORE },
  );
}

/** Sign-in service not reachable or not set up. */
export function authUnavailable(): Response {
  return Response.json(
    { status: "error", code: "AUTH_UNAVAILABLE" },
    { status: 503, headers: NO_STORE },
  );
}

/**
 * One answer for "outside your circle", "wrong role" and "no such record" (E-3), so the reply
 * does not show whether a record exists. The screen shows the plain "you don't have access" text.
 */
export function accessDenied(): Response {
  return Response.json(
    { status: "error", code: "ACCESS_DENIED" },
    { status: 403, headers: NO_STORE },
  );
}

/**
 * Who is calling. Uses getClaims(), which checks the token's signature and expiry (and is what
 * src/proxy.ts uses), so it needs no call to Supabase Auth on each request. getSession() would
 * only read the cookie and is never used here. A session revoked on the server stays accepted
 * until its token expires, which is why the database still checks membership on every query.
 * The role is not read from the token: it is per care circle and checked live (requireRole).
 *
 * `strict: true` also asks Supabase Auth (getUser()), so a revoked or signed-out session is
 * refused at once. Use it for sensitive actions such as removing a member or changing a role.
 * It costs one extra call to Supabase Auth.
 */
export async function requireUser(
  options: { strict?: boolean } = {},
): Promise<AuthedUser | Denied> {
  let supabase: SupabaseClient;
  let claims: { sub?: string; email?: string } | null;
  try {
    supabase = await serverClient();
    const { data, error } = await supabase.auth.getClaims();
    claims = error ? null : (data?.claims ?? null);
    if (claims?.sub && options.strict) {
      const { data: live, error: liveError } = await supabase.auth.getUser();
      if (liveError || live.user?.id !== claims.sub) claims = null;
    }
  } catch {
    // Project settings missing or Supabase not reachable. Not the person's fault, and not a
    // reason to treat them as signed out.
    return { ok: false, response: authUnavailable() };
  }
  if (!claims?.sub) return { ok: false, response: sessionExpired() };
  return {
    ok: true,
    userId: claims.sub,
    email: claims.email ?? null,
    supabase,
  };
}

export type RoleAccess = AuthedUser & { circleId: string };

/**
 * Is this person an active member of the circle, in one of the allowed roles?
 * Asks the database through has_role(), so the role rule lives in one place and is checked live
 * on every call (never a role from the token). A removed member or a changed role takes effect
 * at once (R2.5). `circleId` must come from the record in the database, not from the request
 * body, or a caller could name a circle they belong to while asking for a record from another.
 */
export async function requireRole(
  auth: AuthedUser,
  circleId: string,
  allowed: readonly CircleRole[],
): Promise<RoleAccess | Denied> {
  const { data, error } = await auth.supabase.rpc("has_role", {
    p_circle_id: circleId,
    p_roles: [...allowed],
  });
  if (error || data !== true) {
    return { ok: false, response: accessDenied() };
  }
  return { ...auth, circleId };
}
