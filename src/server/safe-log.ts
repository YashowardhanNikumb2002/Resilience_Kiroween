import "server-only";
import { TREND_DROP_CODES } from "./trends/drops";

/**
 * Safe logger (task 0.8, requirement P-4).
 *
 * Only the fields in FIELD_RULES can reach the log, and each value must pass its rule.
 * Anything else is dropped or replaced with "[redacted]". Free text, database error messages
 * and stack traces never pass, because no field accepts them.
 *
 * Events, routes and codes come from the fixed lists below, not from a pattern. A pattern would
 * accept a real URL path such as `/people/margaret-bath-ring`, or a code such as `MARGARET`.
 * Add a new value to its list when you add the event, route or code. Log the route template
 * (`/api/tasks/[id]`), never `request.url` or a pathname.
 */

export const LOG_EVENTS = [
  "request_done",
  "health_check",
  "unexpected_error",
  "ai_week_summary_failed",
  "ai_week_summary_checked",
  "ai_week_summary_dropped",
  "ai_week_summary_usage",
  "ai_week_summary_repair",
  "ai_week_summary_outcome",
] as const;

export const LOG_ROUTES = [
  "/",
  "/api/health",
  "/api/report-error",
  "/api/auth/after-sign-in",
  "/api/tasks/entries",
  "/api/guidance",
  "/api/moments",
  "/api/moments/details",
  "/api/moments/tip",
] as const;

/** Error codes (design, Error Handling, E-1 to E-9). */
export const ERROR_CODES = [
  "OK",
  "UNEXPECTED",
  "NOT_FOUND",
  "VALIDATION_FAILED",
  "VERSION_CONFLICT",
  "SESSION_EXPIRED",
  "GUIDANCE_UNAVAILABLE",
  "DB_UNAVAILABLE",
  "ONBOARDING_REQUIRED",
] as const;

/**
 * The codes of the one repair call (task 5.3, design "AI week summary", step 6), logged as
 * ai_week_summary_repair: they say what happened, they are not failures in themselves.
 */
export const AI_REPAIR_CODES = [
  "repair_attempted",
  "repair_passed",
  "repair_failed",
  "repair_no_time",
] as const;
/**
 * Failure codes of an AI call (task 5.3). Never text from a prompt or an answer (S-8). An HTTP
 * status is `http_` and three digits.
 */
export const AI_FAILURE_CODES = [
  "ai_off",
  "timeout",
  "network",
  // The model answered, but the answer could not be used (model.ts says which).
  "incomplete_max_tokens",
  "incomplete_other",
  // wording-ok: a log code for the API's refusal answer type, never shown to anyone.
  "refusal",
  "no_text",
  "bad_json",
  // The answer was read, but it did not pass every section's checks (R8.19, all or nothing),
  // also after the repair call when there was one.
  "invalid_output",
  "cache_read_failed",
  "cache_stale",
  "cache_write_failed",
  // Anything else thrown while the summary was written; the screen shows the fixed sentences.
  "unexpected",
  // The code-found patterns could not be worked out; the screen shows the summary without them.
  "code_patterns_failed",
  ...AI_REPAIR_CODES,
] as const;
/**
 * What one Trends visit did about the AI week summary (ai_week_summary_outcome), so the log
 * shows visits that made no model call too. The `off_` codes say why AI was off. A model
 * failure is logged with its own code (AI_FAILURE_CODES or `http_` and three digits).
 */
export const AI_OUTCOMES = [
  "off_flag",
  "off_no_key",
  "off_consent",
  "off_setup_read_failed",
  "nothing_to_word",
  "cache",
  "model",
  "repaired",
  "backoff",
] as const;
/** Which version the screen showed: the AI text or the fixed sentences. */
export const AI_SCREENS = ["ai", "fixed"] as const;
/** Which answer a check line is about: the first one, or the one merged after the repair call. */
export const AI_STAGES = ["first", "repair"] as const;
const HTTP_FAILURE = /^http_[1-5][0-9]{2}$/;
/** Where a dropped part of the AI week summary was (task 5.3, R8.27). */
export const AI_DROP_ITEMS = [
  "section",
  "item",
  "inference",
  "pattern",
] as const;
export const AI_DROP_SECTIONS = [
  "summary",
  "went_well",
  "needs_change",
  "times_of_day",
  "unknown",
] as const;
export type LogEvent = (typeof LOG_EVENTS)[number];
export type LogRoute = (typeof LOG_ROUTES)[number];
export type ErrorCode = (typeof ERROR_CODES)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REFERENCE = /^RES-[A-Z0-9]{8}$/;

type FieldRule = (value: unknown) => boolean;

const isString =
  (pattern: RegExp): FieldRule =>
  (value) =>
    typeof value === "string" && pattern.test(value);
const isOneOf =
  (list: readonly string[]): FieldRule =>
  (value) =>
    typeof value === "string" && list.includes(value);
const isIntInRange =
  (min: number, max: number): FieldRule =>
  (value) =>
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max;

export const FIELD_RULES = {
  requestId: isString(UUID),
  userId: isString(UUID),
  circleId: isString(UUID),
  recordId: isString(UUID),
  route: isOneOf(LOG_ROUTES),
  code: isOneOf(ERROR_CODES),
  errorRef: isString(REFERENCE),
  status: isIntInRange(100, 599),
  latencyMs: isIntInRange(0, 600_000),
  aiCode: (value: unknown) =>
    isOneOf(AI_FAILURE_CODES)(value) || isString(HTTP_FAILURE)(value),
  aiItem: isOneOf(AI_DROP_ITEMS),
  aiSection: isOneOf(AI_DROP_SECTIONS),
  aiDrop: isOneOf(TREND_DROP_CODES),
  aiReturned: isIntInRange(0, 100),
  aiKept: isIntInRange(0, 100),
  aiStage: isOneOf(AI_STAGES),
  aiOutcome: (value: unknown) =>
    isOneOf(AI_OUTCOMES)(value) ||
    isOneOf(AI_FAILURE_CODES)(value) ||
    isString(HTTP_FAILURE)(value),
  aiScreen: isOneOf(AI_SCREENS),
  // Token counts of one model call (task 5.3), numbers only.
  aiInputTokens: isIntInRange(0, 10_000_000),
  aiOutputTokens: isIntInRange(0, 10_000_000),
  aiReasoningTokens: isIntInRange(0, 10_000_000),
} as const satisfies Record<string, FieldRule>;

export interface SafeLogFields {
  requestId?: string;
  userId?: string;
  circleId?: string;
  recordId?: string;
  route?: LogRoute;
  code?: ErrorCode;
  errorRef?: string;
  status?: number;
  latencyMs?: number;
  aiCode?: string;
  aiItem?: (typeof AI_DROP_ITEMS)[number];
  aiSection?: (typeof AI_DROP_SECTIONS)[number];
  aiDrop?: string;
  aiReturned?: number;
  aiKept?: number;
  aiStage?: (typeof AI_STAGES)[number];
  aiOutcome?: string;
  aiScreen?: (typeof AI_SCREENS)[number];
  aiInputTokens?: number;
  aiOutputTokens?: number;
  aiReasoningTokens?: number;
}

export const REDACTED = "[redacted]";

/** Builds the log line. Exported so tests can inspect it without capturing output. */
export function buildLogLine(
  level: "info" | "error",
  event: LogEvent,
  fields: SafeLogFields = {},
  now: Date = new Date(),
): string {
  const entry: Record<string, unknown> = {
    time: now.toISOString(),
    level,
    event: isOneOf(LOG_EVENTS)(event) ? event : REDACTED,
  };
  // Read through an untyped view: callers outside the type system (or casts) may pass anything.
  const input = fields as Record<string, unknown>;
  for (const name of Object.keys(FIELD_RULES) as (keyof typeof FIELD_RULES)[]) {
    if (!(name in input) || input[name] === undefined) continue;
    entry[name] = FIELD_RULES[name](input[name]) ? input[name] : REDACTED;
  }
  return JSON.stringify(entry);
}

// Node.js runtime only: `process.stdout` does not exist in the Edge runtime (middleware).
export function safeLog(event: LogEvent, fields: SafeLogFields = {}): void {
  process.stdout.write(buildLogLine("info", event, fields) + "\n");
}

export function safeLogError(
  event: LogEvent,
  fields: SafeLogFields = {},
): void {
  process.stderr.write(buildLogLine("error", event, fields) + "\n");
}
