import "server-only";
import { randomBytes } from "node:crypto";
import { safeLogError, type ErrorCode, type LogRoute } from "./safe-log";

// Crockford-style alphabet: no 0, 1, I, L, O, so a reference is easy to read aloud.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function newReference(): string {
  const bytes = randomBytes(8);
  let id = "";
  for (const byte of bytes) id += ALPHABET[byte % ALPHABET.length];
  return `RES-${id}`;
}

/**
 * Handles an unexpected error (requirement E-8).
 * Logs only the reference, route and a code. The error's message, stack and any database
 * detail are never read, because they can contain row values (P-4).
 * Returns the reference. The screen shows it with the wording in the shared texts file.
 */
export function reportError(
  _error: unknown,
  context: { route?: LogRoute; requestId?: string; code?: ErrorCode } = {},
): string {
  const reference = newReference();
  safeLogError("unexpected_error", {
    errorRef: reference,
    route: context.route,
    requestId: context.requestId,
    code: context.code ?? "UNEXPECTED",
  });
  return reference;
}
