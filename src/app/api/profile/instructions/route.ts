import { INSTRUCTION_KINDS } from "@/content/profile-labels";
import { requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";

// POST /api/profile/instructions (task 1.6, R3.5, S-10). The owner enters or edits one item in
// the clinician and care team section. This is the only route that writes care instructions.
// It is listed in ALLOWED_WRITERS (scripts/lib/care-instructions-guard.mjs), and no guidance,
// suggestion or AI code may call the database function it uses. The function records who
// confirmed the item and when, and the item keeps who recommended it and when.
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser({ strict: true });
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  const title = typeof b?.title === "string" ? b.title.trim() : "";
  const details = typeof b?.details === "string" ? b.details.trim() : "";
  const by = typeof b?.recommendedBy === "string" ? b.recommendedBy.trim() : "";
  if (
    !b ||
    !isUuid(b.circleId) ||
    !(b.instructionId === null || isUuid(b.instructionId)) ||
    typeof b.kind !== "string" ||
    !(INSTRUCTION_KINDS as readonly string[]).includes(b.kind) ||
    title.length < 1 ||
    title.length > 120 ||
    details.length < 1 ||
    details.length > 2000 ||
    by.length < 1 ||
    by.length > 120 ||
    typeof b.recommendedOn !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(b.recommendedOn) ||
    !(b.expectedVersion === null || Number.isInteger(b.expectedVersion))
  ) {
    return errorResponse(400, "BAD_REQUEST");
  }
  const { error } = await auth.supabase.rpc("save_clinician_instruction", {
    p_circle_id: b.circleId,
    p_instruction_id: b.instructionId,
    p_kind: b.kind,
    p_title: title,
    p_details: details,
    p_recommended_by: by,
    p_recommended_on: b.recommendedOn,
    p_expected_version: b.expectedVersion,
  });
  if (error) {
    // A date such as 2026-02-31 is refused by the database as invalid input.
    if (error.code === "22008" || error.code === "22007")
      return errorResponse(400, "BAD_REQUEST");
    return fromDatabaseError(error);
  }
  return ok();
}
