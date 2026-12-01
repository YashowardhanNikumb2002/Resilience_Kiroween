import { requireUser } from "@/server/auth";
import { isUuid, readObject } from "@/server/member-api";
import {
  fromShiftDatabaseError,
  shiftError,
  shiftOk,
} from "@/server/shift-api";

// POST /api/handoff-notes/[noteId]/decide (task 3.7, R5.14). An owner or family caregiver confirms
// or declines a helper's proposed profile note with one tap. decide_profile_note() checks the role.
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/handoff-notes/[noteId]/decide">,
): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { noteId } = await ctx.params;
  const body = await readObject(request);
  if (
    !isUuid(noteId) ||
    (body?.decision !== "confirm" && body?.decision !== "decline")
  )
    return shiftError(400, "BAD_REQUEST");
  const { error } = await auth.supabase.rpc("decide_profile_note", {
    p_note_id: noteId,
    p_decision: body.decision,
  });
  if (error) return fromShiftDatabaseError(error);
  return shiftOk();
}
