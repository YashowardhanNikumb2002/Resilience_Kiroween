import { PROFILE_GROUP_LABELS } from "@/content/profile-labels";
import { requireUser } from "@/server/auth";
import { isUuid, readObject } from "@/server/member-api";
import {
  fromShiftDatabaseError,
  readText,
  shiftError,
  shiftOk,
} from "@/server/shift-api";

// POST /api/handoffs/[handoffId]/profile-notes (task 3.7, R5.14). "Add to profile" from a
// handoff. add_profile_note_from_handoff() saves an owner's or family caregiver's note to the
// profile with source "handoff", turns a helper's into a proposal, refuses medication words, and
// never touches care instructions (S-6).
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/handoffs/[handoffId]/profile-notes">,
): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { handoffId } = await ctx.params;
  const body = await readObject(request);
  if (
    !isUuid(handoffId) ||
    !body ||
    typeof body.group !== "string" ||
    !Object.hasOwn(PROFILE_GROUP_LABELS, body.group)
  )
    return shiftError(400, "BAD_REQUEST");
  const text = readText(body.text, 2000);
  if (text === null) return shiftError(422, "TOO_LONG");
  if (!text) return shiftError(422, "TEXT_REQUIRED");
  const { data, error } = await auth.supabase.rpc(
    "add_profile_note_from_handoff",
    { p_handoff_id: handoffId, p_group: body.group, p_text: text },
  );
  if (error) return fromShiftDatabaseError(error);
  return shiftOk({ noteStatus: (data as { status: string }).status });
}
