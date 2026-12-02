import "server-only";
import { safeLog, safeLogError, type ErrorCode } from "./safe-log";
/**
 * Shared steps of the Log a moment routes (task 3.3): one log line per request with fixed fields
 * only (P-4), no caching, and a body read with a size limit. Typed words are never logged.
 */
export const NO_STORE = { "cache-control": "no-store" };
const MAX_BODY_BYTES = 16_384;
export function responder(
  route: "/api/moments" | "/api/moments/details" | "/api/moments/tip",
) {
  const started = Date.now();
  return (
    status: number,
    body: { status: "ok" | "error"; code?: ErrorCode } & Record<
      string,
      unknown
    >,
  ) => {
    const fields = {
      route,
      status,
      code: body.code ?? "OK",
      latencyMs: Date.now() - started,
    };
    if (status >= 500) safeLogError("request_done", fields);
    else safeLog("request_done", fields);
    return Response.json(body, { status, headers: NO_STORE });
  };
}
/** The JSON body, or undefined when it is missing, too large or not JSON. */
export async function readJson(request: Request): Promise<unknown> {
  if (!(request.headers.get("content-type") ?? "").includes("application/json"))
    return undefined;
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES)
    return undefined;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return undefined;
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}
