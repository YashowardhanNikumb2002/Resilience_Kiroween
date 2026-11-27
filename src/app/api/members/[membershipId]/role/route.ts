import { requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isInvitableRole,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";

// POST /api/members/[membershipId]/role (task 1.5, R2.4). The owner changes a member's role.
// change_role() checks the owner role and the last-owner rule.
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/members/[membershipId]/role">,
): Promise<Response> {
  const auth = await requireUser({ strict: true });
  if (!auth.ok) return auth.response;
  const { membershipId } = await ctx.params;
  const body = await readObject(request);
  if (!isUuid(membershipId) || !body || !isInvitableRole(body.role)) {
    return errorResponse(400, "BAD_REQUEST");
  }
  const { error } = await auth.supabase.rpc("change_role", {
    p_membership_id: membershipId,
    p_role: body.role,
  });
  if (error) return fromDatabaseError(error);
  return ok();
}
