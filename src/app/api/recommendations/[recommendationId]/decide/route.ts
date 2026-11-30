import { requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";
import { parseSchedule, scheduleArgs } from "@/server/recommendation-input";

// POST /api/recommendations/[recommendationId]/decide (task 2.5, R13.3, R13.4, R13.8). The owner
// confirms or declines one proposed item; only the owner decides (2026-11-29, migration
// 20261129020000). Confirming makes one dated plan task labeled with who recommended it, in the
// time group the owner picks. Declining keeps the item with who declined it and when. The
// database checks the role and the version, and writes one audit entry. Listed in
// ALLOWED_WRITERS (scripts/lib/care-instructions-guard.mjs).
export async function POST(
  request: Request,
  { params }: { params: Promise<{ recommendationId: string }> },
): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { recommendationId } = await params;
  const b = await readObject(request);
  const schedule = b ? parseSchedule(b) : null;
  if (
    !b ||
    !schedule ||
    !isUuid(recommendationId) ||
    (b.decision !== "confirm" && b.decision !== "decline") ||
    !Number.isInteger(b.expectedVersion)
  ) {
    return errorResponse(400, "BAD_REQUEST");
  }
  // The database checks the role from the item's own circle and answers a missing item and a
  // forbidden one the same way (E-3).
  const { data, error } = await auth.supabase.rpc(
    "decide_clinician_recommendation",
    {
      p_recommendation_id: recommendationId,
      p_decision: b.decision,
      p_expected_version: b.expectedVersion,
      ...(b.decision === "confirm"
        ? scheduleArgs(schedule)
        : {
            p_time_group: null,
            p_shift_label: null,
            p_due_time: null,
            p_valid_from: null,
            p_valid_to: null,
          }),
    },
  );
  if (error) {
    if (error.code === "22008" || error.code === "22007")
      return errorResponse(400, "BAD_REQUEST");
    return fromDatabaseError(error);
  }
  const done = data as { status: string; version: number } | null;
  if (!done) return errorResponse(500, "SAVE_FAILED");
  return ok({ decision: done.status, version: done.version });
}
