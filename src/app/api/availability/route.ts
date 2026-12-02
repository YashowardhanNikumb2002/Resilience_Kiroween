import { requireRole, requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";
// POST /api/availability (task 2.4, R15.1). A member saves their own days, hours and limits.
// Every role may save their own row. The database checks the days and times.
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  if (
    !b ||
    !isUuid(b.circleId) ||
    !Array.isArray(b.daysAndHours) ||
    b.daysAndHours.length > 14 ||
    typeof b.limits !== "string" ||
    b.limits.length > 500 ||
    !(
      b.expectedVersion === null ||
      (Number.isInteger(b.expectedVersion) &&
        (b.expectedVersion as number) >= 1)
    )
  ) {
    return errorResponse(400, "BAD_REQUEST");
  }
  const access = await requireRole(auth, b.circleId, [
    "owner",
    "family_caregiver",
    "professional_helper",
  ]);
  if (!access.ok) return access.response;
  const { data, error } = await auth.supabase.rpc("save_my_availability", {
    p_circle_id: b.circleId,
    p_days_and_hours: b.daysAndHours,
    p_limits: b.limits,
    p_expected_version: b.expectedVersion,
  });
  if (error) return fromDatabaseError(error);
  const saved = data as { version: number } | null;
  if (!saved) return errorResponse(500, "SAVE_FAILED");
  return ok({ version: saved.version });
}
