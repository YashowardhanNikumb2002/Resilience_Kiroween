import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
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
  author_id: string;
  submitted_at: string | null;
  view: string;
  next_shift_priorities: string | null;
  exceptions?: string | null;
  completed_care?: string | null;
  observation_highlights?: string | null;
  incidents_response?: string | null;
  hidden_sections?: string[] | null;
  observations?: {
    observed_at: string;
    tag_keys: string[];
    behavior: string;
    needs_finishing: boolean;
    escalation_shown: boolean;
  }[];
  addenda?: { author_id: string; created_at: string; text: string }[];
  read_by?: { user_id: string; read_at: string }[] | null;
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
  | { status: "no_shift"; timeZone: string }
  | {
      status: "ok";
      userId: string;
      timeZone: string;
      shift: Shift;
      canStart: boolean;
      carriedOver: PanelItem[];
      handoff: Handoff | null;
      /** True when the caller has marked the shown handoff read (each person reads their own). */
      readByMe: boolean;
      followUps: PanelItem[];
      profileUpdates: ProfileUpdate[];
      names: Map<string, string>;
    };

const TWO_HOURS = 2 * 60 * 60 * 1000;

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
    if (!shift) return { status: "no_shift", timeZone };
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
    const followUps = (section("follow_ups")?.items ?? []) as PanelItem[];
    const profileUpdates = (section("profile_updates")?.items ??
      []) as ProfileUpdate[];
    const names = await namesFor(supabase, [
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
      canStart: !shift.started_at && (mine.has(shift.id) || role === "owner"),
      carriedOver,
      handoff,
      readByMe,
      followUps,
      profileUpdates,
      names,
    };
  } catch {
    return { status: "error" };
  }
}
