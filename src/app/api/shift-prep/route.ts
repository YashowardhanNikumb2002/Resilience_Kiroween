import { requireUser } from "@/server/auth";
import { isUuid, readObject } from "@/server/member-api";
import { LEAD_MINUTES_MAX, LEAD_MINUTES_MIN } from "@/lib/shift-prep";
// POST /api/shift-prep (task 3.12, R16.2, R16.4, R16.5). Marks the preparation task done or "not
// needed today", saves the friendly line and the lead time, through update_shift_prep(): the
// owner or a caregiver on the shift, with the version it opened. The line is never logged (P-4).
const NO_STORE = { "cache-control": "no-store" };
const fail = (status: number, code: string) =>
  Response.json({ status: "error", code }, { status, headers: NO_STORE });
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  const lead = b?.leadMinutes;
  if (
    !b ||
    !isUuid(b.circleId) ||
    !isUuid(b.shiftId) ||
    !Number.isInteger(b.expectedVersion) ||
    !["pending", "done", "not_needed"].includes(b.status as string) ||
    !(
      b.friendlyLine === null ||
      (typeof b.friendlyLine === "string" && b.friendlyLine.length <= 200)
    ) ||
    !Number.isInteger(lead) ||
    (lead as number) < LEAD_MINUTES_MIN ||
    (lead as number) > LEAD_MINUTES_MAX
  )
    return fail(400, "BAD_REQUEST");
  const { data, error } = await auth.supabase.rpc("update_shift_prep", {
    p_circle_id: b.circleId,
    p_shift_id: b.shiftId,
    p_expected_version: b.expectedVersion,
    p_status: b.status,
    p_friendly_line: b.friendlyLine,
    p_lead_minutes: lead,
  });
  if (error) {
    if (error.code === "42501") return fail(403, "ACCESS_DENIED");
    if (error.hint === "version_conflict") return fail(409, "VERSION_CONFLICT");
    if (error.code === "22023") return fail(422, "BAD_REQUEST");
    return fail(500, "SAVE_FAILED");
  }
  // Under its own key: the row's own `status` (done, not_needed) must not replace "ok".
  return Response.json({ status: "ok", prep: data }, { headers: NO_STORE });
}
