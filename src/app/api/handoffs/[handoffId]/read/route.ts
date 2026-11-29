import { requireUser } from "@/server/auth";
import { isUuid } from "@/server/member-api";
import {
  fromShiftDatabaseError,
  shiftError,
  shiftOk,
} from "@/server/shift-api";
// POST /api/handoffs/[handoffId]/read (task 3.6, R5.9, OD-27). The mark-read button on the last
// handoff. mark_handoff_read() checks the reader may read it and writes the handoff_read audit
// entry; reading twice keeps the first time. Reading never blocks starting the shift.
export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/handoffs/[handoffId]/read">,
): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { handoffId } = await ctx.params;
  if (!isUuid(handoffId)) return shiftError(400, "BAD_REQUEST");
  const { error } = await auth.supabase.rpc("mark_handoff_read", {
    p_handoff_id: handoffId,
  });
  if (error) return fromShiftDatabaseError(error);
  return shiftOk();
}
