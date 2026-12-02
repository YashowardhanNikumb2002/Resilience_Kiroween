import { requireRole, requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";
// POST /api/intake/confirm (task 2.4, R15.2, S-6). The owner confirms draft profile details from
// the intake. Confirming is audited by the database function. Unticked details stay drafts.
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser({ strict: true });
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  if (
    !b ||
    !isUuid(b.circleId) ||
    !Array.isArray(b.fieldIds) ||
    b.fieldIds.length < 1 ||
    b.fieldIds.length > 200 ||
    !b.fieldIds.every(isUuid)
  ) {
    return errorResponse(400, "BAD_REQUEST");
  }
  const access = await requireRole(auth, b.circleId, ["owner"]);
  if (!access.ok) return access.response;
  const { data, error } = await auth.supabase.rpc("confirm_intake_fields", {
    p_circle_id: b.circleId,
    p_field_ids: b.fieldIds,
  });
  if (error) return fromDatabaseError(error);
  const r = data as { confirmed?: number; drafts_left?: number } | null;
  return ok({ confirmed: r?.confirmed ?? 0, draftsLeft: r?.drafts_left ?? 0 });
}
