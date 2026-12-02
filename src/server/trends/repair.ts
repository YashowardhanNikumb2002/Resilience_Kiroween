import "server-only";
import { dropCode } from "./drops";
import type { WeekSummaryFacts } from "./request";
import type { TrendValidation } from "./validate";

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
 * Inferences are never repaired: a failing one is dropped and does not fail the screen.
 */
export type RepairSection =
  "summary" | "went_well" | "needs_change" | "times_of_day";
export type RepairPart = {
  section: RepairSection;
  /** The item key ("What went well") or task key ("What might need a change"); null for a section. */
  key: string | null;
  /** The part as the model wrote it in the first answer; null when the model left it out. */
  written: unknown;
  /** Drop codes (drops.ts), never text. */
  rules: string[];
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
/** Reasons that do not need a rewrite: nothing to word (R8.9), or an extra copy. */
const NOT_FAILED = new Set(["not_enough", "nothing_to_word", "unknown_item"]);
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
  if (v.complete) return null;
  const raw = isObj(keyed) ? keyed : {};
  const failed: RepairPart[] = [];
  const droppedWentWell = new Set<number>();
  const droppedNeedsChange = new Set<number>();
  const part = (
    section: RepairSection,
    key: string | null,
    written: unknown,
    reasons: string[],
  ) =>
    failed.push({
      section,
      key,
      written: written === undefined ? null : written,
      rules: [...new Set(reasons.map(dropCode))],
    });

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
