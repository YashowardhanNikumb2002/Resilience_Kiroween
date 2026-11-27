import { requireUser } from "@/server/auth";
import { parseGuidanceInput } from "@/server/guidance/input";
import { runGuidance } from "@/server/guidance/respond";
import { safeLog, safeLogError, type ErrorCode } from "@/server/safe-log";

// POST /api/guidance (task 4.3, R7.1 to R7.13). The caregiver describes what is happening, or
// picks a scenario card. The answer comes only from approved library cards, with the urgent
// notice first when a red-flag rule matches or cannot be checked. The caregiver's words are saved
// in the guidance log under row-level security and never written to server logs (P-4).
const ROUTE = "/api/guidance" as const;
const NO_STORE = { "cache-control": "no-store" };
export async function POST(request: Request): Promise<Response> {
  const started = Date.now();
  const done = (
    status: number,
    body: { status: "ok" | "error"; code?: ErrorCode } & Record<
      string,
      unknown
    >,
  ) => {
    const fields = {
      route: ROUTE,
      status,
      code: body.code ?? "OK",
      latencyMs: Date.now() - started,
    };
    if (status >= 500) safeLogError("request_done", fields);
    else safeLog("request_done", fields);
    return Response.json(body, { status, headers: NO_STORE });
  };
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return done(422, { status: "error", code: "VALIDATION_FAILED" });
  }
  const input = parseGuidanceInput(body);
  if (!input) return done(422, { status: "error", code: "VALIDATION_FAILED" });
  const result = await runGuidance(auth.supabase, input);
  if (result.ok)
    return done(200, {
      status: "ok",
      requestId: result.requestId,
      response: result.response,
    });
  // Not a member: the same answer for a real and a missing circle (E-3), with no library content.
  if (result.reason === "not_allowed")
    return done(404, { status: "error", code: "NOT_FOUND" });
  // Fail closed: the screen still shows the urgent notice and general safety information (E-6).
  return done(503, {
    status: "error",
    code: "GUIDANCE_UNAVAILABLE",
    response: result.response,
  });
}
