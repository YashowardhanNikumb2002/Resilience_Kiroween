import { accessDenied, requireRole, requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  ok,
  readObject,
} from "@/server/member-api";
import { parseRoutineInput, toRpcTasks } from "@/lib/routine-input";
import { canEditPlan } from "@/server/plan-access";
// POST /api/routine (owner-only routine editor, R4.1, R4.14). Saves the routine and its tasks in
// one explicit save through public.save_routine_template(), which checks the version, switches
// off tasks left out of the list (never deletes them) and writes one audit entry. The route
// accepts the owner and any member the owner switched "Can edit the plan" on for (R4.1, R20.1,
// OD-42), the same rule the database applies.
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const body = await readObject(request);
  const parsed = parseRoutineInput(body);
  if (!parsed.ok) {
    return Response.json(
      {
        status: "error",
        code: "BAD_REQUEST",
        ...(parsed.taskIndex !== undefined
          ? { taskIndex: parsed.taskIndex, problem: parsed.problem }
          : {}),
      },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }
  const v = parsed.value;
  const access = await requireRole(auth, v.circleId, [
    "owner",
    "family_caregiver",
    "professional_helper",
  ]);
  if (!access.ok) return access.response;
  if (!(await canEditPlan(auth.supabase, v.circleId))) return accessDenied();
  const { data, error } = await auth.supabase.rpc("save_routine_template", {
    p_circle_id: v.circleId,
    p_template_id: v.templateId,
    p_expected_version: v.expectedVersion,
    p_name: v.name,
    // A new routine starts active. An edit keeps the routine's current state, unless the owner
    // chose to switch it on with this save.
    p_is_active: v.templateId === null || v.activate ? true : null,
    p_tasks: toRpcTasks(v.tasks),
  });
  if (error) return fromDatabaseError(error);
  const saved = data as { id: string; version: number } | null;
  if (!saved) return errorResponse(500, "SAVE_FAILED");
  return ok({ id: saved.id, version: saved.version });
}
