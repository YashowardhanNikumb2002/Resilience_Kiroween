import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BEHAVIOR_TAGS, LABELS } from "@/content/standard-texts";
import { evaluateRedFlags, type RedFlagRule } from "./guidance/engine";
import { loadMyCircle } from "./my-circle";
/**
 * Log a moment (task 3.3, OD-44, R14): input checks for the moment routes, the arguments of the
 * database functions they call, the mapping from database errors to response codes, and the data
 * the sheet needs when it opens. The database enforces every rule again; these checks only stop a
 * bad body early. Typed words never go into a log (P-4).
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ITEM_KEY = /^[a-z][a-z0-9_]{1,40}$/;
const AREAS = ["body", "needs", "surroundings", "approach"] as const;
const TAG_KEYS: readonly string[] = Object.keys(BEHAVIOR_TAGS);
const OUTCOMES: readonly string[] = Object.keys(LABELS.abcOutcome);
const TEXT_MAX = 2000;
const NOTE_MAX = 500;
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const uuidOrNull = (v: unknown): string | null | undefined =>
  v === undefined || v === null || v === ""
    ? null
    : typeof v === "string" && UUID.test(v)
      ? v
      : undefined;
const textOrNull = (v: unknown, max: number): string | null | undefined =>
  v === undefined || v === null
    ? null
    : typeof v === "string" && v.length <= max
      ? v
      : undefined;
const versionOrNull = (v: unknown): number | null | undefined =>
  v === undefined || v === null
    ? null
    : Number.isInteger(v) && (v as number) >= 1
      ? (v as number)
      : undefined;

export type QuickLogInput = {
  circleId: string;
  clientId: string;
  tagKey: string;
  shiftId: string | null;
  taskEntryId: string | null;
};
/** POST /api/moments: one tap on a moment button saves at once (R14.3). */
export function parseQuickLog(body: unknown): QuickLogInput | null {
  if (!isObject(body)) return null;
  const circleId = uuidOrNull(body.circleId);
  const clientId = uuidOrNull(body.clientId);
  const shiftId = uuidOrNull(body.shiftId);
  const taskEntryId = uuidOrNull(body.taskEntryId);
  if (
    !circleId ||
    !clientId ||
    shiftId === undefined ||
    taskEntryId === undefined
  )
    return null;
  if (typeof body.tagKey !== "string" || !TAG_KEYS.includes(body.tagKey))
    return null;
  return { circleId, clientId, tagKey: body.tagKey, shiftId, taskEntryId };
}
export const quickLogArgs = (v: QuickLogInput) => ({
  p_circle_id: v.circleId,
  p_client_id: v.clientId,
  p_tag_key: v.tagKey,
  p_shift_id: v.shiftId,
  p_task_entry_id: v.taskEntryId,
  p_note: null,
});

export type CauseCheck = {
  area: string;
  item_key: string;
  note: string | null;
};
export type DetailsInput = {
  circleId: string;
  clientId: string;
  expectedVersion: number | null;
  behavior: string;
  tagKeys: string[];
  antecedent: string | null;
  consequence: string | null;
  outcome: string | null;
  causeChecks: CauseCheck[];
  shiftId: string | null;
  taskEntryId: string | null;
  /** The notice turned red for this moment itself: a yes to the danger question or its own words. */
  urgent: boolean;
};
/**
 * POST /api/moments/details: the whole moment is sent each time (save_abc_observation() replaces
 * every field with what it gets), so the screen always sends what it shows.
 */
export function parseDetails(body: unknown): DetailsInput | null {
  if (!isObject(body)) return null;
  const circleId = uuidOrNull(body.circleId);
  const clientId = uuidOrNull(body.clientId);
  const shiftId = uuidOrNull(body.shiftId);
  const taskEntryId = uuidOrNull(body.taskEntryId);
  const expectedVersion = versionOrNull(body.expectedVersion);
  const behavior = textOrNull(body.behavior, TEXT_MAX);
  const antecedent = textOrNull(body.antecedent, TEXT_MAX);
  const consequence = textOrNull(body.consequence, TEXT_MAX);
  if (
    !circleId ||
    !clientId ||
    shiftId === undefined ||
    taskEntryId === undefined ||
    expectedVersion === undefined ||
    behavior === undefined ||
    antecedent === undefined ||
    consequence === undefined
  )
    return null;
  const tags = body.tagKeys ?? [];
  if (
    !Array.isArray(tags) ||
    tags.length > 12 ||
    !tags.every((t) => typeof t === "string" && TAG_KEYS.includes(t))
  )
    return null;
  let outcome: string | null = null;
  if (body.outcome !== undefined && body.outcome !== null) {
    if (typeof body.outcome !== "string" || !OUTCOMES.includes(body.outcome))
      return null;
    outcome = body.outcome;
  }
  const checks = body.causeChecks ?? [];
  if (!Array.isArray(checks) || checks.length > 40) return null;
  const causeChecks: CauseCheck[] = [];
  for (const c of checks) {
    if (!isObject(c)) return null;
    if (!(AREAS as readonly unknown[]).includes(c.area)) return null;
    if (typeof c.item_key !== "string" || !ITEM_KEY.test(c.item_key))
      return null;
    const note = textOrNull(c.note, NOTE_MAX);
    if (note === undefined) return null;
    causeChecks.push({
      area: c.area as string,
      item_key: c.item_key,
      note: note && note.trim() ? note : null,
    });
  }
  if (body.urgent !== undefined && typeof body.urgent !== "boolean")
    return null;
  return {
    circleId,
    clientId,
    expectedVersion,
    behavior: behavior ?? "",
    tagKeys: [...new Set(tags as string[])],
    antecedent,
    consequence,
    outcome,
    causeChecks,
    shiftId,
    taskEntryId,
    urgent: body.urgent === true,
  };
}
/**
 * True when a moment's own words turn the notice red (review on #137): an approved keyword rule or
 * a built-in red-flag phrase matches. It mirrors the sheet's urgentFromThisMoment(), so the
 * server never relies on the browser alone. Record signals are about the whole circle, not this
 * moment, so they do not count; a yes to the danger question comes from the caregiver's answer.
 * The built-in phrases always apply, even when the approved rules could not be read.
 */
export function wordsRaiseRedFlag(
  words: string,
  rules: readonly RedFlagRule[],
): boolean {
  if (!words.trim()) return false;
  const r = evaluateRedFlags(words, {}, rules);
  return (
    r.matched.length > 0 || r.builtIn.some((f) => !f.startsWith("signal:"))
  );
}
export const detailsArgs = (v: DetailsInput) => ({
  p_circle_id: v.circleId,
  p_client_id: v.clientId,
  p_expected_version: v.expectedVersion,
  p_behavior: v.behavior,
  p_tag_keys: v.tagKeys,
  p_antecedent: v.antecedent,
  p_consequence: v.consequence,
  p_outcome: v.outcome,
  p_observed_at: null,
  p_cause_checks: v.causeChecks,
  p_shift_id: v.shiftId,
  p_task_entry_id: v.taskEntryId,
  p_safety_answer_yes: v.urgent,
});

export type TipInput = {
  observationId: string;
  expectedVersion: number;
  requestId: string | null;
  optionId: string | null;
  outcome: string | null;
};
/** POST /api/moments/tip: `tipTriedButton` and `didItHelp` (R14.8, R14.17). */
export function parseTip(body: unknown): TipInput | null {
  if (!isObject(body)) return null;
  const observationId = uuidOrNull(body.observationId);
  const requestId = uuidOrNull(body.requestId);
  const optionId = uuidOrNull(body.optionId);
  const expectedVersion = versionOrNull(body.expectedVersion);
  if (
    !observationId ||
    requestId === undefined ||
    optionId === undefined ||
    !expectedVersion
  )
    return null;
  if (optionId && !requestId) return null;
  let outcome: string | null = null;
  if (body.outcome !== undefined && body.outcome !== null) {
    if (typeof body.outcome !== "string" || !OUTCOMES.includes(body.outcome))
      return null;
    outcome = body.outcome;
  }
  return { observationId, expectedVersion, requestId, optionId, outcome };
}
export const tipArgs = (v: TipInput) => ({
  p_observation_id: v.observationId,
  p_expected_version: v.expectedVersion,
  p_guidance_request_id: v.requestId,
  p_guidance_option_id: v.optionId,
  p_outcome: v.outcome,
});

export type DbError = { code?: string; hint?: string | null } | null;
/** Database errors to response codes. Never passes the database message on. */
export function mapMomentError(error: DbError): {
  status: number;
  code:
    "NOT_FOUND" | "VALIDATION_FAILED" | "VERSION_CONFLICT" | "DB_UNAVAILABLE";
  reason?: string;
} {
  if (error?.hint === "version_conflict")
    return { status: 409, code: "VERSION_CONFLICT" };
  if (error?.code === "42501") return { status: 404, code: "NOT_FOUND" };
  if (error?.code === "22023" || error?.code === "23514")
    return {
      status: 422,
      code: "VALIDATION_FAILED",
      reason: error.hint ?? undefined,
    };
  return { status: 503, code: "DB_UNAVAILABLE" };
}

/** A moment saved without details yet, by this person, that they can reopen (R14.9). */
export type MomentToFinish = {
  id: string;
  clientId: string;
  version: number;
  observedAt: string;
  tagKeys: string[];
  behavior: string;
  antecedent: string | null;
  consequence: string | null;
  outcome: string | null;
  shiftId: string | null;
  taskEntryId: string | null;
  escalationShown: boolean;
  tipText: string | null;
  causeChecks: CauseCheck[];
};
export type MomentSetup =
  | { status: "signed_out" }
  | { status: "not_member" }
  | { status: "error" }
  | {
      status: "ok";
      circleId: string;
      timeZone: string;
      /** The owner's buttons shown first, in order (R14.1, R14.2). */
      firstButtons: string[];
      /** The caller's shift that is on now, so a moment links to it (R14.3). */
      shiftId: string | null;
      toFinish: MomentToFinish[];
    };
const TO_FINISH_DAYS = 7;
/** What the sheet needs when it opens. Every read runs as the caller (row-level security). */
export async function loadMomentSetup(now = Date.now()): Promise<MomentSetup> {
  const me = await loadMyCircle();
  if (me.status === "signed_out") return { status: "signed_out" };
  if (me.status === "not_member") return { status: "not_member" };
  if (me.status !== "ok") return { status: "error" };
  const { supabase, circleId, userId } = me;
  try {
    const nowIso = new Date(now).toISOString();
    const [circle, buttons, shifts, open] = await Promise.all([
      supabase
        .from("care_circles")
        .select("time_zone")
        .eq("id", circleId)
        .maybeSingle(),
      supabase
        .from("circle_bar_buttons")
        .select("tag_key, sort_order")
        .eq("circle_id", circleId)
        .order("sort_order"),
      supabase
        .from("shifts")
        .select("id, starts_at, shift_assignments!inner(user_id)")
        .eq("circle_id", circleId)
        .eq("shift_assignments.user_id", userId)
        .lte("starts_at", nowIso)
        .gt("ends_at", nowIso)
        .order("starts_at", { ascending: false })
        .limit(1),
      supabase
        .from("abc_observations")
        .select(
          "id, client_id, version, observed_at, tag_keys, behavior, antecedent, consequence, outcome, shift_id, task_entry_id, escalation_shown, tip_text",
        )
        .eq("circle_id", circleId)
        .eq("created_by", userId)
        .eq("needs_finishing", true)
        .gte(
          "observed_at",
          new Date(now - TO_FINISH_DAYS * 86_400_000).toISOString(),
        )
        .order("observed_at", { ascending: false })
        .limit(10),
    ]);
    if (circle.error || buttons.error || shifts.error || open.error)
      return { status: "error" };
    const ids = (open.data ?? []).map((o) => o.id as string);
    const checks = await loadChecks(supabase, ids);
    if (!checks) return { status: "error" };
    return {
      status: "ok",
      circleId,
      timeZone: (circle.data?.time_zone as string | undefined) ?? "UTC",
      firstButtons: (buttons.data ?? [])
        .map((b) => b.tag_key as string)
        .filter((k) => TAG_KEYS.includes(k)),
      shiftId: (shifts.data?.[0]?.id as string | undefined) ?? null,
      toFinish: (open.data ?? []).map((o) => ({
        id: o.id as string,
        clientId: o.client_id as string,
        version: o.version as number,
        observedAt: o.observed_at as string,
        tagKeys: (o.tag_keys as string[] | null) ?? [],
        behavior: (o.behavior as string | null) ?? "",
        antecedent: (o.antecedent as string | null) ?? null,
        consequence: (o.consequence as string | null) ?? null,
        outcome: (o.outcome as string | null) ?? null,
        shiftId: (o.shift_id as string | null) ?? null,
        taskEntryId: (o.task_entry_id as string | null) ?? null,
        escalationShown: o.escalation_shown === true,
        tipText: (o.tip_text as string | null) ?? null,
        causeChecks: checks.get(o.id as string) ?? [],
      })),
    };
  } catch {
    return { status: "error" };
  }
}
async function loadChecks(
  supabase: SupabaseClient,
  ids: string[],
): Promise<Map<string, CauseCheck[]> | null> {
  const map = new Map<string, CauseCheck[]>();
  if (ids.length === 0) return map;
  const { data, error } = await supabase
    .from("abc_cause_checks")
    .select("observation_id, area, item_key, note")
    .in("observation_id", ids);
  if (error) return null;
  for (const r of data ?? []) {
    const list = map.get(r.observation_id as string) ?? [];
    list.push({
      area: r.area as string,
      item_key: r.item_key as string,
      note: (r.note as string | null) ?? null,
    });
    map.set(r.observation_id as string, list);
  }
  return map;
}
