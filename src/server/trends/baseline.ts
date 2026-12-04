import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { zonedToUtc } from "../zoned-time";
import { findChangePoints, type ChangePoint } from "./change-point";
import { findUnusualDays, type UnusualDay } from "./unusual-day";
import {
  compareToBaseline,
  buildFeatureRows,
  type DetectOptions,
  type FeatureRow,
  type GroupDifference,
  DEFAULT_DETECT_OPTIONS,
} from "./detect";
import {
  buildWeekFacts,
  type MemberRow,
  type MomentRow,
  type TaskDefinitionRow,
  type TaskEntryRow,
  type WeekFacts,
} from "./facts";

/**
 * The earlier-days baseline for code-found patterns (exploration, draft R8.30 in
 * `docs/decisions/trends-baseline-and-detectors-draft.md`). Everything is read as the caller, so
 * row-level security decides what comes back, exactly as for the period itself (progress.ts).
 *
 * It reads only the two tables the period's feature rows need (task entries and moments), for the
 * days before the period starts. It never reads notes, names or check-ins. The result is feature
 * rows, which hold no free text (detect.ts). Nothing here writes or logs.
 *
 * Not wired into `loadProgress` yet: calling it adds two paged reads per visit and nothing shows
 * its result. Task keys in the baseline facts are numbered separately from the period's, which is
 * fine because the detectors group by part of the day, not by task.
 */

/** Proposals for Yash (open items 1 and 2 in the draft). */
export const BASELINE_MAX_DAYS = 90;
export const BASELINE_MIN_RECORDED_DAYS = 14;

/** The server returns at most this many rows per request (supabase/config.toml, max_rows). */
const PAGE = 1000;
/** A guard against a runaway loop: 90 days of a very busy circle is far below this. */
const MAX_PAGES = 20;

/** `day` (YYYY-MM-DD) shifted by `delta` days. */
function shiftDay(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Reads every page of a query, in a stable order. `null` on any error. */
async function readAll<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
): Promise<T[] | null> {
  const out: T[] = [];
  for (let i = 0; i < MAX_PAGES; i++) {
    const { data, error } = await page(i * PAGE, i * PAGE + PAGE - 1);
    if (error) return null;
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
  return null;
}

/**
 * Facts for the days before `periodFrom`, up to BASELINE_MAX_DAYS of them. `null` when the reads
 * fail or when fewer than BASELINE_MIN_RECORDED_DAYS days have a task entry, so the caller falls
 * back to the period alone (R8.9).
 */
export async function loadBaselineFacts(input: {
  supabase: SupabaseClient;
  circleId: string;
  periodFrom: string;
  timeZone: string;
  taskDefinitions: TaskDefinitionRow[];
  members: MemberRow[];
  maxDays?: number;
  minRecordedDays?: number;
}): Promise<WeekFacts | null> {
  const { supabase, circleId, periodFrom, timeZone } = input;
  const maxDays = input.maxDays ?? BASELINE_MAX_DAYS;
  const minRecordedDays = input.minRecordedDays ?? BASELINE_MIN_RECORDED_DAYS;
  const to = shiftDay(periodFrom, -1);
  const from = shiftDay(periodFrom, -maxDays);
  const startUtc = zonedToUtc(from, "00:00", timeZone)?.toISOString();
  const endUtc = zonedToUtc(periodFrom, "00:00", timeZone)?.toISOString();
  if (!startUtc || !endUtc) return null;

  const [entries, moments] = await Promise.all([
    readAll<TaskEntryRow>((a, b) =>
      supabase
        .from("task_entries")
        .select(
          "id, task_definition_id, entry_date, status, support_level, not_done_choices, created_by, updated_at",
        )
        .eq("circle_id", circleId)
        .gte("entry_date", from)
        .lte("entry_date", to)
        .order("id")
        .range(a, b),
    ),
    readAll<MomentRow>((a, b) =>
      supabase
        .from("abc_observations")
        .select(
          "id, observed_at, tag_keys, outcome, escalation_shown, guidance_option_id, created_by",
        )
        .eq("circle_id", circleId)
        .gte("observed_at", startUtc)
        .lt("observed_at", endUtc)
        .order("id")
        .range(a, b),
    ),
  ]);
  if (!entries || !moments) return null;
  if (new Set(entries.map((e) => e.entry_date)).size < minRecordedDays)
    return null;

  return buildWeekFacts({
    from,
    to,
    days: maxDays,
    timeZone,
    taskDefinitions: input.taskDefinitions,
    taskEntries: entries,
    moments,
    carriedOver: [],
    continuity: [],
    members: input.members,
  }).facts;
}

/**
 * The patterns where the period differs from the person's earlier days. Empty when there is no
 * baseline, which is the same as "show the period alone" (R8.9). Never throws on a failed read.
 */
export async function findBaselinePatterns(input: {
  supabase: SupabaseClient;
  circleId: string;
  timeZone: string;
  periodFacts: WeekFacts;
  taskDefinitions: TaskDefinitionRow[];
  members: MemberRow[];
  options?: DetectOptions;
}): Promise<GroupDifference[]> {
  const baseline = await loadBaselineFacts({
    supabase: input.supabase,
    circleId: input.circleId,
    periodFrom: input.periodFacts.period.from,
    timeZone: input.timeZone,
    taskDefinitions: input.taskDefinitions,
    members: input.members,
  });
  if (!baseline) return [];
  const baselineRows: FeatureRow[] = buildFeatureRows(baseline);
  return compareToBaseline(
    buildFeatureRows(input.periodFacts),
    baselineRows,
    input.options ?? DEFAULT_DETECT_OPTIONS,
  );
}

/**
 * Everything the detectors find where the period differs from the person's earlier days: the
 * group comparison, the change over time and the unusual days. The earlier days are read once.
 * All three lists are empty when there is no baseline (R8.9). A failed read is an empty result,
 * never an error.
 */
export async function findCodePatterns(input: {
  supabase: SupabaseClient;
  circleId: string;
  timeZone: string;
  periodFacts: WeekFacts;
  taskDefinitions: TaskDefinitionRow[];
  members: MemberRow[];
}): Promise<{
  differences: GroupDifference[];
  changePoints: ChangePoint[];
  unusualDays: UnusualDay[];
}> {
  const baseline = await loadBaselineFacts({
    supabase: input.supabase,
    circleId: input.circleId,
    periodFrom: input.periodFacts.period.from,
    timeZone: input.timeZone,
    taskDefinitions: input.taskDefinitions,
    members: input.members,
  });
  if (!baseline) return { differences: [], changePoints: [], unusualDays: [] };
  const baselineRows = buildFeatureRows(baseline);
  const periodRows = buildFeatureRows(input.periodFacts);
  const unusualDays = findUnusualDays(periodRows, baselineRows);
  // A day that is already reported as unusual is set aside before the other two detectors run.
  // Otherwise one bad day makes every part of the day look worse than before (2026-12-03: one
  // day with 9 of 10 tasks not done produced "mornings had more tasks not done").
  const unusual = new Set(unusualDays.map((u) => u.day));
  const calmRows = periodRows.filter((r) => !unusual.has(r.day));
  return {
    differences: compareToBaseline(calmRows, baselineRows),
    changePoints: findChangePoints(calmRows, baselineRows),
    unusualDays,
  };
}
