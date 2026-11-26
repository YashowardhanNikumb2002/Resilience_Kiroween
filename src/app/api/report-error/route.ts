import {
  FIELD_RULES,
  LOG_ROUTES,
  safeLogError,
} from "../../../server/safe-log";

// Logs the reference of an error that happened in the browser (E-8), so the ID on the screen
// matches a log line. It reads only `errorRef` and `route` from the body, and logs a value only
// if it passes the safe logger's rule: the reference must look like `RES-XXXXXXXX`, and the
// route must be one of the listed route templates. Anything else is ignored, never logged.
export const runtime = "nodejs";

const MAX_BODY_BYTES = 512;

export async function POST(request: Request): Promise<Response> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return new Response(null, { status: 413 });

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const input = (typeof body === "object" && body !== null ? body : {}) as {
    errorRef?: unknown;
    route?: unknown;
  };
  if (!FIELD_RULES.errorRef(input.errorRef)) {
    return new Response(null, { status: 400 });
  }
  const route = (LOG_ROUTES as readonly unknown[]).includes(input.route)
    ? (input.route as (typeof LOG_ROUTES)[number])
    : undefined;

  safeLogError("unexpected_error", {
    errorRef: input.errorRef as string,
    route,
    code: "UNEXPECTED",
  });
  return new Response(null, { status: 204 });
}
