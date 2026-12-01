import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CircleRole } from "@/content/standard-texts";
import { HANDOFF_LABELS } from "@/content/shift-labels";
import { LABELS } from "@/content/standard-texts";
import type {
  DraftRef,
  HandoffValues,
  Person,
} from "@/components/shift/handoffTypes";
import { loadMyCircle } from "./my-circle";
import type { Handoff, Shift } from "./shift-start";
import { zonedTime } from "./zoned-time";

/**
 * Data for the end-of-shift handoff screen (task 3.7, R5.4 to R5.6, R5.11, R5.13, R5.14). Every
 * read runs as the caller, so row-level security and read_handoff() decide what comes back. The
 * caller sees their own draft (only the author reads a draft), or the shift's submitted handoff
 * when they may read it.
 *
 * Which shift: the `shift` in the address when given, else the caller's latest shift that opened
 * (two hours before it starts) and ended less than 12 hours ago. An owner or family caregiver who
 * is on no such shift gets the circle's latest one.
 */
export type { HandoffValues, Person };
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
      people: Person[];
      draft: DraftRef | null;
      values: HandoffValues;
      toFinish: number;
      helperSections: string[];
      /** A listed task is medication-related, so the form shows the care-plan line (S-4). */
      medicationInExceptions: boolean;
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

const label = (map: Record<string, string>, key: string | null | undefined) =>
  key ? (map[key] ?? key) : "";

type Prefill = {
  coverage: {
    caregiver_id: string;
    date: string;
    start: string;
    end: string;
    next_caregiver_id: string | null;
  };
  completed: { task_name: string; support_level: string | null }[];
  exceptions: {
    task_name: string;
    status: string;
    not_done_choices: string[] | null;
    is_medication_related?: boolean;
  }[];
  to_finish: unknown[];
  helper_sections: string[];
};

/** Draft text from the shift's records (R5.4). Plain lines the caregiver can edit. */
export function prefillText(p: Prefill): {
  completedCare: string;
  exceptions: string;
} {
  const support = LABELS.supportLevel as Record<string, string>;
  const status = LABELS.taskStatus as Record<string, string>;
  const reasons = LABELS.notDoneChoice as Record<string, string>;
  return {
    completedCare: p.completed
      .map((c) =>
        c.support_level
          ? `${c.task_name}: ${label(support, c.support_level)}`
          : c.task_name,
      )
      .join("\n"),
    exceptions: p.exceptions
      .map((e) => {
        const why = (e.not_done_choices ?? []).map((r) => label(reasons, r));
        return `${e.task_name}: ${label(status, e.status)}${why.length ? ` (${why.join(", ")})` : ""}`;
      })
      .join("\n"),
  };
}

/** A draft's text as one addendum, each part under its heading, within the addendum limit. */
function draftAsAddendum(h: Record<string, unknown>): string {
  return (
    [
      ["completed_care", "completed_care"],
      ["exceptions", "exceptions"],
      ["observation_highlights", "observation_highlights"],
      ["incidents_response", "incidents_response"],
      ["next_shift_priorities", "next_shift_priorities"],
    ] as const
  )
    .map(([column, section]) => {
      const text =
        typeof h[column] === "string" ? (h[column] as string).trim() : "";
      return text ? `${HANDOFF_LABELS.sections[section].label}:\n${text}` : "";
    })
    .filter(Boolean)
    .join("\n\n");
}

async function peopleOf(
  supabase: SupabaseClient,
  circleId: string,
  userId: string,
  extra: (string | null)[],
): Promise<Person[] | null> {
  // Owners and family caregivers read every membership; a helper reads their own. People on
  // shifts are readable by every member, so a helper can still name who works next.
  const [members, assigned] = await Promise.all([
    supabase
      .from("memberships")
      .select("user_id")
      .eq("circle_id", circleId)
      .is("removed_at", null),
    supabase
      .from("shift_assignments")
      .select("user_id")
      .eq("circle_id", circleId)
      .limit(200),
  ]);
  if (members.error || assigned.error) return null;
  const ids = [
    ...new Set(
      [
        userId,
        ...(members.data ?? []).map((m) => m.user_id as string),
        ...(assigned.data ?? []).map((a) => a.user_id as string),
        ...extra,
      ].filter((v): v is string => Boolean(v)),
    ),
  ];
  const names = await supabase
    .from("user_profiles")
    .select("id, display_name")
    .in("id", ids);
  if (names.error) return null;
  const byId = new Map(
    (names.data ?? []).map((r) => [r.id as string, r.display_name as string]),
  );
  return ids
    .filter((id) => byId.has(id))
    .map((id) => ({ id, name: byId.get(id) as string }))
    .sort((a, b) =>
      a.id === userId ? -1 : b.id === userId ? 1 : a.name.localeCompare(b.name),
    );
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

    // Row-level security returns the caller's own handoffs, and every submitted one to owners and
    // family caregivers. A shift has at most one submitted handoff.
    const handoffs = await supabase
      .from("handoffs")
      .select(
        "id, client_id, status, version, created_by, coverage_caregiver_id, coverage_date, coverage_start, coverage_end, next_caregiver_id, completed_care, exceptions, observation_highlights, incidents_response, next_shift_priorities",
      )
      .eq("shift_id", shift.id)
      .order("updated_at", { ascending: false })
      .limit(20);
    if (handoffs.error) return { status: "error" };
    const rows = handoffs.data ?? [];
    const submitted = rows.find((h) => h.status === "submitted");
    if (submitted) {
      const read = await supabase.rpc("read_handoff", {
        p_handoff_id: submitted.id,
      });
      if (read.error) return { status: "error" };
      const handoff = read.data as Handoff;
      const ids = [
        handoff.author_id,
        ...(handoff.addenda ?? []).map((a) => a.author_id),
      ];
      const names = await supabase
        .from("user_profiles")
        .select("id, display_name")
        .in("id", [...new Set(ids)]);
      if (names.error) return { status: "error" };
      const mine = submitted.created_by === userId;
      const leftover = rows.find(
        (h) => h.status === "draft" && h.created_by === userId,
      );
      return {
        status: "submitted",
        timeZone,
        shift,
        userId,
        role,
        handoff,
        names: new Map(
          (names.data ?? []).map((r) => [
            r.id as string,
            r.display_name as string,
          ]),
        ),
        mine,
        canAddendum: mine || role === "owner" || role === "family_caregiver",
        // A draft cannot be deleted (no database change in 3.7), so it is not offered again once
        // this person has added a note to the handoff.
        leftoverDraft:
          leftover &&
          !(handoff.addenda ?? []).some((a) => a.author_id === userId)
            ? draftAsAddendum(leftover) || null
            : null,
      };
    }

    const draft = rows.find(
      (h) => h.status === "draft" && h.created_by === userId,
    );
    const pre = await supabase.rpc("handoff_prefill", { p_shift_id: shift.id });
    if (pre.error) return { status: "error" };
    const prefill = pre.data as Prefill;
    const people = await peopleOf(supabase, circleId, userId, [
      prefill.coverage.next_caregiver_id,
      (draft?.coverage_caregiver_id as string | null) ?? null,
      (draft?.next_caregiver_id as string | null) ?? null,
    ]);
    if (!people) return { status: "error" };
    const text = prefillText(prefill);
    const values: HandoffValues = draft
      ? {
          coverageCaregiverId: (draft.coverage_caregiver_id as string) ?? "",
          coverageDate: (draft.coverage_date as string) ?? "",
          coverageStart: draft.coverage_start
            ? zonedTime(draft.coverage_start as string, timeZone)
            : "",
          coverageEnd: draft.coverage_end
            ? zonedTime(draft.coverage_end as string, timeZone)
            : "",
          nextCaregiverId: (draft.next_caregiver_id as string) ?? "",
          completedCare: (draft.completed_care as string) ?? "",
          exceptions: (draft.exceptions as string) ?? "",
          observationHighlights: (draft.observation_highlights as string) ?? "",
          incidentsResponse: (draft.incidents_response as string) ?? "",
          nextShiftPriorities: (draft.next_shift_priorities as string) ?? "",
        }
      : {
          coverageCaregiverId: userId,
          coverageDate: shift.shift_date,
          coverageStart: zonedTime(shift.starts_at, timeZone),
          coverageEnd: zonedTime(shift.ends_at, timeZone),
          nextCaregiverId: prefill.coverage.next_caregiver_id ?? "",
          completedCare: text.completedCare,
          exceptions: text.exceptions,
          observationHighlights: "",
          incidentsResponse: "",
          nextShiftPriorities: "",
        };
    return {
      status: "draft",
      timeZone,
      shift,
      userId,
      people,
      draft: draft
        ? {
            id: draft.id as string,
            clientId: draft.client_id as string,
            version: draft.version as number,
          }
        : null,
      values,
      toFinish: prefill.to_finish.length,
      helperSections: prefill.helper_sections,
      medicationInExceptions: prefill.exceptions.some(
        (e) => e.is_medication_related === true,
      ),
    };
  } catch {
    return { status: "error" };
  }
}
