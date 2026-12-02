import { requireUser } from "@/server/auth";
import { normalizeInitials } from "@/content/shift-labels";
import { isUuid, readObject } from "@/server/member-api";
import { shiftError, shiftErrorCode, shiftOk } from "@/server/shift-api";

// POST /api/handoffs/[handoffId]/submit (tasks 3.7 and 3.10, R5.6 to R5.8). submit_handoff()
// applies the OD-44 rules: the initials as the signature and a choice for every unfinished task,
// nothing else; then carry-forward of the added tasks only. When another handoff for the shift was
// submitted first, the answer says so and, if the caller may read it, gives its id for an addendum.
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
    (body.version as number) < 1 ||
    typeof body.initials !== "string" ||
    body.initials.length > 20
  )
    return shiftError(400, "BAD_REQUEST");
  const { data, error } = await auth.supabase.rpc("submit_handoff", {
    p_handoff_id: handoffId,
    p_expected_version: body.version,
    // "J.R." signs as "JR", as on the screen (review on #138).
    p_initials: normalizeInitials(body.initials),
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
    // Through the function, so the owner's access switches (task 1.14) do not hide it.
    const other = mine.data
      ? await auth.supabase.rpc("submitted_handoff_of_shift", {
          p_shift_id: mine.data.shift_id as string,
        })
      : null;
    const otherId = (other?.data as string | null | undefined) ?? null;
    const readable = otherId
      ? await auth.supabase.rpc("can_read_handoff", { p_handoff_id: otherId })
      : null;
    return shiftError(status, code, {
      submittedHandoffId: readable?.data === true ? otherId : null,
    });
  }
  return shiftOk({ id: (data as { id: string }).id });
}
