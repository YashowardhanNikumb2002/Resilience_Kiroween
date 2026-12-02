import { requireUser } from "@/server/auth";
import { isUuid, readObject } from "@/server/member-api";
import {
  fromShiftDatabaseError,
  readText,
  shiftError,
  shiftOk,
} from "@/server/shift-api";

// POST /api/handoffs/[handoffId]/addenda (task 3.7, R5.11). A submitted handoff is never edited;
// a correction is a visible addendum with author and time. add_handoff_addendum() lets the
// author, the owner and family caregivers add one.
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/handoffs/[handoffId]/addenda">,
): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { handoffId } = await ctx.params;
  const body = await readObject(request);
  if (!isUuid(handoffId) || !body) return shiftError(400, "BAD_REQUEST");
  const text = readText(body.text, 2000);
  if (text === null) return shiftError(422, "TOO_LONG");
  if (!text) return shiftError(422, "TEXT_REQUIRED");
  const { error } = await auth.supabase.rpc("add_handoff_addendum", {
    p_handoff_id: handoffId,
    p_text: text,
  });
  if (error) return fromShiftDatabaseError(error);
  return shiftOk();
}
