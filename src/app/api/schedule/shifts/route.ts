import { requireUser } from "@/server/auth";
import { isUuid, readObject } from "@/server/member-api";
import {
  fromScheduleDatabaseError,
  scheduleError,
  scheduleOk,
} from "@/server/schedule-api";
import { isDate, isTime, zonedToUtc } from "@/server/zoned-time";
// POST /api/schedule/shifts (task 3.11, R19.2, R19.5). The owner creates or edits a shift and picks
// its tasks: save_shift() then set_shift_tasks(). Both are owner only in the database, and each
// writes an audit entry. Times come in as "HH:MM" in the circle's time zone; an end at or before
// the start is on the next day.
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  const ids = (v: unknown, max: number) =>
    Array.isArray(v) && v.length <= max && v.every(isUuid)
      ? (v as string[])
      : null;
  const caregivers = ids(b?.caregiverIds, 10);
  const tasks = ids(b?.taskIds, 50);
  const version = b?.expectedVersion;
  if (
    !b ||
    !isUuid(b.circleId) ||
    !(b.shiftId === null || isUuid(b.shiftId)) ||
    !(
      version === null ||
      (Number.isInteger(version) && (version as number) > 0)
    ) ||
    !isDate(b.date) ||
    !isTime(b.start) ||
    !isTime(b.end) ||
    !(
      b.label === null ||
      (typeof b.label === "string" && b.label.length <= 60)
    ) ||
    !caregivers ||
    !tasks
  )
    return scheduleError(400, "BAD_REQUEST");
  if (caregivers.length === 0) return scheduleError(422, "CAREGIVERS_INVALID");
  const circle = await auth.supabase
    .from("care_circles")
    .select("time_zone")
    .eq("id", b.circleId)
    .maybeSingle();
  if (circle.error) return scheduleError(500, "SAVE_FAILED");
  if (!circle.data) return scheduleError(403, "ACCESS_DENIED");
  const tz = (circle.data.time_zone as string) ?? "UTC";
  const startAt = zonedToUtc(b.date as string, b.start as string, tz);
  let endAt = zonedToUtc(b.date as string, b.end as string, tz);
  if (startAt && endAt && endAt <= startAt)
    endAt = zonedToUtc(b.date as string, b.end as string, tz, 1);
  if (!startAt || !endAt) return scheduleError(422, "TIMES_INVALID");
  const saved = await auth.supabase.rpc("save_shift", {
    p_circle_id: b.circleId,
    p_shift_id: b.shiftId,
    p_expected_version: version,
    p_shift_date: b.date,
    p_starts_at: startAt.toISOString(),
    p_ends_at: endAt.toISOString(),
    p_label:
      typeof b.label === "string" && b.label.trim() ? b.label.trim() : null,
    p_caregiver_ids: caregivers,
  });
  if (saved.error) return fromScheduleDatabaseError(saved.error);
  const shift = saved.data as { id: string; version: number };
  const picked = await auth.supabase.rpc("set_shift_tasks", {
    p_circle_id: b.circleId,
    p_shift_id: shift.id,
    p_task_ids: tasks,
  });
  if (picked.error) return fromScheduleDatabaseError(picked.error);
  return scheduleOk({ id: shift.id, version: shift.version });
}
