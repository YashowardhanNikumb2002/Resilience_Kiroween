import { requireUser } from "@/server/auth";
import { isUuid, readObject } from "@/server/member-api";
import { shiftError, shiftErrorCode, shiftOk } from "@/server/shift-api";

// POST /api/handoffs/[handoffId]/submit (task 3.7, R5.6 to R5.8). submit_handoff() applies the
// rules: coverage required, an empty "What did not go as planned" or "Priorities" needs "Nothing
// to report?" confirmed, and carry-forward. When another handoff for the shift was submitted
// first, the answer says so and, if the caller may read it, gives its id for an addendum.
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/handoffs/[handoffId]/submit">,
): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { handoffId } = await ctx.params;
  const body = await readObject(request);
  if (
    !isUuid(handoffId) ||
    !body ||
    !Number.isInteger(body.version) ||
    (body.version as number) < 1
  )
    return shiftError(400, "BAD_REQUEST");
  const { data, error } = await auth.supabase.rpc("submit_handoff", {
    p_handoff_id: handoffId,
    p_expected_version: body.version,
    p_confirm_nothing_in_exceptions: body.confirmNothingInExceptions === true,
    p_confirm_nothing_in_priorities: body.confirmNothingInPriorities === true,
  });
  if (error) {
    // Two drafts for one shift submitted at the same moment: the unique index answers with 23505
    // (review on #54). Only this route reads it that way; elsewhere it is an ordinary failure.
    const [status, code] =
      error.code === "23505"
        ? ([409, "SHIFT_HANDOFF_SUBMITTED"] as const)
        : shiftErrorCode(error);
    if (code !== "SHIFT_HANDOFF_SUBMITTED") return shiftError(status, code);
    const mine = await auth.supabase
      .from("handoffs")
      .select("shift_id")
      .eq("id", handoffId)
      .maybeSingle();
    const other = mine.data
      ? await auth.supabase
          .from("handoffs")
          .select("id")
          .eq("shift_id", mine.data.shift_id as string)
          .eq("status", "submitted")
          .maybeSingle()
      : null;
    return shiftError(status, code, {
      submittedHandoffId: (other?.data?.id as string | undefined) ?? null,
    });
  }
  return shiftOk({ id: (data as { id: string }).id });
}
