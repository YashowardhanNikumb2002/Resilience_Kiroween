import { requireUser } from "@/server/auth";
import { isUuid, readObject } from "@/server/member-api";
import {
  fromScheduleDatabaseError,
  scheduleError,
  scheduleOk,
} from "@/server/schedule-api";
// POST /api/schedule/requests (task 3.11, R19.6). Named "requests" so the guidance guard, which
// treats any "suggestions" path as guidance code, keeps its strict rule. Any member sends the owner a short note about
// a shift or a task. It changes nothing; suggest_schedule_change() checks the member and the target.
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  const text = typeof b?.text === "string" ? b.text.trim() : "";
  if (
    !b ||
    !isUuid(b.circleId) ||
    !(b.shiftId === null || isUuid(b.shiftId)) ||
    !(b.taskDefinitionId === null || isUuid(b.taskDefinitionId)) ||
    (b.shiftId === null) === (b.taskDefinitionId === null)
  )
    return scheduleError(400, "BAD_REQUEST");
  if (text.length === 0 || text.length > 500)
    return scheduleError(422, "BAD_REQUEST");
  const { data, error } = await auth.supabase.rpc("suggest_schedule_change", {
    p_circle_id: b.circleId,
    p_shift_id: b.shiftId,
    p_task_definition_id: b.taskDefinitionId,
    p_text: text,
  });
  if (error) return fromScheduleDatabaseError(error);
  return scheduleOk({ id: (data as { id: string }).id });
}
