import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { findCodePatterns } from "./baseline";
import type { MemberRow, TaskDefinitionRow, WeekFacts } from "./facts";
import {
  mergeCodeFoundPatterns,
  type CodeFoundPattern,
  type PatternSection,
} from "./pattern-section";

/**
 * The code-found patterns for the Trends screen, ready for `weekSummarySections` (exploration,
 * draft R8.29 to R8.40 in `docs/decisions/trends-baseline-and-detectors-draft.md`).
 *
 * Behind its own flag, off by default (P1, must not delay J1). The caller runs this only when the
 * circle's AI opt-in and AI are on, because the patterns are only ever shown as AI-worded text
 * and nothing shows for them without AI. It adds two paged reads of the earlier days on every
 * visit that reaches it, also when the AI summary itself comes from the cache, because the cache
 * key includes the patterns. A failure is an empty list, so the summary shows without patterns.
 */
export function codePatternsEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.AI_CODE_PATTERNS_ENABLED === "true";
}

export async function loadCodeFoundPatterns(input: {
  supabase: SupabaseClient;
  circleId: string;
  timeZone: string;
  facts: WeekFacts;
  taskDefinitions: TaskDefinitionRow[];
  members: MemberRow[];
  /** Called once when something failed; log a code only, never text (S-8). */
  onFailure?: () => void;
}): Promise<{ section: PatternSection; pattern: CodeFoundPattern }[]> {
  try {
    const found = await findCodePatterns({
      supabase: input.supabase,
      circleId: input.circleId,
      timeZone: input.timeZone,
      periodFacts: input.facts,
      taskDefinitions: input.taskDefinitions,
      members: input.members,
    });
    return mergeCodeFoundPatterns(
      found.differences,
      found.changePoints,
      2,
      found.unusualDays,
    );
  } catch {
    input.onFailure?.();
    return [];
  }
}
