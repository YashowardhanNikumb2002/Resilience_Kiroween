import { requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
} from "@/server/member-api";

// POST /api/members/[membershipId]/remove (task 1.5, R2.5). The owner ends a member's access.
// The strict session check asks Supabase Auth, so a signed-out session cannot remove anyone.
// remove_member() checks the owner role and the last-owner rule.
export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/members/[membershipId]/remove">,
): Promise<Response> {
  const auth = await requireUser({ strict: true });
  if (!auth.ok) return auth.response;
  const { membershipId } = await ctx.params;
  if (!isUuid(membershipId)) return errorResponse(400, "BAD_REQUEST");
  const { error } = await auth.supabase.rpc("remove_member", {
    p_membership_id: membershipId,
  });
  if (error) return fromDatabaseError(error);
  return ok();
}
