import { isIntakeSection } from "@/content/intake-labels";
import { requireRole, requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";
// POST /api/intake/[section] (task 2.4, R15.1). Autosaves one intake section. Owner or family
// caregiver. `expectedVersion` is null for a section that was never saved (E-5). The database
// checks the shape of the answers. The answers are free text about a person, so this route
// never logs them (P-4). On a stale version the reply carries the latest saved answers, so the
// screen can offer "Keep what I typed" or "Use the latest" and nothing is overwritten silently.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ section: string }> },
): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { section } = await params;
  const b = await readObject(request);
  const answers = b?.answers;
  if (
    !isIntakeSection(section) ||
    !b ||
    !isUuid(b.circleId) ||
    !answers ||
    typeof answers !== "object" ||
    Array.isArray(answers) ||
    !(
      b.expectedVersion === null ||
      (Number.isInteger(b.expectedVersion) &&
        (b.expectedVersion as number) >= 1)
    )
  ) {
    return errorResponse(400, "BAD_REQUEST");
  }
  // The intake is the owner's (R15, R15.9); the database refuses anyone else too (review on #121).
  const access = await requireRole(auth, b.circleId, ["owner"]);
  if (!access.ok) return access.response;
  const { data, error } = await auth.supabase.rpc("save_intake_section", {
    p_circle_id: b.circleId,
    p_section: section,
    p_answers: answers,
    p_expected_version: b.expectedVersion,
  });
  if (error) {
    if (error.hint === "version_conflict") {
      const { data: latest } = await auth.supabase
        .from("intake_forms")
        .select("version, answers")
        .eq("circle_id", b.circleId)
        .eq("section", section)
        .maybeSingle();
      return Response.json(
        {
          status: "error",
          code: "VERSION_CONFLICT",
          latest: latest
            ? { version: latest.version as number, answers: latest.answers }
            : null,
        },
        { status: 409, headers: { "cache-control": "no-store" } },
      );
    }
    return fromDatabaseError(error);
  }
  const saved = data as { version: number; status: string } | null;
  if (!saved) return errorResponse(500, "SAVE_FAILED");
  return ok({ version: saved.version, intakeStatus: saved.status });
}
