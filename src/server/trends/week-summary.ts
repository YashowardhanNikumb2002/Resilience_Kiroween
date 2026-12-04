import "server-only";
import { createHash } from "node:crypto";
import type { GuidanceModel } from "@/server/guidance/model";
import { trendDrops, type TrendDrop } from "./drops";
import { buildCodePatternRefs } from "./code-patterns";
import type { WeekFacts } from "./facts";
import type { CodeFoundPattern, PatternSection } from "./pattern-section";
import { WEEK_SUMMARY_PROMPT_VERSION } from "./prompt";
import { mergeRepair, repairPlan } from "./repair";
import {
  buildWeekSummaryRequest,
  canonicalJson,
  resolveEntryIds,
  type ApprovedCardRef,
  type WeekSummaryFacts,
} from "./request";
import { selectNeedsChange } from "./select";
import {
  fixedSections,
  TREND_SECTION_KEYS,
  type TrendSections,
} from "./sections";
import {
  applyTrendOutput,
  validateTrendOutput,
  type ValidTrendOutput,
} from "./validate";

/**
 * The AI week summary pipeline (task 5.3, design "AI week summary", steps 4 to 11, R8.14 to
 * R8.27). It returns the same `TrendSections` shape as the fixed version, with placeholders; the
 * caller fills in names with `fillTrendSections()`.
 *
 * 1. Without permission (`aiAllowed`: the circle's AI opt-in and AI_TRENDS_ENABLED) or without a
 *    model (no key), it returns the fixed sentences and makes no request.
 * 2. It builds the request from the facts (data option A, compact form, `request.ts`) and its
 *    hash. The request names entries by short keys; the answer's keys are turned back into
 *    entry ids before the validator sees it.
 * 3. A cached output with the same hash is validated again and reused. No new call.
 * 4. Otherwise one call. A failure (error, timeout, unreadable answer) gives the fixed sentences
 *    and is not cached. With a `backoff`, the same hash is not tried again for a short while
 *    (FAILURE_BACKOFF_MS), so reloading the screen after a failure makes no new calls.
 * 5. All or nothing (R8.19): the answer is shown only when it is complete (every section passed,
 *    every selected "What might need a change" item worded). When it is not, at most one repair
 *    call (repair.ts) asks the model to rewrite only the failed parts, within what is left of the
 *    same AI_TIMEOUT_MS budget; the merged answer is validated again. Still not complete: the
 *    fixed sentences in all four sections, not cached. Complete: the validated output
 *    (placeholders only, no names) is cached, so the same facts are not sent again.
 *
 * The cache and the logger are passed in, so this file reads no table and writes no log itself.
 */
export type TrendSummaryCache = {
  read(factsHash: string): Promise<unknown | null>;
  write(
    factsHash: string,
    output: ValidTrendOutput,
    modelId: string,
  ): Promise<void>;
};
export type WeekSummaryOutcome =
  | "ai_off"
  | "nothing_to_word"
  | "cache"
  | "model"
  | "repaired"
  | "invalid_output"
  | "backoff"
  | ModelFailureCode;
/** The adapter's failure codes (model.ts), read from its type: trends may import only two names. */
type ModelFailureCode = Extract<
  Awaited<ReturnType<GuidanceModel["summarizeWeek"]>>,
  { ok: false }
>["code"];
/** Token counts of one model call, numbers only (never text, S-8). */
export type WeekSummaryUsage = NonNullable<
  Awaited<ReturnType<GuidanceModel["summarizeWeek"]>>["usage"]
>;
/** Failure codes for the log: short and fixed, never text (S-8). */
export type WeekSummaryLog = (code: string) => void;
/**
 * What the checks did with a fresh model answer, for the log (R8.27, S-8): one drop code per
 * dropped section, list item and inference, and how many inferences came back and were kept.
 * Codes and counts only, never text. Called once for the first answer and once more for the
 * merged answer after a repair call. Not called for a cached answer, which was checked before.
 */
export type WeekSummaryReport = {
  stage: "first" | "repair";
  drops: TrendDrop[];
  inferencesReturned: number;
  inferencesKept: number;
};

/**
 * A short memory of failed attempts, by facts hash (review on #11). The hash covers the period,
 * the entry ids (which belong to one care circle), the model and the prompt version, so one key
 * is one circle, one period and one set of facts. New entries give a new hash and a new try.
 */
export type FailureBackoff = {
  blocked(factsHash: string): boolean;
  record(factsHash: string): void;
};
/** How long a failed hash waits before the next model call: 10 minutes. */
export const FAILURE_BACKOFF_MS = 10 * 60 * 1000;
/**
 * A backoff held in the server's memory. On a serverless host each warm instance has its own,
 * so it limits repeated calls but is not a hard cap. Old keys are removed when a new one is added.
 */
export function memoryBackoff(
  ms: number = FAILURE_BACKOFF_MS,
  now: () => number = Date.now,
): FailureBackoff {
  const until = new Map<string, number>();
  return {
    blocked(key) {
      const t = until.get(key);
      if (t === undefined) return false;
      if (t > now()) return true;
      until.delete(key);
      return false;
    },
    record(key) {
      const t = now();
      for (const [k, v] of until) if (v <= t) until.delete(k);
      until.set(key, t + ms);
    },
  };
}
/** The one backoff the Trends screen uses on this server instance. */
export const trendFailureBackoff: FailureBackoff = memoryBackoff();

/** The feature flag (design step 4). Only the exact value "true" turns it on. */
export function aiTrendsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.AI_TRENDS_ENABLED === "true";
}
/**
 * The test-only "Write the AI summary again" button on the Trends screen. Off unless
 * AI_TRENDS_REGENERATE is "true", and it needs the AI week summary itself to be on. Leave it off
 * on the release site: each tap is a new model call. Server-side only, never NEXT_PUBLIC_.
 */
export function aiTrendsRegenerateEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return aiTrendsEnabled(env) && env.AI_TRENDS_REGENERATE === "true";
}

/**
 * A stable hash of what would be sent, the entry ids behind its short keys, the model and the
 * prompt version (design step 9). The ids are in it because two periods with the same shape but
 * other entries send the same text, and a cached answer cites entry ids.
 */
export function weekFactsHash(
  facts: WeekSummaryFacts,
  entryIds: string[],
  approvedCards: ApprovedCardRef[],
  modelId: string,
): string {
  return createHash("sha256")
    .update(
      canonicalJson({
        v: WEEK_SUMMARY_PROMPT_VERSION,
        model: modelId,
        facts,
        entry_ids: entryIds,
        approved_cards: approvedCards,
      }),
    )
    .digest("hex");
}

export async function weekSummarySections(input: {
  facts: WeekFacts;
  approvedCards: ApprovedCardRef[];
  /**
   * Patterns that code found by comparing with the earlier days, already merged and capped
   * (`mergeCodeFoundPatterns`). Default none. The model only words them (draft R8.35).
   */
  codeFound?: { section: PatternSection; pattern: CodeFoundPattern }[];
  aiAllowed: boolean;
  model: GuidanceModel | null;
  cache: TrendSummaryCache | null;
  /** When set, a hash that failed a short while ago makes no new call (fixed sentences). */
  backoff?: FailureBackoff;
  log?: WeekSummaryLog;
  report?: (r: WeekSummaryReport) => void;
  /** Called after every model call that returned token counts, on success and on failure. */
  usage?: (u: WeekSummaryUsage) => void;
  /** The clock for the shared timeout budget, in milliseconds (tests pass their own). */
  now?: () => number;
}): Promise<{ sections: TrendSections; outcome: WeekSummaryOutcome }> {
  const { facts, approvedCards, model, cache } = input;
  const log = input.log ?? (() => {});
  const now = input.now ?? Date.now;
  const fixed = fixedSections(facts);
  if (!input.aiAllowed || !model) return { sections: fixed, outcome: "ai_off" };
  // Every section is below the minimum: nothing to word, no call (R8.9).
  if (TREND_SECTION_KEYS.every((k) => fixed[k].status !== "ok"))
    return { sections: fixed, outcome: "nothing_to_word" };

  const selection = selectNeedsChange(facts);
  const codePatterns = buildCodePatternRefs(facts, input.codeFound ?? []);
  const { request, entryIds } = buildWeekSummaryRequest(
    facts,
    fixed,
    selection,
    codePatterns,
  );
  const hash = weekFactsHash(request, entryIds, approvedCards, model.modelId);
  const ctx = { facts, fixed, selection, approvedCards, codePatterns };

  if (cache) {
    let cached: unknown = null;
    try {
      cached = await cache.read(hash);
    } catch {
      log("cache_read_failed");
    }
    // Checked again on the way out: the stored row is data, not trusted output. A row that no
    // longer passes the current checks (the wording rules were tightened since it was saved) is
    // not shown as the dry fixed version: it is ignored and the model is asked again.
    if (cached !== null && cached !== undefined) {
      const stored = validateTrendOutput(cached, ctx);
      if (stored.complete)
        return {
          sections: applyTrendOutput(fixed, stored.output, approvedCards),
          outcome: "cache",
        };
      log("cache_stale");
    }
  }

  // A recent failure for the same facts: no new call until the backoff ends.
  // Not logged: each reload would add a line, and nothing new happened.
  if (input.backoff?.blocked(hash)) {
    return { sections: fixed, outcome: "backoff" };
  }

  // One budget for both calls (design step 6): the repair call gets only the time that is left.
  const started = now();
  const first = await model.summarizeWeek(request, approvedCards);
  if (first.usage) input.usage?.(first.usage);
  if (!first.ok) {
    log(first.code);
    input.backoff?.record(hash);
    return { sections: fixed, outcome: first.code };
  }
  const check = (keyed: unknown, stage: WeekSummaryReport["stage"]) => {
    const validation = validateTrendOutput(
      resolveEntryIds(keyed, entryIds),
      ctx,
    );
    const returned = (keyed as { inferences?: unknown } | null)?.inferences;
    input.report?.({
      stage,
      drops: trendDrops(validation),
      inferencesReturned: Array.isArray(returned) ? returned.length : 0,
      inferencesKept: validation.output.inferences.length,
    });
    return validation;
  };
  let validation = check(first.output, "first");

  // The one repair call: only when the first answer is not complete, and only the failed parts.
  const plan = repairPlan(validation, first.output, request);
  if (plan) {
    const left = model.timeoutMs - (now() - started);
    if (left <= 0) log("repair_no_time");
    else {
      log("repair_attempted");
      const second = await model.summarizeWeek(request, approvedCards, {
        repair: plan.repair,
        timeoutMs: left,
      });
      if (second.usage) input.usage?.(second.usage);
      if (!second.ok) log(second.code);
      else
        validation = check(
          mergeRepair(first.output, second.output, plan, request),
          "repair",
        );
      log(validation.complete ? "repair_passed" : "repair_failed");
    }
  }

  // All or nothing (R8.19): only a complete answer is shown and cached.
  if (!validation.complete) {
    log("invalid_output");
    input.backoff?.record(hash);
    return { sections: fixed, outcome: "invalid_output" };
  }
  if (cache) {
    try {
      await cache.write(hash, validation.output, model.modelId);
    } catch {
      log("cache_write_failed");
    }
  }
  return {
    sections: applyTrendOutput(fixed, validation.output, approvedCards),
    outcome: plan ? "repaired" : "model",
  };
}
