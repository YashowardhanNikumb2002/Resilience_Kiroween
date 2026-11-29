import "server-only";
import type { ShiftErrorCode } from "@/content/shift-labels";
/**
 * Shared parts of the shift and handoff routes (task 3.6). A refusal becomes one code from a fixed
 * list; the database text is never forwarded. A missing record and a forbidden one are both
 * ACCESS_DENIED (E-3).
 */
const NO_STORE = { "cache-control": "no-store" };
const BY_HINT: Record<string, [number, ShiftErrorCode]> = {
  shift_not_open_yet: [409, "SHIFT_NOT_OPEN_YET"],
  shift_ended: [409, "SHIFT_ENDED"],
};
export function shiftError(status: number, code: ShiftErrorCode): Response {
  return Response.json(
    { status: "error", code },
    { status, headers: NO_STORE },
  );
}
export function fromShiftDatabaseError(error: {
  code?: string;
  hint?: string;
}): Response {
  if (error.code === "42501") return shiftError(403, "ACCESS_DENIED");
  const known = error.hint ? BY_HINT[error.hint] : undefined;
  if (known) return shiftError(known[0], known[1]);
  return shiftError(500, "SAVE_FAILED");
}
export function shiftOk(): Response {
  return Response.json({ status: "ok" }, { headers: NO_STORE });
}
