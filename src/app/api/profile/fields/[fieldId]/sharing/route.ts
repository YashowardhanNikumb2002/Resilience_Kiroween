import { requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";

// POST /api/profile/fields/[fieldId]/sharing (task 1.6, R3.1). The owner chooses whether helpers
// can see a field and whether general guidance may use it. set_profile_field_sharing() checks the
// owner role and the version. The strict session check asks Supabase Auth.
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/profile/fields/[fieldId]/sharing">,
): Promise<Response> {
  const auth = await requireUser({ strict: true });
  if (!auth.ok) return auth.response;
  const { fieldId } = await ctx.params;
  const b = await readObject(request);
  if (
    !isUuid(fieldId) ||
    !b ||
    typeof b.helperVisible !== "boolean" ||
    typeof b.usableForGuidance !== "boolean" ||
    !Number.isInteger(b.expectedVersion)
  ) {
    return errorResponse(400, "BAD_REQUEST");
  }
  const { error } = await auth.supabase.rpc("set_profile_field_sharing", {
    p_field_id: fieldId,
    p_helper_visible: b.helperVisible,
    p_usable_for_guidance: b.usableForGuidance,
    p_expected_version: b.expectedVersion,
  });
  if (error) return fromDatabaseError(error);
  return ok();
}
