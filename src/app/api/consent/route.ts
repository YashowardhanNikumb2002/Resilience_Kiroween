import { requireUser } from "@/server/auth";
import {
  errorResponse,
  fromDatabaseError,
  isUuid,
  ok,
  readObject,
} from "@/server/member-api";

const DECISION_MAKERS = ["person", "legal_decision_maker"];
const ASSENTS = ["given", "declined", "not_feasible", "not_asked"];

// POST /api/consent (task 1.5, R2.6, OD-29). The owner saves the circle's consent. The old record
// is revoked and a new one is written in one transaction, and an audit entry follows from the
// database trigger. `expectedVersion` is the version the owner saw, or null when none existed (E-5).
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser({ strict: true });
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  if (
    !b ||
    !isUuid(b.circleId) ||
    !(b.expectedVersion === null || Number.isInteger(b.expectedVersion)) ||
    typeof b.decisionMaker !== "string" ||
    !DECISION_MAKERS.includes(b.decisionMaker) ||
    typeof b.assent !== "string" ||
    !ASSENTS.includes(b.assent) ||
    typeof b.purposeCare !== "boolean" ||
    typeof b.purposeGuidance !== "boolean" ||
    typeof b.allowAi !== "boolean" ||
    typeof b.allowTrends !== "boolean" ||
    typeof b.consentDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(b.consentDate)
  ) {
    return errorResponse(400, "BAD_REQUEST");
  }
  const { error } = await auth.supabase.rpc("save_consent", {
    p_circle_id: b.circleId,
    p_expected_version: b.expectedVersion,
    p_decision_maker_type: b.decisionMaker,
    p_assent_status: b.assent,
    p_purpose_care_coordination: b.purposeCare,
    p_purpose_personalized_guidance: b.purposeGuidance,
    p_allow_ai_assistance: b.allowAi,
    p_allow_deidentified_trends: b.allowTrends,
    p_consent_date: b.consentDate,
  });
  if (error) {
    // A date such as 2026-02-31 is refused by the database as invalid input.
    if (error.code === "22008" || error.code === "22007")
      return errorResponse(400, "BAD_REQUEST");
    return fromDatabaseError(error);
  }
  return ok();
}
