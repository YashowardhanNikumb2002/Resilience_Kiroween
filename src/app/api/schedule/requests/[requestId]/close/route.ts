import { requireUser } from "@/server/auth";
import { isUuid, readObject } from "@/server/member-api";
import {
  fromScheduleDatabaseError,
  scheduleError,
  scheduleOk,
} from "@/server/schedule-api";
// POST /api/schedule/requests/[requestId]/close (task 3.11, R19.6). The owner marks a note
// as handled; close_schedule_suggestion() is owner only and writes an audit entry.
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/schedule/requests/[requestId]/close">,
): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { requestId } = await ctx.params;
  const b = await readObject(request);
  if (!isUuid(requestId) || !b || !isUuid(b.circleId))
    return scheduleError(400, "BAD_REQUEST");
  const { error } = await auth.supabase.rpc("close_schedule_suggestion", {
    p_circle_id: b.circleId,
    p_id: requestId,
  });
  if (error) return fromScheduleDatabaseError(error);
  return scheduleOk();
}
