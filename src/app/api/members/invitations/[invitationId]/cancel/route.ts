import { requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
} from "@/server/member-api";

// POST /api/members/invitations/[invitationId]/cancel (task 1.5 follow-up). The owner cancels one
// open invite link. cancel_invitation() checks the owner role, and gives the same refusal for a
// missing invite and one in another circle (E-3).
export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/members/invitations/[invitationId]/cancel">,
): Promise<Response> {
  const auth = await requireUser({ strict: true });
  if (!auth.ok) return auth.response;
  const { invitationId } = await ctx.params;
  if (!isUuid(invitationId)) return errorResponse(400, "BAD_REQUEST");
  const { error } = await auth.supabase.rpc("cancel_invitation", {
    p_invitation_id: invitationId,
  });
  if (error) return fromDatabaseError(error);
  return ok();
}
