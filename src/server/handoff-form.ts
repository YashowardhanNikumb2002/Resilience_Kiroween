import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CircleRole } from "@/content/standard-texts";
import type {
  CarryChoice,
  DraftRef,
  Person,
  SignoffValues,
  Signoff,
  HandoffPrep,
  SummaryMoment,
  SummaryTask,
} from "@/components/shift/handoffTypes";
import { loadMyCircle } from "./my-circle";
import type { Handoff, Shift } from "./shift-start";

/**
 * Data for the end-of-shift handoff screen (tasks 3.7 and 3.10, OD-44, R5.4 to R5.8, R5.11 to
 * R5.14). Every read runs as the caller. The summary comes from handoff_summary(), which only
 * someone who may write the shift's handoff can read. The caller sees their own draft (only the
 * author reads a draft), or the shift's submitted handoff when they may read it. The submitted one
 * is found through submitted_handoff_of_shift(), not the table, so the owner's access switches
 * (task 1.14) cannot hide it and show a second draft form (review on #83).
 *
 * Which shift: the `shift` in the address when given, else the caller's latest shift that opened
 * (two hours before it starts) and ended less than 12 hours ago. An owner or family caregiver who
 * is on no such shift gets the circle's latest one.
 */
export type { Person };
export type HandoffForm =
  | { status: "signed_out" }
  | { status: "not_member" }
  | { status: "error" }
  | { status: "no_shift" }
  | {
      status: "draft";
      timeZone: string;
      shift: Shift;
      userId: string;
      /** Names of everyone the summary mentions. */
      people: Person[];
      draft: DraftRef | null;
      values: SignoffValues;
      tasks: SummaryTask[];
      moments: SummaryMoment[];
      prep: HandoffPrep | null;
      next: { caregiverId: string | null; startsAt: string } | null;
    }
  | {
      status: "submitted";
      timeZone: string;
      shift: Shift;
      userId: string;
      role: CircleRole;
      handoff: Handoff;
      names: Map<string, string>;
      mine: boolean;
      canAddendum: boolean;
      /** The caller's own unsubmitted draft for this shift, as addendum text (review on #54). */
      leftoverDraft: string | null;
    };

const TWO_HOURS = 2 * 60 * 60 * 1000;
const TWELVE_HOURS = 12 * 60 * 60 * 1000;
const SHIFT_COLUMNS = "id, shift_date, starts_at, ends_at, label, started_at";

/** The latest shift open for a handoff now: the caller's own first, then any for owner or family. */
export function chooseHandoffShift(
  shifts: Shift[],
  mine: Set<string>,
  canUseAny: boolean,
  now: number,
): Shift | null {
  const open = shifts
    .filter(
      (s) =>
        Date.parse(s.starts_at) - TWO_HOURS <= now &&
        Date.parse(s.ends_at) + TWELVE_HOURS > now,
    )
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
  return (
    open.find((s) => mine.has(s.id)) ?? (canUseAny ? (open[0] ?? null) : null)
  );
}

type Summary = {
  caregiver_ids: string[];
  next: {
    shift_id: string;
    starts_at: string;
    caregiver_id: string | null;
  } | null;
  tasks: SummaryTask[];
  moments: SummaryMoment[];
  prep: HandoffPrep | null;
};
/** The saved choices, with the pre-selected one for any unfinished task not chosen yet (R5.8). */
export function choicesWithDefaults(
  tasks: SummaryTask[],
  saved: Record<string, unknown> | null | undefined,
): Record<string, CarryChoice> {
  const out: Record<string, CarryChoice> = {};
  for (const t of tasks) {
    if (!t.unfinished) continue;
    const s = saved?.[t.task_definition_id];
    out[t.task_definition_id] =
      s === "add" || s === "dont_add" ? s : (t.default_choice ?? "dont_add");
  }
  return out;
}
/** A leftover draft's text as one addendum (the old sections, or the OD-44 note). */
function draftAsAddendum(h: Record<string, unknown>): string {
  return [
    "note",
    "completed_care",
    "exceptions",
    "observation_highlights",
    "incidents_response",
    "next_shift_priorities",
  ]
    .map((c) => (typeof h[c] === "string" ? (h[c] as string).trim() : ""))
    .filter(Boolean)
    .join("\n\n");
}
async function namesFor(
  supabase: SupabaseClient,
  ids: (string | null | undefined)[],
): Promise<Person[] | null> {
  const unique = [...new Set(ids.filter((v): v is string => Boolean(v)))];
  if (unique.length === 0) return [];
  const { data, error } = await supabase
    .from("user_profiles")
    .select("id, display_name")
    .in("id", unique);
  if (error) return null;
  return (data ?? []).map((r) => ({
    id: r.id as string,
    name: r.display_name as string,
  }));
}

export async function loadHandoffForm(
  shiftParam: string | null,
  now = Date.now(),
): Promise<HandoffForm> {
  const me = await loadMyCircle();
  if (me.status === "signed_out") return { status: "signed_out" };
  if (me.status === "not_member") return { status: "not_member" };
  if (me.status !== "ok") return { status: "error" };
  const { supabase, circleId, userId, role } = me;
  try {
    const circle = await supabase
      .from("care_circles")
      .select("time_zone")
      .eq("id", circleId)
      .maybeSingle();
    if (circle.error) return { status: "error" };
    const timeZone = (circle.data?.time_zone as string | undefined) ?? "UTC";

    let shift: Shift | null = null;
    if (shiftParam) {
      const one = await supabase
        .from("shifts")
        .select(SHIFT_COLUMNS)
        .eq("circle_id", circleId)
        .eq("id", shiftParam)
        .maybeSingle();
      if (one.error) return { status: "error" };
      shift = (one.data as Shift | null) ?? null;
    } else {
      const [shifts, assignments] = await Promise.all([
        supabase
          .from("shifts")
          .select(SHIFT_COLUMNS)
          .eq("circle_id", circleId)
          .gt("ends_at", new Date(now - TWELVE_HOURS).toISOString())
          .lte("starts_at", new Date(now + TWO_HOURS).toISOString())
          .order("starts_at", { ascending: false })
          .limit(20),
        supabase
          .from("shift_assignments")
          .select("shift_id")
          .eq("circle_id", circleId)
          .eq("user_id", userId),
      ]);
      if (shifts.error || assignments.error) return { status: "error" };
      shift = chooseHandoffShift(
        (shifts.data ?? []) as Shift[],
        new Set((assignments.data ?? []).map((a) => a.shift_id as string)),
        role === "owner" || role === "family_caregiver",
        now,
      );
    }
    if (!shift) return { status: "no_shift" };

    // The shift's submitted handoff, through a function (see the header), and the caller's own
    // drafts, which row-level security always returns to their author.
    const [sub, drafts] = await Promise.all([
      supabase.rpc("submitted_handoff_of_shift", { p_shift_id: shift.id }),
      supabase
        .from("handoffs")
        .select(
          "id, client_id, status, version, created_by, note, carry_choices, completed_care, exceptions, observation_highlights, incidents_response, next_shift_priorities",
        )
        .eq("shift_id", shift.id)
        .eq("created_by", userId)
        .eq("status", "draft")
        .order("updated_at", { ascending: false })
        .limit(5),
    ]);
    if (sub.error || drafts.error) return { status: "error" };
    const draftRow = (drafts.data ?? [])[0] as
      Record<string, unknown> | undefined;
    const submittedId = (sub.data as string | null) ?? null;
    if (submittedId) {
      const [read, signoff] = await Promise.all([
        supabase.rpc("read_handoff", { p_handoff_id: submittedId }),
        supabase.rpc("handoff_signoff", { p_handoff_id: submittedId }),
      ]);
      if (read.error || signoff.error) return { status: "error" };
      const handoff = {
        ...(read.data as Handoff),
        signoff: signoff.data as Signoff,
      };
      const names = await namesFor(supabase, [
        handoff.author_id,
        ...(handoff.addenda ?? []).map((a) => a.author_id),
      ]);
      if (!names) return { status: "error" };
      const mine = handoff.author_id === userId;
      return {
        status: "submitted",
        timeZone,
        shift,
        userId,
        role,
        handoff,
        names: new Map(names.map((p) => [p.id, p.name])),
        mine,
        canAddendum: mine || role === "owner" || role === "family_caregiver",
        // A draft cannot be deleted, so it is not offered again once this person has added a
        // note to the handoff.
        leftoverDraft:
          draftRow &&
          !(handoff.addenda ?? []).some((a) => a.author_id === userId)
            ? draftAsAddendum(draftRow) || null
            : null,
      };
    }

    const sum = await supabase.rpc("handoff_summary", { p_shift_id: shift.id });
    if (sum.error) return { status: "error" };
    const summary = sum.data as Summary;
    const people = await namesFor(supabase, [
      userId,
      ...summary.caregiver_ids,
      summary.next?.caregiver_id,
      ...summary.tasks.map((t) => t.recorded_by),
      ...summary.moments.map((m) => m.recorded_by),
    ]);
    if (!people) return { status: "error" };
    return {
      status: "draft",
      timeZone,
      shift,
      userId,
      people,
      draft: draftRow
        ? {
            id: draftRow.id as string,
            clientId: draftRow.client_id as string,
            version: draftRow.version as number,
          }
        : null,
      values: {
        note: (draftRow?.note as string | null) ?? "",
        choices: choicesWithDefaults(
          summary.tasks,
          draftRow?.carry_choices as Record<string, unknown> | undefined,
        ),
      },
      tasks: summary.tasks,
      moments: summary.moments,
      prep: summary.prep ?? null,
      next: summary.next
        ? {
            caregiverId: summary.next.caregiver_id,
            startsAt: summary.next.starts_at,
          }
        : null,
    };
  } catch {
    return { status: "error" };
  }
}
