import "server-only";
import {
  AI_OUTPUT_PATTERNS,
  INFERENCE_OUTPUT_PATTERNS,
  TRENDS_OUTPUT_PATTERNS,
  type AiPatternGroup,
} from "@/content/ai-output-patterns";
import { dropCode } from "./drops";
import type { WeekSummaryFacts } from "./request";
import {
  directionWordsIn,
  stateWordsIn,
  type TrendValidation,
} from "./validate";

/**
 * The one optional repair call of the AI week summary (task 5.3, design "AI week summary", step 6,
 * R8.19). Pure: no network, no logging.
 *
 * When the first answer is not complete, the server may ask the model once more to rewrite only
 * the parts that failed. The repair request is the original request unchanged plus
 * `repair.failed`: for each failed part, its section, its item key (null for a whole section),
 * the part as the model wrote it (`written`, with the request's short entry keys, never a
 * database id) and the drop codes of the rules it broke. Nothing else is added: no new data, no
 * names, no free text from the records (R8.20).
 *
 * `mergeRepair` keeps every part of the first answer that passed and puts the rewritten parts in
 * the place of the failed ones. The merged answer then goes through the whole validator again.
 * Inferences are never repaired: a failing one is dropped and does not fail the screen. A failed
 * sentence for a code-found pattern is repaired (section `pattern_text`, key = the pattern id),
 * also when the four sections passed, because a missing sentence is a lost pattern (draft R8.35).
 */
export type RepairSection =
  "summary" | "went_well" | "needs_change" | "times_of_day" | "pattern_text";
export type RepairPart = {
  section: RepairSection;
  /** The item key ("What went well") or task key ("What might need a change"); null for a section. */
  key: string | null;
  /** The part as the model wrote it in the first answer; null when the model left it out. */
  written: unknown;
  /** Drop codes (drops.ts), never text. */
  rules: string[];
  /**
   * The exact words of the model's own text that the checks rejected (a ranking word, a
   * pronoun, "period"), so the rewrite can leave them out. Only the model's own words, never
   * data from the records. Left out when there are none. Live check 2026-12-03: with codes
   * alone, the second try often failed on a different word.
   */
  flagged?: string[];
};
export type WeekSummaryRepair = { failed: RepairPart[] };
/** What the server keeps for the merge; never sent. */
export type RepairPlan = {
  repair: WeekSummaryRepair;
  droppedWentWell: Set<number>;
  droppedNeedsChange: Set<number>;
};

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
/** Every string in a part of an answer (titles, texts, suggestion texts). */
function stringsIn(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => stringsIn(x, out));
  else if (isObj(v))
    for (const [k, x] of Object.entries(v))
      if (k !== "entry_ids" && k !== "key" && k !== "task_key")
        stringsIn(x, out);
  return out;
}
const GROUPS: AiPatternGroup[] = [
  ...AI_OUTPUT_PATTERNS,
  ...TRENDS_OUTPUT_PATTERNS,
  ...INFERENCE_OUTPUT_PATTERNS,
];
/**
 * The words in what the model wrote that the wording checks match, lower case, at most 8. Pure.
 * Placeholders are skipped, as the checks skip them.
 */
export function flaggedWords(
  written: unknown,
  withDirectionWords = false,
): string[] {
  const found = new Set<string>();
  for (const text of stringsIn(written)) {
    const plain = text.replace(/\{[^{}]*\}/g, " ");
    for (const g of GROUPS)
      for (const p of g.patterns) {
        const re = new RegExp(p.source, `${p.flags.replace("g", "")}g`);
        for (const m of plain.matchAll(re))
          found.add(m[0].trim().toLowerCase());
      }
    for (const w of stateWordsIn(plain)) found.add(w);
    if (withDirectionWords)
      for (const w of directionWordsIn(plain)) found.add(w);
  }
  return [...found].filter(Boolean).slice(0, 8);
}
/** Reasons that do not need a rewrite: nothing to word (R8.9), or an extra copy. */
const NOT_FAILED = new Set(["not_enough", "nothing_to_word", "unknown_item"]);
/** Why a pattern sentence is dropped without a rewrite. */
const NOT_REPAIRED_PATTERN = new Set([
  "unknown_pattern",
  "duplicate",
  "too_many",
  "section_fixed",
]);
/** Section reasons that leave the section's items to be judged one by one. */
const PER_ITEM = new Set(["no_item_passed"]);

/**
 * The failed parts of a first answer that was not complete, or null when nothing can be
 * repaired. `keyed` is the answer as the model sent it (short entry keys), so `written` holds
 * only what the model wrote.
 */
export function repairPlan(
  v: TrendValidation,
  keyed: unknown,
  request: WeekSummaryFacts,
): RepairPlan | null {
  const raw = isObj(keyed) ? keyed : {};
  const failed: RepairPart[] = [];
  const droppedWentWell = new Set<number>();
  const droppedNeedsChange = new Set<number>();
  const part = (
    section: RepairSection,
    key: string | null,
    written: unknown,
    reasons: string[],
  ) => {
    // For a code-found pattern's sentence, the words that say "more" or "fewer" are listed too:
    // they are what the direction check reads (live check 2026-12-03).
    const flagged = flaggedWords(written, section === "pattern_text");
    failed.push({
      section,
      key,
      written: written === undefined ? null : written,
      rules: [...new Set(reasons.map(dropCode))],
      ...(flagged.length > 0 ? { flagged } : {}),
    });
  };

  const s = v.rejected.summary;
  if (s !== undefined && !NOT_FAILED.has(s))
    part("summary", null, raw.summary, [s]);

  // What went well: the whole list, or the items that were dropped.
  const ww = v.rejected.wentWell;
  const wwList = Array.isArray(raw.went_well) ? raw.went_well : [];
  if (ww !== undefined && !NOT_FAILED.has(ww) && !PER_ITEM.has(ww))
    part("went_well", null, raw.went_well, [ww]);
  else if (request.went_well_candidates.length > 0)
    for (const d of v.droppedItems) {
      if (d.section !== "went_well" || d.reason === "duplicate") continue;
      droppedWentWell.add(d.index);
      const item = wwList[d.index];
      const key = isObj(item) && typeof item.key === "string" ? item.key : null;
      part("went_well", key, item, [d.reason]);
    }

  // What might need a change: the whole list, or each selected item without passing text.
  const nc = v.rejected.needsChange;
  const ncList = Array.isArray(raw.needs_change) ? raw.needs_change : [];
  const ncWhole =
    nc !== undefined &&
    !NOT_FAILED.has(nc) &&
    !PER_ITEM.has(nc) &&
    nc !== "empty";
  if (ncWhole) part("needs_change", null, raw.needs_change, [nc]);
  else {
    for (const d of v.droppedItems)
      if (d.section === "needs_change") droppedNeedsChange.add(d.index);
    for (const key of v.missingNeedsChange) {
      const tries = v.droppedItems.filter((d) => {
        const item = ncList[d.index];
        return (
          d.section === "needs_change" && isObj(item) && item.task_key === key
        );
      });
      part(
        "needs_change",
        key,
        tries.length > 0 ? ncList[tries[0].index] : null,
        tries.length > 0 ? tries.map((d) => d.reason) : ["missing_item"],
      );
    }
  }

  const td = v.rejected.timesOfDay;
  if (td !== undefined && !NOT_FAILED.has(td))
    part("times_of_day", null, raw.times_of_day, [td]);

  // When the four sections passed, only pattern sentences can need a rewrite.
  if (v.complete) {
    failed.length = 0;
    droppedWentWell.clear();
    droppedNeedsChange.clear();
  }
  // A sentence for a code-found pattern that broke a text rule. Not repaired: an id code did not
  // send, a repeat, one over the limit, or one held back only because the screen was not complete.
  const patterns = Array.isArray(raw.pattern_texts) ? raw.pattern_texts : [];
  const seenPattern = new Set<string>();
  for (const d of v.droppedPatternTexts ?? []) {
    if (NOT_REPAIRED_PATTERN.has(d.reason)) continue;
    const item = patterns[d.index];
    const id =
      isObj(item) && typeof item.pattern_id === "string"
        ? item.pattern_id
        : null;
    if (id === null || seenPattern.has(id)) continue;
    seenPattern.add(id);
    part("pattern_text", id, item, [d.reason]);
  }

  if (failed.length === 0) return null;
  return { repair: { failed }, droppedWentWell, droppedNeedsChange };
}

/**
 * The first answer with the failed parts replaced by the repair answer's parts (both with short
 * entry keys). Passing parts of the first answer are kept as they were; nothing from the repair
 * answer is used outside the failed parts.
 */
export function mergeRepair(
  first: unknown,
  second: unknown,
  plan: RepairPlan,
  request: WeekSummaryFacts,
): Record<string, unknown> {
  const a: Record<string, unknown> = isObj(first) ? { ...first } : {};
  const r = isObj(second) ? second : {};
  const parts = plan.repair.failed;
  const whole = (s: RepairSection) =>
    parts.some((p) => p.section === s && p.key === null);
  const has = (s: RepairSection) => parts.some((p) => p.section === s);
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

  // Pattern sentences: the failed ones are replaced by the rewrite for the same pattern id.
  const failedPatterns = new Set(
    parts
      .filter((p) => p.section === "pattern_text" && p.key !== null)
      .map((p) => p.key as string),
  );
  if (failedPatterns.size > 0) {
    const id = (x: unknown) =>
      isObj(x) && typeof x.pattern_id === "string" ? x.pattern_id : null;
    const kept = list(a.pattern_texts).filter(
      (x) => !failedPatterns.has(id(x) ?? ""),
    );
    const added: unknown[] = [];
    for (const x of list(r.pattern_texts)) {
      const pid = id(x);
      if (pid === null || !failedPatterns.has(pid)) continue;
      failedPatterns.delete(pid);
      added.push(x);
    }
    a.pattern_texts = [...kept, ...added];
  }

  if (whole("summary")) a.summary = r.summary;
  if (whole("times_of_day")) a.times_of_day = r.times_of_day;

  if (whole("went_well")) a.went_well = r.went_well;
  else if (has("went_well")) {
    const kept = list(a.went_well).filter(
      (_, i) => !plan.droppedWentWell.has(i),
    );
    const keys = new Set(kept.map((i) => (isObj(i) ? i.key : undefined)));
    const candidates = new Set(request.went_well_candidates.map((c) => c.key));
    const added: unknown[] = [];
    for (const i of list(r.went_well)) {
      if (!isObj(i) || typeof i.key !== "string") continue;
      if (!candidates.has(i.key) || keys.has(i.key)) continue;
      keys.add(i.key);
      added.push(i);
    }
    a.went_well = [...kept, ...added];
  }

  if (whole("needs_change")) a.needs_change = r.needs_change;
  else if (has("needs_change")) {
    const kept = list(a.needs_change).filter(
      (_, i) => !plan.droppedNeedsChange.has(i),
    );
    const missing = new Set(
      parts.filter((p) => p.section === "needs_change").map((p) => p.key),
    );
    const added: unknown[] = [];
    for (const i of list(r.needs_change)) {
      if (!isObj(i) || typeof i.task_key !== "string") continue;
      if (!missing.has(i.task_key)) continue;
      missing.delete(i.task_key);
      added.push(i);
    }
    a.needs_change = [...kept, ...added];
  }
  return a;
}
