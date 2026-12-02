import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Signoff } from "@/components/shift/handoffTypes";
import { loadMyCircle } from "./my-circle";

/**
 * Data for the shift start screen (task 3.6, R5.1 to R5.3). Chooses the shift to show and reads
 * shift_start_panel(), which runs as the caller, so row-level security and read_handoff()'s rules
 * (OI-3) decide what comes back. This module only chooses and shapes; it never widens access.
 *
 * Which shift: the caller's own shift that is open now (from two hours before it starts until it
 * ends, as start_shift() allows), else their next one. An owner who is not on any shift sees the
 * circle's current or next shift, so they can check a handoff.
 */
export type PanelItem = {
  carried_over_item_id?: string;
  task_entry_id?: string;
  task_name: string;
  kind: "to_do" | "medication_check" | "information";
  status?: string;
  reason_choices?: string[] | null;
  entry_date?: string;
  recorded_by?: string;
  from_shift_id?: string;
  /** Filled in here, not by the panel: true when the task is medication-related (S-4). */
  is_medication_related?: boolean;
  /** Filled in here: who recorded it and when, when this person may read that. */
  recorded_at?: string;
};
export type ProfileUpdate = {
  profile_field_id: string;
  group: string;
  field_key: string;
  from_handoff: boolean;
  updated_by: string;
  updated_at: string;
};
export type Handoff = {
  id: string;
  shift_id?: string;
  author_id: string;
  submitted_at: string | null;
  view: string;
  next_shift_priorities: string | null;
  exceptions?: string | null;
  completed_care?: string | null;
  observation_highlights?: string | null;
  incidents_response?: string | null;
  hidden_sections?: string[] | null;
  /** The handoff parts left out for this reader (R20): task_summary, good_moments, incident_details. */
  hidden_parts?: string[] | null;
  /** True when the author ticked "Nothing to report?" for an empty section (R5.6). */
  confirmed_nothing_in_priorities?: boolean | null;
  confirmed_nothing_in_exceptions?: boolean | null;
  /** Each task's status and support level as handed over (R5.7). */
  items?: {
    task_name: string;
    /** null: nobody recorded the task this shift (task 3.10). */
    status: string | null;
    support_level: string | null;
    is_medication_related: boolean;
    not_done_choices: string[] | null;
  }[];
  observations?: {
    observed_at: string;
    tag_keys: string[];
    behavior: string;
    needs_finishing: boolean;
    escalation_shown: boolean;
    /** A positive tag and no concern tag (R5.15). */
    good_moment?: boolean;
  }[];
  addenda?: { author_id: string; created_at: string; text: string }[];
  read_by?: { user_id: string; read_at: string }[] | null;
  /** The OD-44 note, signature and added tasks (task 3.10, R5.12), from handoff_signoff(). */
  signoff?: Signoff | null;
};
export type ProposedNote = {
  id: string;
  group: string;
  text: string;
  created_by: string;
  created_at: string;
};
export type Shift = {
  id: string;
  shift_date: string;
  starts_at: string;
  ends_at: string;
  label: string | null;
  started_at: string | null;
};
export type ShiftStart =
  | { status: "signed_out" }
  | { status: "not_member" }
  | { status: "error" }
  | { status: "no_shift"; timeZone: string; isOwner: boolean }
  | {
      status: "ok";
      userId: string;
      timeZone: string;
      shift: Shift;
      canStart: boolean;
      /** The shift opens for starting two hours before it begins (start_shift() checks again). */
      opensAt: string | null;
      /** On this shift, or an owner or family caregiver (save_handoff_draft() checks again). */
      canWriteHandoff: boolean;
      carriedOver: PanelItem[];
      handoff: Handoff | null;
      /** True when the caller has marked the shown handoff read (each person reads their own). */
      readByMe: boolean;
      followUps: PanelItem[];
      profileUpdates: ProfileUpdate[];
      /** The text of profile notes that came from a handoff, as this person may read them. */
      handoffNoteTexts: Map<string, string>;
      /** Helpers' proposed profile notes, for an owner or family caregiver to decide (R5.14). */
      proposedNotes: ProposedNote[];
      names: Map<string, string>;
    };

const TWO_HOURS = 2 * 60 * 60 * 1000;

/** Medication flag and author and time for each item, read as the caller (row-level security). */
async function addItemDetails(
  supabase: SupabaseClient,
  items: PanelItem[],
  handoff: Handoff | null,
): Promise<boolean> {
  const entryIds = items.map((i) => i.task_entry_id).filter(Boolean);
  const carriedIds = items.map((i) => i.carried_over_item_id).filter(Boolean);
  const [entries, carried] = await Promise.all([
    entryIds.length
      ? supabase
          .from("task_entries")
          .select(
            "id, created_by, updated_at, task_definitions(is_medication_related)",
          )
          .in("id", entryIds as string[])
      : Promise.resolve({ data: [], error: null }),
    carriedIds.length
      ? supabase
          .from("carried_over_items")
          .select("id, created_at, kind, handoff_items(is_medication_related)")
          .in("id", carriedIds as string[])
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (entries.error || carried.error) return false;
  const entryById = new Map(
    (entries.data ?? []).map((r) => [
      r.id as string,
      r as Record<string, unknown>,
    ]),
  );
  const carriedById = new Map(
    (carried.data ?? []).map((r) => [
      r.id as string,
      r as Record<string, unknown>,
    ]),
  );
  const medication = (r: Record<string, unknown> | undefined, key: string) =>
    Boolean(
      (r?.[key] as { is_medication_related?: boolean } | null)
        ?.is_medication_related,
    );
  for (const item of items) {
    if (item.task_entry_id) {
      const r = entryById.get(item.task_entry_id);
      item.is_medication_related = medication(r, "task_definitions");
      item.recorded_by ??= (r?.created_by as string | undefined) ?? undefined;
      item.recorded_at = (r?.updated_at as string | undefined) ?? undefined;
    } else if (item.carried_over_item_id) {
      const r = carriedById.get(item.carried_over_item_id);
      item.is_medication_related =
        item.kind === "medication_check" || medication(r, "handoff_items");
      item.recorded_at = (r?.created_at as string | undefined) ?? undefined;
      // Carried forward by a handoff: its author, when it is the handoff shown here.
      if (
        handoff &&
        item.from_shift_id &&
        handoff.shift_id === item.from_shift_id
      )
        item.recorded_by = handoff.author_id;
    }
  }
  return true;
}

/** The caller's open or next shift, or null. */
export function chooseShift(
  shifts: Shift[],
  mine: Set<string>,
  isOwner: boolean,
  now: number,
): Shift | null {
  const upcoming = shifts
    .filter((s) => Date.parse(s.ends_at) > now)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const open = (s: Shift) => Date.parse(s.starts_at) - TWO_HOURS <= now;
  const own = upcoming.filter((s) => mine.has(s.id));
  return (
    own.find(open) ??
    own[0] ??
    (isOwner ? (upcoming.find(open) ?? upcoming[0] ?? null) : null)
  );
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

export async function loadShiftStart(now = Date.now()): Promise<ShiftStart> {
  const me = await loadMyCircle();
  if (me.status === "signed_out") return { status: "signed_out" };
  if (me.status === "not_member") return { status: "not_member" };
  if (me.status !== "ok") return { status: "error" };
  const { supabase, circleId, userId, role } = me;
  try {
    const [circle, shifts, assignments] = await Promise.all([
      supabase
        .from("care_circles")
        .select("time_zone")
        .eq("id", circleId)
        .maybeSingle(),
      supabase
        .from("shifts")
        .select("id, shift_date, starts_at, ends_at, label, started_at")
        .eq("circle_id", circleId)
        .gt("ends_at", new Date(now).toISOString())
        .order("starts_at")
        .limit(50),
      supabase
        .from("shift_assignments")
        .select("shift_id")
        .eq("circle_id", circleId)
        .eq("user_id", userId),
    ]);
    if (circle.error || shifts.error || assignments.error)
      return { status: "error" };
    const timeZone = (circle.data?.time_zone as string | undefined) ?? "UTC";
    const mine = new Set(
      (assignments.data ?? []).map((a) => a.shift_id as string),
    );
    const shift = chooseShift(
      (shifts.data ?? []) as Shift[],
      mine,
      role === "owner",
      now,
    );
    if (!shift)
      return { status: "no_shift", timeZone, isOwner: role === "owner" };
    const panel = await supabase.rpc("shift_start_panel", {
      p_shift_id: shift.id,
    });
    if (panel.error) return { status: "error" };
    const sections = (
      panel.data as {
        sections: { key: string; items?: unknown; handoff?: unknown }[];
      }
    ).sections;
    const section = (key: string) => sections.find((s) => s.key === key);
    const carriedOver = (section("carried_over")?.items ?? []) as PanelItem[];
    const handoff = (section("latest_handoff")?.handoff ??
      null) as Handoff | null;
    // The note, the signature and the added tasks, which the next caregiver always sees (R5.12).
    if (handoff) {
      const signoff = await supabase.rpc("handoff_signoff", {
        p_handoff_id: handoff.id,
      });
      if (signoff.error) return { status: "error" };
      handoff.signoff = signoff.data as Signoff;
    }
    const followUps = (section("follow_ups")?.items ?? []) as PanelItem[];
    const profileUpdates = (section("profile_updates")?.items ??
      []) as ProfileUpdate[];
    if (
      !(await addItemDetails(supabase, [...carriedOver, ...followUps], handoff))
    )
      return { status: "error" };
    const family = role === "owner" || role === "family_caregiver";
    const fromHandoff = profileUpdates
      .filter((p) => p.from_handoff)
      .map((p) => p.profile_field_id);
    const [noteTexts, proposed] = await Promise.all([
      fromHandoff.length
        ? supabase
            .from("profile_fields")
            .select("id, value_text")
            .in("id", fromHandoff)
        : Promise.resolve({ data: [], error: null }),
      family
        ? supabase
            .from("handoff_profile_notes")
            .select('id, group:"group", text, created_by, created_at')
            .eq("circle_id", circleId)
            .eq("status", "proposed")
            .order("created_at")
            .limit(20)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (noteTexts.error || proposed.error) return { status: "error" };
    const proposedNotes = (proposed.data ?? []) as ProposedNote[];
    const names = await namesFor(supabase, [
      ...proposedNotes.map((n) => n.created_by),
      ...carriedOver.map((c) => c.recorded_by ?? ""),
      handoff?.author_id ?? "",
      ...(handoff?.addenda ?? []).map((a) => a.author_id),
      ...followUps.map((f) => f.recorded_by ?? ""),
      ...profileUpdates.map((p) => p.updated_by),
    ]);
    if (!names) return { status: "error" };
    let readByMe = false;
    if (handoff) {
      const read = await supabase
        .from("handoff_reads")
        .select("handoff_id")
        .eq("handoff_id", handoff.id)
        .eq("user_id", userId)
        .maybeSingle();
      if (read.error) return { status: "error" };
      readByMe = Boolean(read.data);
    }
    return {
      status: "ok",
      userId,
      timeZone,
      shift,
      canStart:
        !shift.started_at &&
        (mine.has(shift.id) || role === "owner") &&
        Date.parse(shift.starts_at) - TWO_HOURS <= now,
      opensAt:
        !shift.started_at && Date.parse(shift.starts_at) - TWO_HOURS > now
          ? new Date(Date.parse(shift.starts_at) - TWO_HOURS).toISOString()
          : null,
      canWriteHandoff: mine.has(shift.id) || family,
      carriedOver,
      handoff,
      readByMe,
      followUps,
      profileUpdates,
      handoffNoteTexts: new Map(
        (noteTexts.data ?? []).map((r) => [
          r.id as string,
          (r.value_text as string | null) ?? "",
        ]),
      ),
      proposedNotes,
      names,
    };
  } catch {
    return { status: "error" };
  }
}
