import "server-only";
import { createHash } from "node:crypto";
import type { GuidanceModel } from "@/server/guidance/model";
import { trendDrops, type TrendDrop } from "./drops";
import type { WeekFacts } from "./facts";
import { WEEK_SUMMARY_PROMPT_VERSION } from "./prompt";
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
 *    and is not cached, so the next visit tries again. An answer is validated per section, and
 *    the validated output (placeholders only, no names) is cached, so the same facts are not sent
 *    again.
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
  | "invalid_output"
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
 * dropped section and per dropped inference, and how many inferences came back and were kept.
 * Codes and counts only, never text. Not called for a cached answer, which was checked before.
 */
export type WeekSummaryReport = {
  drops: TrendDrop[];
  inferencesReturned: number;
  inferencesKept: number;
};

/** The feature flag (design step 4). Only the exact value "true" turns it on. */
export function aiTrendsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.AI_TRENDS_ENABLED === "true";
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
  aiAllowed: boolean;
  model: GuidanceModel | null;
  cache: TrendSummaryCache | null;
  log?: WeekSummaryLog;
  report?: (r: WeekSummaryReport) => void;
  /** Called after every model call that returned token counts, on success and on failure. */
  usage?: (u: WeekSummaryUsage) => void;
}): Promise<{ sections: TrendSections; outcome: WeekSummaryOutcome }> {
  const { facts, approvedCards, model, cache } = input;
  const log = input.log ?? (() => {});
  const fixed = fixedSections(facts);
  if (!input.aiAllowed || !model) return { sections: fixed, outcome: "ai_off" };
  // Every section is below the minimum: nothing to word, no call (R8.9).
  if (TREND_SECTION_KEYS.every((k) => fixed[k].status !== "ok"))
    return { sections: fixed, outcome: "nothing_to_word" };

  const selection = selectNeedsChange(facts);
  const { request, entryIds } = buildWeekSummaryRequest(
    facts,
    fixed,
    selection,
  );
  const hash = weekFactsHash(request, entryIds, approvedCards, model.modelId);
  const ctx = { facts, fixed, selection, approvedCards };

  if (cache) {
    let cached: unknown = null;
    try {
      cached = await cache.read(hash);
    } catch {
      log("cache_read_failed");
    }
    // Checked again on the way out: the stored row is data, not trusted output.
    if (cached !== null && cached !== undefined)
      return {
        sections: applyTrendOutput(
          fixed,
          validateTrendOutput(cached, ctx).output,
          approvedCards,
        ),
        outcome: "cache",
      };
  }

  const result = await model.summarizeWeek(request, approvedCards);
  if (result.usage) input.usage?.(result.usage);
  if (!result.ok) {
    log(result.code);
    return { sections: fixed, outcome: result.code };
  }
  const answer = resolveEntryIds(result.output, entryIds);
  const validation = validateTrendOutput(answer, ctx);
  const { output } = validation;
  const returned = (answer as { inferences?: unknown } | null)?.inferences;
  input.report?.({
    drops: trendDrops(validation),
    inferencesReturned: Array.isArray(returned) ? returned.length : 0,
    inferencesKept: output.inferences.length,
  });
  // Inferences are shown only under a passed AI section, so the four sections decide.
  const anyPassed = [
    output.summary,
    output.went_well,
    output.needs_change,
    output.times_of_day,
  ].some((v) => v !== null);
  if (!anyPassed) log("invalid_output");
  if (cache) {
    try {
      await cache.write(hash, output, model.modelId);
    } catch {
      log("cache_write_failed");
    }
  }
  return {
    sections: applyTrendOutput(fixed, output, approvedCards),
    outcome: anyPassed ? "model" : "invalid_output",
  };
}
