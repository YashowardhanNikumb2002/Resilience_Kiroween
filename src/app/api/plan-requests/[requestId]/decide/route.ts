import { requireRole, requireUser, accessDenied } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";
import { parseTask, toRpcTasks } from "@/lib/routine-input";
// POST /api/plan-requests/[requestId]/decide (proposed task 2.13). The owner adds the requested
// task to the routine, as asked or changed, or declines it. decide_plan_task_request() checks the
// owner role again, decides a request once, and writes the audit entry.
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/plan-requests/[requestId]/decide">,
): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { requestId } = await ctx.params;
  const body = await readObject(request);
  if (
    !isUuid(requestId) ||
    (body?.decision !== "approve" && body?.decision !== "decline")
  )
    return errorResponse(400, "BAD_REQUEST");
  let task: Record<string, unknown> | null = null;
  if (body.decision === "approve") {
    const parsed = parseTask(body.task);
    if (!parsed.ok)
      return Response.json(
        { status: "error", code: "BAD_REQUEST", problem: parsed.problem },
        { status: 400, headers: { "cache-control": "no-store" } },
      );
    task = toRpcTasks([parsed.task])[0];
  }
  // The circle comes from the request row, never from the body. A missing request and one the
  // caller may not read look the same.
  const { data: row, error: readError } = await auth.supabase
    .from("plan_task_requests")
    .select("circle_id")
    .eq("id", requestId)
    .maybeSingle();
  if (readError) return errorResponse(500, "SAVE_FAILED");
  if (!row) return accessDenied();
  const access = await requireRole(auth, row.circle_id as string, ["owner"]);
  if (!access.ok) return access.response;
  const { error } = await auth.supabase.rpc("decide_plan_task_request", {
    p_circle_id: row.circle_id,
    p_id: requestId,
    p_decision: body.decision,
    p_task: task,
  });
  if (error) return fromDatabaseError(error);
  return ok();
}
