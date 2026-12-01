import { requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";

// POST /api/members/[membershipId]/access (task 1.14, R20).
// The owner changes one member's access settings. set_member_access() re-checks the owner role,
// that the target is an active non-owner member, and the shape of p_changes.
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/members/[membershipId]/access">,
): Promise<Response> {
  const auth = await requireUser({ strict: true });
  if (!auth.ok) return auth.response;
  const { membershipId } = await ctx.params;
  if (!isUuid(membershipId)) return errorResponse(400, "BAD_REQUEST");
  const body = await readObject(request);
  if (!body || typeof body.user_id !== "string" || !isUuid(body.user_id)) {
    return errorResponse(400, "BAD_REQUEST");
  }
  const changes = body.changes;
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
    return errorResponse(400, "BAD_REQUEST");
  }
  // Determine circle_id from the membership row. The function checks this itself, but we need it
  // for the rpc call. We read it here via a simple query (the policy allows the owner to read it).
  const { data: row, error: rowError } = await auth.supabase
    .from("memberships")
    .select("circle_id")
    .eq("id", membershipId)
    .maybeSingle();
  if (rowError || !row) return errorResponse(403, "ACCESS_DENIED");
  const { data, error } = await auth.supabase.rpc("set_member_access", {
    p_circle_id: row.circle_id as string,
    p_user_id: body.user_id as string,
    p_changes: changes,
  });
  if (error) return fromDatabaseError(error);
  return ok({ access: data });
}
