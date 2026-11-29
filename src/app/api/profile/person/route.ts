import { requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";

// POST /api/profile/person (task 1.6, R3.2). Owner or family caregiver sets the preferred name.
// Only an owner can create the profile. save_person_profile() checks the role and the version.
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  const name =
    typeof b?.preferredName === "string" ? b.preferredName.trim() : "";
  if (
    !b ||
    !isUuid(b.circleId) ||
    name.length < 1 ||
    name.length > 60 ||
    !(b.expectedVersion === null || Number.isInteger(b.expectedVersion))
  ) {
    return errorResponse(400, "BAD_REQUEST");
  }
  const { error } = await auth.supabase.rpc("save_person_profile", {
    p_circle_id: b.circleId,
    p_preferred_name: name,
    p_expected_version: b.expectedVersion,
  });
  if (error) return fromDatabaseError(error);
  return ok();
}
