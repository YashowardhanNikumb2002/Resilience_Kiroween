import { requireUser } from "@/server/auth";
import { isUuid } from "@/server/member-api";
import {
  fromShiftDatabaseError,
  shiftError,
  shiftOk,
} from "@/server/shift-api";
// POST /api/shifts/[shiftId]/start (task 3.6, R5.2). An assigned caregiver or the owner starts the
// shift. start_shift() checks who may, the time window, and keeps the first start if pressed twice.
export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/shifts/[shiftId]/start">,
): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { shiftId } = await ctx.params;
  if (!isUuid(shiftId)) return shiftError(400, "BAD_REQUEST");
  const { error } = await auth.supabase.rpc("start_shift", {
    p_shift_id: shiftId,
  });
  if (error) return fromShiftDatabaseError(error);
  return shiftOk();
}
