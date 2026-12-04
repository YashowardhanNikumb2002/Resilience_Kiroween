import "server-only";
import {
  AI_OUTPUT_PATTERNS,
  INFERENCE_OUTPUT_PATTERNS,
  NO_SUGGESTION_ITEM_PATTERNS,
  TRENDS_OUTPUT_PATTERNS,
} from "@/content/ai-output-patterns";
import { isInferenceSection, type InferenceSection } from "./placement";
import type { TrendSectionKey } from "./sections";
import type { TrendValidation } from "./validate";

/**
 * Short drop codes for the AI week summary (task 5.3, R8.27, S-8). When a section, a list item or
 * an inference is dropped, the server logs one code with the section name and never any text, so
 * a live run shows why something did not appear. Every code comes from the fixed list below,
 * which the safe logger checks against (`safe-log.ts`).
 */
const TEXT_RULES = [
  ...AI_OUTPUT_PATTERNS,
  ...TRENDS_OUTPUT_PATTERNS,
  ...INFERENCE_OUTPUT_PATTERNS,
  ...NO_SUGGESTION_ITEM_PATTERNS,
]
  .map((g) => g.id)
  .concat([
    "hedge",
    "steady_context",
    "state_word",
    "number",
    "numbers_per_sentence",
    "tasks_per_sentence",
    "support_count",
    "help_across_tasks",
    "placeholder",
    "length",
    "markup",
    "characters",
    "task_not_named",
    "busiest_not_named",
  ]);

export const TREND_DROP_CODES = [
  "shape",
  "empty",
  "claim_mismatch",
  "too_few",
  "unknown_field",
  "count_mismatch",
  "misplaced",
  "over_limit",
  "section_fixed",
  "screen_fixed",
  "missing_item",
  "duplicate",
  "item_mismatch",
  "no_item_passed",
  "entry_mismatch",
  "suggestion_rule",
  "unknown_pattern",
  "not_about_pattern",
  "wrong_direction",
  "wording_rule",
  "other",
  ...TEXT_RULES.map((r) => `text_rule:${r}`),
] as const;
export type TrendDropCode = string;
/** The section names as the log writes them (the model's names for inferences). */
export type TrendDropSection = InferenceSection | "unknown";
export type TrendDrop = {
  item: "section" | "item" | "inference" | "pattern";
  section: TrendDropSection;
  code: TrendDropCode;
};

const TEXT_REASONS: Record<string, string> = {
  not_hedged: "hedge",
  steady_context: "steady_context",
  state_word: "state_word",
  number: "number",
  too_many_numbers: "numbers_per_sentence",
  too_many_tasks: "tasks_per_sentence",
  support_count: "support_count",
  help_across_tasks: "help_across_tasks",
  placeholder: "placeholder",
  too_long: "length",
  too_many_words: "length",
  markup: "markup",
  characters: "characters",
  task_not_named: "task_not_named",
  busiest_not_named: "busiest_not_named",
};
const REASONS: Record<string, string> = {
  shape: "shape",
  not_text: "shape",
  "claim:shape": "shape",
  "claim:entry_ids_shape": "shape",
  "claim:compare_without_count": "shape",
  empty: "empty",
  "claim:unknown_subject": "unknown_field",
  "claim:unknown_field": "unknown_field",
  "claim:field_not_for_subject": "unknown_field",
  "claim:unknown_value": "unknown_field",
  "claim:compare_field": "unknown_field",
  "claim:too_few": "too_few",
  "claim:count": "count_mismatch",
  "claim:compare_count": "count_mismatch",
  "claim:entry_ids_not_matching": "claim_mismatch",
  "claim:entry_ids_incomplete": "claim_mismatch",
  "claim:compare_direction": "claim_mismatch",
  misplaced: "misplaced",
  too_many: "over_limit",
  too_many_items: "over_limit",
  section_full: "over_limit",
  section_fixed: "section_fixed",
  screen_fixed: "screen_fixed",
  missing_item: "missing_item",
  duplicate: "duplicate",
  unknown_item: "item_mismatch",
  items_differ: "item_mismatch",
  no_item_passed: "no_item_passed",
  entry_id: "entry_mismatch",
  suggestion_not_allowed: "suggestion_rule",
  suggestion_source: "suggestion_rule",
  unknown_pattern: "unknown_pattern",
  not_about_pattern: "not_about_pattern",
  wrong_direction: "wrong_direction",
  wording_rule: "wording_rule",
};

/** The drop code of a validator reason. Unknown reasons become "other", never the reason text. */
export function dropCode(reason: string): TrendDropCode {
  if (reason.startsWith("pattern:")) {
    const id = reason.slice("pattern:".length);
    return TEXT_RULES.includes(id) ? `text_rule:${id}` : "other";
  }
  if (TEXT_REASONS[reason]) return `text_rule:${TEXT_REASONS[reason]}`;
  return REASONS[reason] ?? "other";
}

const SECTION_NAMES: Record<TrendSectionKey, InferenceSection> = {
  summary: "summary",
  wentWell: "went_well",
  needsChange: "needs_change",
  timesOfDay: "times_of_day",
};
/** Reasons that are not drops: the section had nothing for the AI to word (R8.9). */
const NOT_A_DROP = new Set(["not_enough", "nothing_to_word"]);

/**
 * One drop per dropped section, per dropped "What went well" or "What might need a change" item
 * and per dropped inference, in a fixed order.
 */
export function trendDrops(v: TrendValidation): TrendDrop[] {
  const drops: TrendDrop[] = [];
  for (const key of Object.keys(SECTION_NAMES) as TrendSectionKey[]) {
    const reason = v.rejected[key];
    if (reason === undefined || NOT_A_DROP.has(reason)) continue;
    drops.push({
      item: "section",
      section: SECTION_NAMES[key],
      code: dropCode(reason),
    });
  }
  for (const d of v.droppedItems)
    drops.push({ item: "item", section: d.section, code: dropCode(d.reason) });
  // A selected item with no passing AI text keeps the whole screen fixed (R8.19).
  v.missingNeedsChange.forEach(() =>
    drops.push({ item: "item", section: "needs_change", code: "missing_item" }),
  );
  for (const d of v.droppedInferences)
    drops.push({
      item: "inference",
      section: isInferenceSection(d.section) ? d.section : "unknown",
      code: dropCode(d.reason),
    });
  for (const d of v.droppedPatternTexts ?? [])
    drops.push({
      item: "pattern",
      section: isInferenceSection(d.section) ? d.section : "unknown",
      code: dropCode(d.reason),
    });
  return drops;
}
