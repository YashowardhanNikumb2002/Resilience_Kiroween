import { PROFILE_GROUPS } from "@/content/profile-labels";
import { requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";

const KEY = /^[a-z][a-z0-9_:-]{0,79}$/;

// POST /api/profile/fields (task 1.6, R3.1, R3.3). Owner or family caregiver adds or edits one
// profile field. `expectedVersion` is null for a new field. A new field is hidden from helpers if
// it is in Known context, and is not used for guidance until the owner says so (database rule).
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  const value = typeof b?.value === "string" ? b.value.trim() : "";
  if (
    !b ||
    !isUuid(b.circleId) ||
    typeof b.group !== "string" ||
    !(PROFILE_GROUPS as readonly string[]).includes(b.group) ||
    typeof b.fieldKey !== "string" ||
    !KEY.test(b.fieldKey) ||
    value.length < 1 ||
    value.length > 2000 ||
    !(b.expectedVersion === null || Number.isInteger(b.expectedVersion))
  ) {
    return errorResponse(400, "BAD_REQUEST");
  }
  const { error } = await auth.supabase.rpc("save_profile_field", {
    p_circle_id: b.circleId,
    p_group: b.group,
    p_field_key: b.fieldKey,
    p_value_text: value,
    p_expected_version: b.expectedVersion,
  });
  if (error) return fromDatabaseError(error);
  return ok();
}
