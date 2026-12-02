import { requireRole, requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";
import { toRpcTasks } from "@/lib/routine-input";
import { loadDraftRoutine } from "@/server/intake";
// POST /api/intake/activate (task 2.4, R15.2). The owner turns on the routine the intake made.
// The tasks come from the database, not from the request, so the owner turns on exactly the
// list they reviewed. save_routine_template() switches the old routine off, switches these
// tasks on and writes one `routine_template_saved` audit entry. A stale version gives a conflict.
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser({ strict: true });
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  if (
    !b ||
    !isUuid(b.circleId) ||
    !isUuid(b.templateId) ||
    !Number.isInteger(b.expectedVersion) ||
    (b.expectedVersion as number) < 1
  ) {
    return errorResponse(400, "BAD_REQUEST");
  }
  const access = await requireRole(auth, b.circleId, ["owner"]);
  if (!access.ok) return access.response;
  const loaded = await loadDraftRoutine(auth.supabase, b.circleId);
  if (loaded.status !== "ok") return errorResponse(500, "SAVE_FAILED");
  // Only the routine the intake made can be turned on here.
  if (!loaded.routine || loaded.routine.templateId !== b.templateId) {
    return errorResponse(403, "ACCESS_DENIED");
  }
  // Already on: the owner may have switched tasks off since, and this must not switch them back.
  if (loaded.routine.isActive) return errorResponse(409, "NOT_A_DRAFT");
  const { data, error } = await auth.supabase.rpc("save_routine_template", {
    p_circle_id: b.circleId,
    p_template_id: b.templateId,
    p_expected_version: b.expectedVersion,
    p_name: loaded.routine.name,
    p_is_active: true,
    p_tasks: toRpcTasks(loaded.routine.tasks),
  });
  if (error) return fromDatabaseError(error);
  const saved = data as { version: number } | null;
  if (!saved) return errorResponse(500, "SAVE_FAILED");
  return ok({ version: saved.version });
}
