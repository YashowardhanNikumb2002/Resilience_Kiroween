import { requireUser } from "@/server/auth";
import { isUuid, readObject } from "@/server/member-api";
import {
  fromShiftDatabaseError,
  readText,
  shiftError,
  shiftOk,
} from "@/server/shift-api";

// POST /api/carried-over/[itemId]/close (task 3.7, R5.10). Marks a carried-over item done, or
// closes it without doing it (a short reason is required). close_carried_over_item() decides who
// may: anyone who did the task may mark it done; closing needs the owner, a family caregiver, or a
// helper from the item's shift; a medication check needs the owner, family, or the verify grant.
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/carried-over/[itemId]/close">,
): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { itemId } = await ctx.params;
  const body = await readObject(request);
  if (!isUuid(itemId) || (body?.how !== "completed" && body?.how !== "closed"))
    return shiftError(400, "BAD_REQUEST");
  const reason = readText(body.reason, 300);
  if (reason === null) return shiftError(422, "TOO_LONG");
  if (body.how === "closed" && !reason)
    return shiftError(422, "REASON_REQUIRED");
  const { error } = await auth.supabase.rpc("close_carried_over_item", {
    p_item_id: itemId,
    p_how: body.how,
    p_reason: body.how === "closed" ? reason : null,
  });
  if (error) return fromShiftDatabaseError(error);
  return shiftOk();
}
