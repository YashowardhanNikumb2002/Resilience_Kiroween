import "server-only";
import type { ScheduleErrorCode } from "@/content/schedule-labels";
/**
 * Shared parts of the schedule routes (task 3.11). A refusal becomes one code from a fixed list;
 * the database text is never forwarded, and a note's text never reaches a log (P-4).
 */
const NO_STORE = { "cache-control": "no-store" };
const BY_HINT: Record<string, [number, ScheduleErrorCode]> = {
  version_conflict: [409, "VERSION_CONFLICT"],
  caregivers_invalid: [422, "CAREGIVERS_INVALID"],
  caregiver_not_member: [422, "CAREGIVERS_INVALID"],
  shift_starter_kept: [409, "STARTER_KEPT"],
  too_many_tasks: [422, "BAD_REQUEST"],
  task_not_in_plan: [422, "BAD_REQUEST"],
  one_target: [400, "BAD_REQUEST"],
  text_invalid: [422, "BAD_REQUEST"],
  too_many_open: [409, "TOO_MANY_OPEN"],
};
export function scheduleError(
  status: number,
  code: ScheduleErrorCode,
): Response {
  return Response.json(
    { status: "error", code },
    { status, headers: NO_STORE },
  );
}
export function scheduleOk(body: Record<string, unknown> = {}): Response {
  return Response.json({ status: "ok", ...body }, { headers: NO_STORE });
}
export function fromScheduleDatabaseError(error: {
  code?: string;
  hint?: string | null;
}): Response {
  if (error.code === "42501") return scheduleError(403, "ACCESS_DENIED");
  // A CHECK on shifts: the end after the start, at most 24 hours.
  if (error.code === "23514") return scheduleError(422, "TIMES_INVALID");
  const known = error.hint ? BY_HINT[error.hint] : undefined;
  if (known) return scheduleError(known[0], known[1]);
  return scheduleError(500, "SAVE_FAILED");
}
