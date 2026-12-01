import { requireRole, requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";
// POST /api/intake/submit (task 2.4, R15.2). Turns the saved sections into DRAFT profile fields
// and an inactive routine through submit_intake(). Nothing is used for guidance and no task can
// be recorded until the owner confirms. The reply has counts only, no answers.
//
// When the OWNER sends, the owner is the one who wrote the answers, so the details the owner wrote
// are confirmed in the same request, with the same confirm_intake_fields() function the review
// screen uses (owner only, audited). This is skipped when anyone else saved a section that is
// still waiting, because the owner has not seen those answers. The routine stays a draft.
export async function POST(request: Request): Promise<Response> {
  // Strict: confirming changes the profile, so a revoked session is refused at once.
  const auth = await requireUser({ strict: true });
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  if (!b || !isUuid(b.circleId)) return errorResponse(400, "BAD_REQUEST");
  // The intake is the owner's (R15, R15.9); the database refuses anyone else too (review on #121).
  const access = await requireRole(auth, b.circleId, ["owner"]);
  if (!access.ok) return access.response;
  const asOwner = await requireRole(auth, b.circleId, ["owner"]);
  // Who last saved each section that is about to be sent. Read before sending, because sending
  // changes the status.
  let allMine = false;
  if (asOwner.ok) {
    const waiting = await auth.supabase
      .from("intake_forms")
      .select("updated_by")
      .eq("circle_id", b.circleId)
      .eq("status", "in_progress");
    allMine =
      !waiting.error &&
      (waiting.data ?? []).every((row) => row.updated_by === auth.userId);
  }
  const { data, error } = await auth.supabase.rpc("submit_intake", {
    p_circle_id: b.circleId,
  });
  if (error) return fromDatabaseError(error);
  const r = data as Record<string, unknown> | null;
  if (!r) return errorResponse(500, "SAVE_FAILED");
  // The owner's own drafts only: details last written by this owner. A draft a family caregiver
  // sent earlier stays for the owner's review.
  let confirmed = 0;
  let draftsLeft: number | null = null;
  if (asOwner.ok && allMine) {
    const mine = await auth.supabase
      .from("profile_fields")
      .select("id")
      .eq("circle_id", b.circleId)
      .eq("review_status", "draft_from_intake")
      .eq("updated_by", auth.userId);
    const ids = mine.error ? [] : (mine.data ?? []).map((row) => row.id);
    if (ids.length > 0) {
      const done = await auth.supabase.rpc("confirm_intake_fields", {
        p_circle_id: b.circleId,
        p_field_ids: ids,
      });
      // If this fails the details stay drafts, and the review screen still lists them.
      if (!done.error && done.data) {
        const c = done.data as { confirmed?: number; drafts_left?: number };
        confirmed = Number(c.confirmed ?? 0);
        draftsLeft = Number(c.drafts_left ?? 0);
      }
    }
  }
  return ok({
    fieldsNew: Number(r.fields_new ?? 0),
    fieldsUpdated: Number(r.fields_updated ?? 0),
    fieldsKept: Number(r.fields_kept ?? 0),
    routineTasks: Number(r.routine_tasks ?? 0),
    preferredNameKept: r.preferred_name_kept === true,
    essentialsDone: r.essentials_done === true,
    confirmed,
    draftsLeft,
  });
}
