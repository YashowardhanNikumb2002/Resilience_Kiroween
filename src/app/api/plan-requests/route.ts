import { accessDenied, requireRole, requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";
import { canEditPlan } from "@/server/plan-access";
import { parseTask, toRpcTasks } from "@/lib/routine-input";
// POST /api/plan-requests (proposed task 2.13, R4.19 proposed). A member the owner switched "Can
// edit the plan" on for asks to add one task. request_plan_task() checks the same rule again,
// refuses the owner (who adds tasks in the routine editor), and changes nothing in the routine.
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const body = await readObject(request);
  if (!body || !isUuid(body.circleId)) return errorResponse(400, "BAD_REQUEST");
  const parsed = parseTask(body.task);
  if (!parsed.ok)
    return Response.json(
      { status: "error", code: "BAD_REQUEST", problem: parsed.problem },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  const access = await requireRole(auth, body.circleId, [
    "family_caregiver",
    "professional_helper",
  ]);
  if (!access.ok) return access.response;
  if (!(await canEditPlan(auth.supabase, body.circleId))) return accessDenied();
  const { data, error } = await auth.supabase.rpc("request_plan_task", {
    p_circle_id: body.circleId,
    p_task: toRpcTasks([parsed.task])[0],
  });
  if (error) return fromDatabaseError(error);
  return ok({ id: (data as { id: string }).id });
}
