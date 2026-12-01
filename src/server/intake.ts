import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ESSENTIAL_SECTIONS,
  INTAKE_SECTION_KEYS,
  isIntakeSection,
  type IntakeSectionKey,
} from "@/content/intake-labels";
import type { Category, TimeGroup } from "@/lib/routine-input";
/**
 * Reads for the intake screens (task 2.4, R15). Row-level security decides what comes back:
 * owners and family caregivers read the intake forms, helpers read nothing. The answers are
 * free text about a person, so nothing here logs them (P-4).
 */
type Row = Record<string, unknown>;
export type IntakeStatus =
  "not_started" | "in_progress" | "submitted" | "reviewed";
export type IntakeForm = {
  section: IntakeSectionKey;
  status: IntakeStatus;
  version: number | null;
  answers: Record<string, unknown>;
};
export async function loadIntakeForms(
  supabase: SupabaseClient,
  circleId: string,
): Promise<
  | { status: "ok"; forms: Record<IntakeSectionKey, IntakeForm> }
  | { status: "error" }
> {
  const { data, error } = await supabase
    .from("intake_forms")
    .select("section, status, version, answers")
    .eq("circle_id", circleId);
  if (error) return { status: "error" };
  const forms = Object.fromEntries(
    INTAKE_SECTION_KEYS.map((k) => [
      k,
      {
        section: k,
        status: "not_started",
        version: null,
        answers: {},
      } as IntakeForm,
    ]),
  ) as Record<IntakeSectionKey, IntakeForm>;
  for (const r of (data ?? []) as Row[]) {
    if (!isIntakeSection(r.section)) continue;
    forms[r.section] = {
      section: r.section,
      status: r.status as IntakeStatus,
      version: r.version as number,
      answers:
        r.answers && typeof r.answers === "object" && !Array.isArray(r.answers)
          ? (r.answers as Record<string, unknown>)
          : {},
    };
  }
  return { status: "ok", forms };
}
export type DraftField = {
  id: string;
  group: string;
  fieldKey: string;
  value: string;
};
export type DraftTask = {
  id: string;
  name: string;
  timeGroup: TimeGroup;
  shiftLabel: string | null;
  dueTime: string | null;
  isMedicationRelated: boolean;
  category: Category;
  details: string | null;
};
export type DraftRoutine = {
  templateId: string;
  version: number;
  name: string;
  isActive: boolean;
  tasks: DraftTask[];
};
export type IntakeReviewData = {
  drafts: DraftField[];
  routine: DraftRoutine | null;
  /** True when another routine is switched on now, so turning this on replaces it. */
  replacesActive: boolean;
};
/** The routine the intake made (also when it is already on), with all its caregiver tasks. */
export async function loadDraftRoutine(
  supabase: SupabaseClient,
  circleId: string,
): Promise<
  | { status: "ok"; routine: DraftRoutine | null; replacesActive: boolean }
  | { status: "error" }
> {
  const forms = await supabase
    .from("intake_forms")
    .select("draft_routine_id")
    .eq("circle_id", circleId)
    .eq("section", "daily_support")
    .maybeSingle();
  if (forms.error) return { status: "error" };
  const templateId = (forms.data?.draft_routine_id as string | null) ?? null;
  if (!templateId)
    return { status: "ok", routine: null, replacesActive: false };
  const t = await supabase
    .from("routine_templates")
    .select("id, name, is_active, version")
    .eq("id", templateId)
    .eq("circle_id", circleId)
    .maybeSingle();
  if (t.error) return { status: "error" };
  if (!t.data) return { status: "ok", routine: null, replacesActive: false };
  const defs = await supabase
    .from("task_definitions")
    .select(
      "id, name, time_group, shift_label, due_time, is_medication_related, category, details",
    )
    .eq("template_id", templateId)
    .eq("origin", "caregiver")
    .order("sort_order");
  if (defs.error) return { status: "error" };
  const active = await supabase
    .from("routine_templates")
    .select("id")
    .eq("circle_id", circleId)
    .eq("is_active", true)
    .neq("id", templateId)
    .limit(1);
  if (active.error) return { status: "error" };
  return {
    status: "ok",
    replacesActive: (active.data ?? []).length > 0,
    routine: {
      templateId,
      version: t.data.version as number,
      name: t.data.name as string,
      isActive: t.data.is_active === true,
      tasks: (defs.data as Row[]).map((d) => ({
        id: d.id as string,
        name: d.name as string,
        timeGroup: d.time_group as TimeGroup,
        shiftLabel: (d.shift_label as string | null) ?? null,
        dueTime: d.due_time ? (d.due_time as string).slice(0, 5) : null,
        isMedicationRelated: d.is_medication_related === true,
        category: d.category as Category,
        details: (d.details as string | null) ?? null,
      })),
    },
  };
}
/**
 * Is anything from the intake waiting for the owner: draft details, or the intake's routine while
 * it is still switched off? True when it cannot be loaded, so the "Review the drafts" way in is
 * never lost (2026-11-29).
 */
export async function ownerDraftsWaiting(
  supabase: SupabaseClient,
  circleId: string,
): Promise<boolean> {
  const review = await loadIntakeReview(supabase, circleId);
  return (
    review.status !== "ok" ||
    review.data.drafts.length > 0 ||
    (review.data.routine !== null && !review.data.routine.isActive)
  );
}
/** Profile details written by the intake that the owner has not confirmed yet (owner only). */
export async function loadIntakeReview(
  supabase: SupabaseClient,
  circleId: string,
): Promise<{ status: "ok"; data: IntakeReviewData } | { status: "error" }> {
  const fields = await supabase
    .from("profile_fields")
    .select("id, group, field_key, value_text")
    .eq("circle_id", circleId)
    .eq("review_status", "draft_from_intake")
    .order("created_at");
  if (fields.error) return { status: "error" };
  const routine = await loadDraftRoutine(supabase, circleId);
  if (routine.status !== "ok") return { status: "error" };
  return {
    status: "ok",
    data: {
      drafts: (fields.data as Row[]).map((f) => ({
        id: f.id as string,
        group: f.group as string,
        fieldKey: f.field_key as string,
        value: (f.value_text as string | null) ?? "",
      })),
      routine: routine.routine,
      replacesActive: routine.replacesActive,
    },
  };
}
export type AvailabilitySlot = { days: string[]; from: string; to: string };
export type MyAvailability = {
  version: number | null;
  slots: AvailabilitySlot[];
  limits: string;
};
export async function loadMyAvailability(
  supabase: SupabaseClient,
  circleId: string,
  userId: string,
): Promise<{ status: "ok"; value: MyAvailability } | { status: "error" }> {
  const { data, error } = await supabase
    .from("caregiver_availability")
    .select("days_and_hours, limits, version")
    .eq("circle_id", circleId)
    .eq("member_id", userId)
    .maybeSingle();
  if (error) return { status: "error" };
  if (!data)
    return { status: "ok", value: { version: null, slots: [], limits: "" } };
  const raw = Array.isArray(data.days_and_hours)
    ? (data.days_and_hours as Row[])
    : [];
  return {
    status: "ok",
    value: {
      version: data.version as number,
      limits: (data.limits as string | null) ?? "",
      slots: raw.map((s) => ({
        days: Array.isArray(s.days) ? (s.days as string[]) : [],
        from: typeof s.from === "string" ? s.from : "",
        to: typeof s.to === "string" ? s.to : "",
      })),
    },
  };
}
/** The person's preferred name for the intake's labels. Null when there is no profile or it fails. */
export async function loadPreferredName(
  supabase: SupabaseClient,
  circleId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("person_profiles")
    .select("preferred_name")
    .eq("circle_id", circleId)
    .maybeSingle();
  if (error || typeof data?.preferred_name !== "string") return null;
  return data.preferred_name.trim() || null;
}
export type IntakeProgress = { essentialsDone: boolean; laterDone: boolean };
/** Which steps are sent (R15.7). Used for the reminder on Today. Null when it could not load. */
export async function loadIntakeProgress(
  supabase: SupabaseClient,
  circleId: string,
): Promise<IntakeProgress | null> {
  const loaded = await loadIntakeForms(supabase, circleId);
  if (loaded.status !== "ok") return null;
  const sent = (k: IntakeSectionKey) =>
    loaded.forms[k].status === "submitted" ||
    loaded.forms[k].status === "reviewed";
  return {
    essentialsDone: ESSENTIAL_SECTIONS.every(sent),
    laterDone: INTAKE_SECTION_KEYS.filter(
      (k) => !ESSENTIAL_SECTIONS.includes(k),
    ).every(sent),
  };
}
