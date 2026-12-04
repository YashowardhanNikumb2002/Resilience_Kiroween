import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PROGRESS_DEFAULT_DAYS,
  PROGRESS_LABELS as L,
  PROGRESS_PERIOD_DAYS,
} from "@/content/progress-labels";
import { BEHAVIOR_TAGS, LABELS } from "@/content/standard-texts";
import { loadMyCircle } from "./my-circle";
import { dayInZone } from "./today-plan";
import {
  buildWeekFacts,
  type CarriedOverRow,
  type ContinuityRow,
  type MemberRow,
  type MomentRow,
  type TaskDefinitionRow,
  type TaskEntryRow,
} from "./trends/facts";
import { guidanceModelFromEnv } from "./guidance/model";
import { buildChartData, type ChartData } from "./trends/charts";
import {
  codePatternsEnabled,
  loadCodeFoundPatterns,
} from "./trends/code-found";
import { AI_REPAIR_CODES, safeLog, safeLogError } from "./safe-log";
import { approvedCardRefs, type ApprovedCardRef } from "./trends/request";
import {
  fillTrendSections,
  fixedSections,
  type TrendSections,
} from "./trends/sections";
import {
  aiTrendsEnabled,
  aiTrendsRegenerateEnabled,
  trendFailureBackoff,
  weekSummarySections,
  type TrendSummaryCache,
} from "./trends/week-summary";
import { zonedToUtc } from "./zoned-time";

/**
 * Reads for the Trends screen at /progress (task 5.2, R8, R8.13 to R8.21). Everything is read as
 * the caller, so row-level security and the progress views decide what comes back. Nothing here
 * writes, and nothing here logs: the rows can hold caregivers' words.
 *
 * - The owner, and a member the owner switched on "Can see trends" for, may open the screen
 *   (R8.13). That is checked with has_access(), not guessed from an empty result.
 * - A professional helper gets counts only, through progress_summary_counts(), with no notes,
 *   names or ids (R8.21). Everyone else who may open the screen gets the sections.
 * - The sections come from `buildWeekFacts` and the fixed sentences, or, when the circle's AI
 *   opt-in and AI_TRENDS_ENABLED are on and a key is set, from the AI week summary (task 5.3,
 *   `trends/week-summary.ts`), which has the same shape. Only the opt-in flag is read from the
 *   consent (guidance_consent(), which any active member may call; the consent record itself is
 *   owner-only). The cache is `trend_summaries`, read under row-level security and written
 *   through save_trend_summary(). Failures log one short code, the one repair call logs its
 *   repair codes, and each checked answer (first, and merged after a repair) logs one drop code
 *   per dropped section, list item or pattern and two counts, never text (S-8).
 * - Free-text columns (notes, "what happened", reasons typed in) are not selected, with one
 *   exception: the person's own "what matters to me" profile field, shown as the grey note under
 *   "Own choices". It is filled in after the facts are built, never enters them, and is not logged.
 */
/** The four sections, and when the AI summary on screen was written (null when none is shown). */
export type WrittenSections = {
  sections: TrendSections;
  /** ISO time the saved AI summary was written, or now for a new one; null for the fixed version. */
  writtenAt: string | null;
};
/** A note on the screen is cut to this many characters, so one long note does not fill a card. */
export const NOTE_MAX_CHARS = 280;
function noteText(value: string | null | undefined): string | null {
  const t = (value ?? "").trim().replace(/\s+/g, " ");
  if (!t) return null;
  return t.length > NOTE_MAX_CHARS ? `${t.slice(0, NOTE_MAX_CHARS - 1)}…` : t;
}
export type EvidenceEntry = {
  id: string;
  title: string;
  lines: string[];
  at: string;
  /** The day it belongs to, in the circle's time zone (a task entry's own date). */
  day: string;
  recordedBy: string;
  /**
   * The caregiver's own note on a task entry, as written (a screen-only value: it is never in the
   * facts and never sent to an AI model). Cut to NOTE_MAX_CHARS.
   */
  note?: string;
  /** The "What got in the way" choices of a task entry, so a note can sit beside "Something else". */
  reasonKeys?: string[];
};
export type ProgressData =
  | { status: "signed_out" | "not_member" | "error" | "no_access" }
  | {
      status: "ok";
      view: "trends";
      days: number;
      from: string;
      to: string;
      timeZone: string;
      /**
       * The four sections. A promise, so the screen can show the rest at once and a loading card
       * per section while the AI week summary is written (it can take several seconds). It never
       * rejects: any failure gives the fixed-sentence version, as the AI path already does.
       */
      sections: Promise<WrittenSections>;
      /** Entries in the period where a red-flag rule matched; the notice shows first (R8.21). */
      escalationEntryIds: string[];
      evidence: Record<string, EvidenceEntry>;
      /** The numbers behind the charts (no names, no free text). */
      charts: ChartData;
      /** "Try this in the plan" shows only to someone who may save the routine (R20). */
      canEditPlan: boolean;
      /** The test-only "Write the AI summary again" button shows (AI_TRENDS_REGENERATE). */
      canRegenerate: boolean;
      /**
       * For the owner only: the names of the other members with "Can see trends" on (R8.13), for
       * the "Shared with" line. Null for anyone else, who gets no line.
       */
      sharedWith: string[] | null;
    }
  | {
      status: "ok";
      view: "counts";
      days: number;
      from: string;
      to: string;
      timeZone: string;
      /** Total per measure over the period, for example "tasks_completed". */
      totals: Record<string, number>;
    };

/** Reads the period from the address. Anything not offered falls back to the default. */
export function parseDays(value: string | string[] | undefined): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return PROGRESS_PERIOD_DAYS.includes(n) ? n : PROGRESS_DEFAULT_DAYS;
}

/** The first day of a period of `days` days that ends on `to` (YYYY-MM-DD), both included. */
export function periodStart(to: string, days: number): string {
  const d = new Date(`${to}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return d.toISOString().slice(0, 10);
}

async function namesFor(
  supabase: SupabaseClient,
  ids: string[],
): Promise<Map<string, string> | null> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const { data, error } = await supabase
    .from("user_profiles")
    .select("id, display_name")
    .in("id", unique);
  if (error) return null;
  return new Map(
    (data ?? []).map((r) => [r.id as string, r.display_name as string]),
  );
}

const statusLabel = (key: string) =>
  (LABELS.taskStatus as Record<string, string | undefined>)[key] ?? key;
const supportLabel = (key: string) =>
  (LABELS.supportLevel as Record<string, string | undefined>)[key] ?? key;
const choiceLabel = (key: string) =>
  (LABELS.notDoneChoice as Record<string, string | undefined>)[key] ?? key;
const outcomeLabel = (key: string) =>
  (LABELS.abcOutcome as Record<string, string | undefined>)[key] ?? null;
const tagOf = (key: string) =>
  (
    BEHAVIOR_TAGS as Record<
      string,
      { label: string; polarity: string } | undefined
    >
  )[key];

/**
 * What the AI week summary needs, read as the viewer. With the flag off or no key, nothing is
 * read and no model is made. Any read that fails leaves AI off for this visit.
 */
type AiOffReason =
  "off_flag" | "off_no_key" | "off_consent" | "off_setup_read_failed";

async function aiSetup(
  supabase: SupabaseClient,
  circleId: string,
  from: string,
  to: string,
): Promise<{
  allowed: boolean;
  model: ReturnType<typeof guidanceModelFromEnv>;
  approvedCards: ApprovedCardRef[];
  cache: TrendSummaryCache | null;
  /** When the summary the cache gave back, or the one just saved, was written. */
  written: { at: string | null };
  /** Why AI is off for this visit (a log code), or null when it is allowed. */
  offReason: AiOffReason | null;
}> {
  const written: { at: string | null } = { at: null };
  const off = (offReason: AiOffReason) => ({
    allowed: false,
    model: null,
    approvedCards: [],
    cache: null,
    written,
    offReason,
  });
  if (!aiTrendsEnabled()) return off("off_flag");
  const model = guidanceModelFromEnv();
  if (!model) return off("off_no_key");
  const [consent, cards] = await Promise.all([
    supabase.rpc("guidance_consent", { p_circle_id: circleId }),
    supabase
      .from("scenario_cards")
      .select("id, title")
      .eq("status", "approved"),
  ]);
  const row = (consent.data ?? [])[0] as
    { ai_assistance?: boolean } | undefined;
  if (consent.error || cards.error) return off("off_setup_read_failed");
  if (row?.ai_assistance !== true) return off("off_consent");
  const cache: TrendSummaryCache = {
    async read(factsHash) {
      const { data, error } = await supabase
        .from("trend_summaries")
        .select("output, created_at")
        .eq("circle_id", circleId)
        .eq("period_start", from)
        .eq("period_end", to)
        .eq("facts_hash", factsHash)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error("cache_read_failed");
      if (data) written.at = data.created_at as string;
      return (data?.output as unknown) ?? null;
    },
    async write(factsHash, output, modelId) {
      // The answer is shown now even if saving it fails, so it was written now.
      written.at = new Date().toISOString();
      const { error } = await supabase.rpc("save_trend_summary", {
        p_circle_id: circleId,
        p_period_start: from,
        p_period_end: to,
        p_facts_hash: factsHash,
        p_output: output,
        p_ai_model_id: modelId,
      });
      if (error) throw new Error("cache_write_failed");
    },
  };
  return {
    allowed: true,
    model,
    approvedCards: approvedCardRefs(
      (cards.data ?? []) as { id: string; title: string }[],
    ),
    cache,
    written,
    offReason: null,
  };
}

export async function loadProgress(
  rawDays?: string | string[],
  /** Skip the saved AI summary and ask the model again. Ignored unless the test flag is on. */
  regenerate = false,
): Promise<ProgressData> {
  const me = await loadMyCircle();
  if (me.status === "signed_out") return { status: "signed_out" };
  if (me.status === "not_member") return { status: "not_member" };
  if (me.status !== "ok") return { status: "error" };
  const { supabase, circleId, role, userId } = me;
  try {
    const days = parseDays(rawDays);
    const [circle, access, editPlan] = await Promise.all([
      supabase
        .from("care_circles")
        .select("time_zone")
        .eq("id", circleId)
        .single(),
      supabase.rpc("has_access", { p_circle_id: circleId, p_switch: "trends" }),
      supabase.rpc("has_access", {
        p_circle_id: circleId,
        p_switch: "edit_plan",
      }),
    ]);
    if (circle.error || access.error || editPlan.error)
      return { status: "error" };
    if (access.data !== true) return { status: "no_access" };
    const timeZone = circle.data.time_zone as string;
    const to = dayInZone(timeZone);
    const from = periodStart(to, days);

    if (role === "professional_helper") {
      const { data, error } = await supabase.rpc("progress_summary_counts", {
        p_circle_id: circleId,
        p_from: from,
        p_to: to,
      });
      if (error) return { status: "error" };
      const totals: Record<string, number> = {};
      for (const r of (data ?? []) as { measure: string; entries: number }[])
        totals[r.measure] = (totals[r.measure] ?? 0) + r.entries;
      return { status: "ok", view: "counts", days, from, to, timeZone, totals };
    }

    // The period's instants in the circle's time zone, for the timestamp columns.
    const startUtc = zonedToUtc(from, "00:00", timeZone)?.toISOString();
    const endUtc = zonedToUtc(to, "00:00", timeZone, 1)?.toISOString();
    if (!startUtc || !endUtc) return { status: "error" };

    const [
      defs,
      entries,
      moments,
      carried,
      continuity,
      members,
      person,
      whatMatters,
      sharing,
    ] = await Promise.all([
      supabase
        .from("task_definitions")
        .select(
          "id, name, time_group, due_time, is_medication_related, origin, category",
        )
        .eq("circle_id", circleId),
      supabase
        .from("task_entries")
        .select(
          "id, task_definition_id, entry_date, status, support_level, not_done_choices, created_by, updated_at, context_note",
        )
        .eq("circle_id", circleId)
        .gte("entry_date", from)
        .lte("entry_date", to),
      supabase
        .from("abc_observations")
        .select(
          "id, observed_at, tag_keys, outcome, escalation_shown, guidance_option_id, created_by",
        )
        .eq("circle_id", circleId)
        .gte("observed_at", startUtc)
        .lt("observed_at", endUtc),
      // Open now (so open at the end of a period that ends today), or created in the period.
      supabase
        .from("carried_over_items")
        .select(
          "id, task_definition_id, task_name, kind, state, reason_choices, created_at, closed_at, closed_by, handoffs(created_by)",
        )
        .eq("circle_id", circleId)
        .neq("kind", "information")
        .lt("created_at", endUtc)
        .or(`state.eq.open,created_at.gte.${startUtc}`),
      supabase
        .from("progress_handoff_continuity_v")
        .select("event, record_id, event_at")
        .eq("circle_id", circleId)
        .gte("event_on", from)
        .lte("event_on", to),
      supabase
        .from("memberships")
        .select("user_id, role")
        .eq("circle_id", circleId),
      supabase
        .from("person_profiles")
        .select("preferred_name")
        .eq("circle_id", circleId)
        .maybeSingle(),
      // The note under "Own choices" (read as the viewer; confirmed values only). It is added
      // after the facts are built and never goes into them, so no model sees it (task 5.3).
      supabase
        .from("profile_fields")
        .select("value_text")
        .eq("circle_id", circleId)
        .eq("field_key", "what_matters_to_me")
        .eq("review_status", "confirmed")
        .maybeSingle(),
      // Who else the owner shares the screen with. Only the owner gets the line, so only the
      // owner runs the read (owners can read every membership of their circle).
      role === "owner"
        ? supabase
            .from("memberships")
            .select("user_id")
            .eq("circle_id", circleId)
            .eq("can_see_trends", true)
            .neq("role", "owner")
            .neq("user_id", userId)
            .is("removed_at", null)
            .order("created_at")
        : Promise.resolve(null),
    ]);
    if (
      defs.error ||
      entries.error ||
      moments.error ||
      carried.error ||
      continuity.error ||
      members.error ||
      person.error ||
      sharing?.error
    )
      return { status: "error" };

    const defRows = (defs.data ?? []) as TaskDefinitionRow[];
    const entryRows = (entries.data ?? []) as TaskEntryRow[];
    const momentRows = (moments.data ?? []) as MomentRow[];
    const carriedRows = (carried.data ?? []) as unknown as (CarriedOverRow & {
      closed_at: string | null;
      closed_by: string | null;
      handoffs: { created_by: string } | null;
    })[];

    const { facts, taskNames } = buildWeekFacts({
      from,
      to,
      days,
      timeZone,
      taskDefinitions: defRows,
      taskEntries: entryRows,
      moments: momentRows,
      carriedOver: carriedRows,
      continuity: (continuity.data ?? []) as ContinuityRow[],
      members: (members.data ?? []) as MemberRow[],
    });
    const preferredName =
      (person.data?.preferred_name as string | undefined) ?? L.personFallback;
    // Missing or unreadable: no note, and the screen still loads.
    const whatMattersToMe = whatMatters.error
      ? null
      : ((whatMatters.data?.value_text as string | undefined) ?? null);
    const fill = (unnamed: TrendSections) =>
      fillTrendSections(unnamed, {
        person: preferredName,
        taskNames,
        whatMattersToMe,
      });
    const writeSections = async (): Promise<WrittenSections> => {
      const ai = await aiSetup(supabase, circleId, from, to);
      // Patterns code found against the earlier days (exploration, flag off by default). Only
      // when the circle's AI opt-in and AI are on; with AI off nothing shows for them.
      const codeFound =
        ai.allowed && codePatternsEnabled()
          ? await loadCodeFoundPatterns({
              supabase,
              circleId,
              timeZone,
              facts,
              taskDefinitions: defRows,
              members: (members.data ?? []) as MemberRow[],
              onFailure: () =>
                safeLogError("ai_week_summary_failed", {
                  circleId,
                  aiCode: "code_patterns_failed",
                }),
            })
          : [];
      const { sections: unnamed, outcome } = await weekSummarySections({
        facts,
        codeFound,
        approvedCards: ai.approvedCards,
        aiAllowed: ai.allowed,
        model: ai.model,
        // "Write the AI summary again" (testing): skip the saved answer, still save the new one.
        // The flag is checked here too, so the address alone cannot cause extra model calls.
        cache:
          ai.cache && regenerate && aiTrendsRegenerateEnabled()
            ? { read: async () => null, write: ai.cache.write }
            : ai.cache,
        // After a failure, the same facts wait a short while before the next model call, so
        // reloading or "Check for new entries" does not repeat it. The testing button skips it.
        backoff:
          regenerate && aiTrendsRegenerateEnabled()
            ? undefined
            : trendFailureBackoff,
        // Codes only (S-8). The repair codes say what the one repair call did; the rest are failures.
        log: (code) =>
          (AI_REPAIR_CODES as readonly string[]).includes(code)
            ? safeLog("ai_week_summary_repair", { circleId, aiCode: code })
            : safeLogError("ai_week_summary_failed", {
                circleId,
                aiCode: code,
              }),
        // Token counts of the call, on success and on failure; numbers only (S-8).
        usage: (u) =>
          safeLog("ai_week_summary_usage", {
            circleId,
            aiInputTokens: u.inputTokens ?? undefined,
            aiOutputTokens: u.outputTokens ?? undefined,
            aiReasoningTokens: u.reasoningTokens ?? undefined,
          }),
        // Codes and counts only, never text (S-8): why a section or a pattern did not show.
        report: (r) => {
          safeLog("ai_week_summary_checked", {
            circleId,
            aiStage: r.stage,
            aiReturned: r.inferencesReturned,
            aiKept: r.inferencesKept,
          });
          for (const d of r.drops)
            safeLog("ai_week_summary_dropped", {
              circleId,
              aiStage: r.stage,
              aiItem: d.item,
              aiSection: d.section,
              aiDrop: d.code,
            });
        },
      });
      // Names go in only now, after validation (design step 8); the model never sees them.
      const sections = fill(unnamed);
      // One line per visit, codes only (S-8), so a visit that made no model call shows in the log
      // too: why AI was off, a saved answer, the backoff, or what the call did.
      safeLog("ai_week_summary_outcome", {
        circleId,
        aiOutcome:
          outcome === "ai_off" ? (ai.offReason ?? "off_flag") : outcome,
        aiScreen: sections.source === "ai" ? "ai" : "fixed",
      });
      // A time only when the screen shows the AI version (R8.19): a cached or new answer can
      // still fall back to the fixed sentences, which are worked out fresh on every visit.
      return {
        sections,
        writtenAt: sections.source === "ai" ? ai.written.at : null,
      };
    };
    // The entries behind every section, with who recorded each and when (R8.2, R8.7).
    const sharedIds = sharing
      ? (sharing.data ?? []).map((m) => m.user_id as string)
      : null;
    const names = await namesFor(supabase, [
      ...(sharedIds ?? []),
      ...entryRows.map((e) => e.created_by),
      ...momentRows.map((m) => m.created_by),
      ...carriedRows.flatMap((c) =>
        c.handoffs?.created_by ? [c.handoffs.created_by] : [],
      ),
    ]);
    if (!names) return { status: "error" };
    // Started once the reads above have succeeded, and not awaited here: the page streams it in
    // (see `sections` in ProgressData). The model call is the slow part; the rest of the screen
    // does not wait for it.
    const sections = writeSections().catch((): WrittenSections => {
      safeLogError("ai_week_summary_failed", {
        circleId,
        aiCode: "unexpected",
      });
      return { sections: fill(fixedSections(facts)), writtenAt: null };
    });

    const nameOf = (id: string | null | undefined) =>
      (id ? names.get(id) : undefined) ?? L.someone;
    const taskName = new Map(defRows.map((d) => [d.id, d.name]));
    const evidence: Record<string, EvidenceEntry> = {};
    for (const e of entryRows) {
      const lines: string[] = [];
      const note = noteText(e.context_note);
      if (e.status === "completed" && e.support_level)
        lines.push(L.supportLine(supportLabel(e.support_level)));
      if (e.not_done_choices?.length)
        lines.push(
          L.inTheWayLine(e.not_done_choices.map(choiceLabel).join(", ")),
        );
      evidence[e.id] = {
        id: e.id,
        title: L.taskEntryLine(
          taskName.get(e.task_definition_id) ?? L.taskFallback,
          statusLabel(e.status),
        ),
        lines,
        at: e.updated_at,
        day: e.entry_date,
        recordedBy: nameOf(e.created_by),
        ...(note ? { note } : {}),
        ...(e.not_done_choices?.length
          ? { reasonKeys: [...e.not_done_choices] }
          : {}),
      };
    }
    for (const m of momentRows) {
      const tags = m.tag_keys ?? [];
      const hard = tags.some((t) => tagOf(t)?.polarity === "concern");
      const good = !hard && tags.some((t) => tagOf(t)?.polarity === "positive");
      const lines: string[] = [];
      const tagText = tags.flatMap((t) => tagOf(t)?.label ?? []).join(", ");
      if (tagText) lines.push(tagText);
      const outcome = m.outcome ? outcomeLabel(m.outcome) : null;
      if (outcome) lines.push(L.outcomeLine(outcome));
      if (m.guidance_option_id) lines.push(L.tipTriedEntry);
      if (m.escalation_shown) lines.push(L.urgentShownEntry);
      evidence[m.id] = {
        id: m.id,
        title: hard ? L.momentHard : good ? L.momentGood : L.momentOther,
        lines,
        at: m.observed_at,
        day: dayInZone(timeZone, new Date(m.observed_at)),
        recordedBy: nameOf(m.created_by),
      };
    }
    for (const c of carriedRows) {
      evidence[c.id] = {
        id: c.id,
        title:
          c.state === "open"
            ? L.carriedOpenLine(c.task_name)
            : L.carriedClosedLine(c.task_name),
        lines: c.reason_choices?.length
          ? [L.inTheWayLine(c.reason_choices.map(choiceLabel).join(", "))]
          : [],
        at: c.created_at,
        day: dayInZone(timeZone, new Date(c.created_at)),
        recordedBy: nameOf(c.handoffs?.created_by),
      };
    }

    return {
      status: "ok",
      view: "trends",
      days,
      from,
      to,
      timeZone,
      sections,
      escalationEntryIds: facts.escalationEntryIds,
      evidence,
      charts: buildChartData(facts),
      canEditPlan: editPlan.data === true,
      canRegenerate: aiTrendsRegenerateEnabled(),
      sharedWith: sharedIds
        ? sharedIds.map((id) => names.get(id) || L.memberFallback)
        : null,
    };
  } catch {
    return { status: "error" };
  }
}
