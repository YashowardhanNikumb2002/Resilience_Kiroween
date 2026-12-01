import { RECOMMENDATION_KINDS } from "@/content/recommendation-labels";
import { requireRole, requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";
import { parseSchedule, scheduleArgs } from "@/server/recommendation-input";

// POST /api/recommendations (task 2.5, R13.1). An owner or family caregiver adds an item the
// care team recommended. It is saved as "proposed" and stays out of the daily plan until a
// person confirms it. The kinds here are the four non-medication ones: a medication reference
// cannot be added in P0 (OD-35), and the database refuses it for every role. The route is
// listed in ALLOWED_WRITERS (scripts/lib/care-instructions-guard.mjs). No guidance, suggestion
// or AI code may call the function it uses (R13.7).
// The screen sends a new clientId for each new item and reuses it on a retry (E-4).
//
// The owner's own items go straight into the plan (2026-11-29): the owner's form also sends the
// schedule, and this route confirms the item right after adding it, through
// decide_clinician_recommendation() as any confirmation. Only the owner decides items, so a family
// caregiver's item waits for the owner. A retry is safe: the add returns the same item, and an
// item that is already confirmed is not confirmed again. If the confirmation fails, the item
// stays proposed and the answer says why, so the owner can confirm it from the list.
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  const title = typeof b?.title === "string" ? b.title.trim() : "";
  const details = typeof b?.details === "string" ? b.details.trim() : "";
  const by = typeof b?.clinicianName === "string" ? b.clinicianName.trim() : "";
  if (
    !b ||
    !isUuid(b.circleId) ||
    !isUuid(b.clientId) ||
    typeof b.kind !== "string" ||
    !(RECOMMENDATION_KINDS as readonly string[]).includes(b.kind) ||
    title.length < 1 ||
    title.length > 120 ||
    details.length > 2000 ||
    by.length < 1 ||
    by.length > 120 ||
    typeof b.recommendedOn !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(b.recommendedOn)
  ) {
    return errorResponse(400, "BAD_REQUEST");
  }
  const schedule = b.timeGroup === undefined ? null : parseSchedule(b);
  if (b.timeGroup !== undefined && !schedule)
    return errorResponse(400, "BAD_REQUEST");
  const access = await requireRole(auth, b.circleId, [
    "owner",
    "family_caregiver",
  ]);
  if (!access.ok) return access.response;
  // Only the owner adds and confirms in one step. The database checks the role again.
  if (schedule) {
    const owner = await requireRole(auth, b.circleId, ["owner"]);
    if (!owner.ok) return owner.response;
  }
  const { data, error } = await auth.supabase.rpc(
    "add_clinician_recommendation",
    {
      p_circle_id: b.circleId,
      p_client_id: b.clientId,
      p_kind: b.kind,
      p_title: title,
      p_details: details === "" ? null : details,
      p_clinician_name: by,
      p_recommended_on: b.recommendedOn,
    },
  );
  if (error) {
    // A date such as 2026-02-31 is refused by the database as invalid input.
    if (error.code === "22008" || error.code === "22007")
      return errorResponse(400, "BAD_REQUEST");
    return fromDatabaseError(error);
  }
  const saved = data as { id: string; version: number; status: string } | null;
  if (!saved) return errorResponse(500, "SAVE_FAILED");
  if (!schedule || saved.status !== "proposed")
    return ok({
      id: saved.id,
      version: saved.version,
      itemStatus: saved.status,
    });
  const decided = await auth.supabase.rpc("decide_clinician_recommendation", {
    p_recommendation_id: saved.id,
    p_decision: "confirm",
    p_expected_version: saved.version,
    ...scheduleArgs(schedule),
  });
  // The add and the confirm are two calls. If the confirm fails, the item is still saved, as
  // proposed, and waits under "Waiting for a decision". Say so, instead of an error that reads as
  // if nothing was saved (review on #114). The owner confirms it from the list.
  const done = decided.error
    ? null
    : (decided.data as { version: number; status: string } | null);
  if (!done)
    return ok({
      id: saved.id,
      version: saved.version,
      itemStatus: saved.status,
      confirmed: false,
    });
  return ok({ id: saved.id, version: done.version, itemStatus: done.status });
}
