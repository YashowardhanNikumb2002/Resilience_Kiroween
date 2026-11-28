import { requireUser } from "@/server/auth";
import { parseGuidanceInput } from "@/server/guidance/input";
import { failClosedResponse, runGuidance } from "@/server/guidance/respond";
import { safeLog, safeLogError, type ErrorCode } from "@/server/safe-log";

// POST /api/guidance (task 4.3, R7.1 to R7.13). The caregiver describes what is happening, or
// picks a scenario card. The answer comes only from approved library cards, with the urgent
// notice first when a red-flag rule matches or cannot be checked. The caregiver's words are saved
// in the guidance log under row-level security and never written to server logs (P-4).
const ROUTE = "/api/guidance" as const;
const NO_STORE = { "cache-control": "no-store" };
// The body is a circle id, a mode and at most 2000 characters of text, so 16 KB is plenty. Read as
// text first, so an oversized body is refused before it is parsed (review on #63).
const MAX_BODY_BYTES = 16_384;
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
  if (!(request.headers.get("content-type") ?? "").includes("application/json"))
    return done(422, { status: "error", code: "VALIDATION_FAILED" });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES)
    return done(422, { status: "error", code: "VALIDATION_FAILED" });
  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES)
      return done(422, { status: "error", code: "VALIDATION_FAILED" });
    body = JSON.parse(raw);
  } catch {
    return done(422, { status: "error", code: "VALIDATION_FAILED" });
  }
  const input = parseGuidanceInput(body);
  if (!input) return done(422, { status: "error", code: "VALIDATION_FAILED" });
  let result: Awaited<ReturnType<typeof runGuidance>>;
  try {
    result = await runGuidance(auth.supabase, input);
  } catch {
    // runGuidance fails closed on its own; this catches anything it did not expect, so the screen
    // still gets the urgent notice and general safety information (review on #71).
    return done(503, {
      status: "error",
      code: "GUIDANCE_UNAVAILABLE",
      response: failClosedResponse(),
    });
  }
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
