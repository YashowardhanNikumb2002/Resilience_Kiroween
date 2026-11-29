import { requireRole, requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";
// POST /api/intake/submit (task 2.4, R15.2). Turns the saved sections into DRAFT profile fields
// and an inactive routine through submit_intake(). Nothing is used for guidance and no task can
// be recorded until the owner confirms. The reply has counts only, no answers.
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  if (!b || !isUuid(b.circleId)) return errorResponse(400, "BAD_REQUEST");
  const access = await requireRole(auth, b.circleId, [
    "owner",
    "family_caregiver",
  ]);
  if (!access.ok) return access.response;
  const { data, error } = await auth.supabase.rpc("submit_intake", {
    p_circle_id: b.circleId,
  });
  if (error) return fromDatabaseError(error);
  const r = data as Record<string, unknown> | null;
  if (!r) return errorResponse(500, "SAVE_FAILED");
  return ok({
    fieldsNew: Number(r.fields_new ?? 0),
    fieldsUpdated: Number(r.fields_updated ?? 0),
    fieldsKept: Number(r.fields_kept ?? 0),
    routineTasks: Number(r.routine_tasks ?? 0),
    preferredNameKept: r.preferred_name_kept === true,
    essentialsDone: r.essentials_done === true,
  });
}
