import { requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isInvitableRole,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";

// POST /api/members/invitations (task 1.5, R2.4). The owner makes a one-time invite link for one
// email address. The code comes back once, in this response, and is stored only as a hash.
// invite_member() checks the owner role and the email. Nothing here logs the email or the code.
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser({ strict: true });
  if (!auth.ok) return auth.response;
  const body = await readObject(request);
  if (
    !body ||
    !isUuid(body.circleId) ||
    !isInvitableRole(body.role) ||
    typeof body.email !== "string" ||
    body.email.length > 254
  ) {
    return errorResponse(400, "BAD_REQUEST");
  }
  const { data, error } = await auth.supabase.rpc("invite_member", {
    p_circle_id: body.circleId,
    p_role: body.role,
    p_email: body.email,
  });
  if (error) return fromDatabaseError(error);
  if (typeof data !== "string") return errorResponse(500, "SAVE_FAILED");
  return ok({ code: data });
}
