import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CircleRole } from "@/content/standard-texts";
import {
  addDays,
  preselectTasks,
  type AvailabilitySlot,
  type PlanTaskForShift,
} from "@/lib/schedule";
import { loadMyCircle } from "./my-circle";
import { zonedTime } from "./zoned-time";
/**
 * Data for the Schedule tab (task 3.11, R19). Every read runs as the caller, so row-level security
 * decides what comes back: every member reads every shift as a time block, and a shift's tasks only
 * when they are on it, are the owner, or were allowed by the owner (can_read_shift_tasks). This
 * module only shapes the rows; whether a block opens is decided from the same rule, and the detail
 * page reads the tasks again under row-level security.
 */
export type ScheduleShift = {
  id: string;
  date: string;
  startsAt: string;
  endsAt: string;
  /** "HH:MM" in the circle's time zone. */
  start: string;
  end: string;
  label: string | null;
  version: number;
  startedAt: string | null;
  caregiverIds: string[];
  mine: boolean;
  canOpen: boolean;
};
export type Person = { id: string; name: string };
export type ScheduleWeek =
  | { status: "signed_out" }
  | { status: "not_member" }
  | { status: "error" }
  | {
      status: "ok";
      circleId: string;
      userId: string;
      role: CircleRole;
      timeZone: string;
      today: string;
      from: string;
      days: string[];
      shifts: ScheduleShift[];
      people: Person[];
      suggestions: Suggestion[];
    };
export type Suggestion = {
  id: string;
  shiftId: string | null;
  taskDefinitionId: string | null;
  taskName: string | null;
  text: string;
  authorId: string;
  createdAt: string;
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Today's date in a time zone, as "YYYY-MM-DD". */
export const todayIn = (timeZone: string, now = Date.now()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now));

async function names(
  supabase: SupabaseClient,
  ids: string[],
): Promise<Person[] | null> {
  const unique = [...new Set(ids.filter(Boolean))];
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

async function context() {
  const me = await loadMyCircle();
  if (me.status !== "ok") return me;
  const [circle, own] = await Promise.all([
    me.supabase
      .from("care_circles")
      .select("time_zone")
      .eq("id", me.circleId)
      .maybeSingle(),
    me.supabase
      .from("memberships")
      .select("can_see_other_shifts")
      .eq("circle_id", me.circleId)
      .eq("user_id", me.userId)
      .is("removed_at", null)
      .maybeSingle(),
  ]);
  if (circle.error || own.error) return { status: "error" as const };
  return {
    ...me,
    timeZone: (circle.data?.time_zone as string | undefined) ?? "UTC",
    seesOtherShifts: own.data?.can_see_other_shifts === true,
  };
}

type ShiftRow = {
  id: string;
  shift_date: string;
  starts_at: string;
  ends_at: string;
  label: string | null;
  version: number;
  started_at: string | null;
  shift_assignments: { user_id: string }[];
};
const SHIFT_SELECT =
  "id, shift_date, starts_at, ends_at, label, version, started_at, shift_assignments(user_id)";
function shape(
  r: ShiftRow,
  userId: string,
  owner: boolean,
  seesOther: boolean,
  timeZone: string,
): ScheduleShift {
  const ids = (r.shift_assignments ?? []).map((a) => a.user_id);
  const mine = ids.includes(userId);
  return {
    id: r.id,
    date: r.shift_date,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    start: zonedTime(r.starts_at, timeZone),
    end: zonedTime(r.ends_at, timeZone),
    label: r.label,
    version: r.version,
    startedAt: r.started_at,
    caregiverIds: ids,
    mine,
    // The same rule as can_read_shift_tasks() in the database (R19.3).
    canOpen: owner || mine || seesOther,
  };
}

/** The week from `fromParam` (a date), or from today in the circle's time zone. */
export async function loadScheduleWeek(
  fromParam: string | null,
  now = Date.now(),
): Promise<ScheduleWeek> {
  const c = await context();
  if (c.status === "signed_out") return { status: "signed_out" };
  if (c.status === "not_member") return { status: "not_member" };
  if (c.status !== "ok") return { status: "error" };
  const { supabase, circleId, userId, role, timeZone, seesOtherShifts } = c;
  try {
    const today = todayIn(timeZone, now);
    const from = fromParam && DATE.test(fromParam) ? fromParam : today;
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
    const owner = role === "owner";
    const [shifts, suggestions] = await Promise.all([
      supabase
        .from("shifts")
        .select(SHIFT_SELECT)
        .eq("circle_id", circleId)
        .gte("shift_date", days[0])
        .lte("shift_date", days[6])
        .order("starts_at")
        .limit(200),
      owner
        ? supabase
            .from("schedule_suggestions")
            .select(
              "id, shift_id, task_definition_id, text, created_by, created_at, task_definitions(name)",
            )
            .eq("circle_id", circleId)
            .is("closed_at", null)
            .order("created_at")
            .limit(50)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (shifts.error || suggestions.error) return { status: "error" };
    const rows = (shifts.data ?? []) as unknown as ShiftRow[];
    const shaped = rows.map((r) =>
      shape(r, userId, owner, seesOtherShifts, timeZone),
    );
    const open = (suggestions.data ?? []).map((s) => ({
      id: s.id as string,
      shiftId: (s.shift_id as string | null) ?? null,
      taskDefinitionId: (s.task_definition_id as string | null) ?? null,
      taskName:
        (s.task_definitions as unknown as { name: string } | null)?.name ??
        null,
      text: s.text as string,
      authorId: s.created_by as string,
      createdAt: s.created_at as string,
    }));
    const people = await names(supabase, [
      ...shaped.flatMap((s) => s.caregiverIds),
      ...open.map((s) => s.authorId),
    ]);
    if (!people) return { status: "error" };
    return {
      status: "ok",
      circleId,
      userId,
      role,
      timeZone,
      today,
      from,
      days,
      shifts: shaped,
      people,
      suggestions: open,
    };
  } catch {
    return { status: "error" };
  }
}

export type ShiftTask = {
  id: string;
  name: string;
  isMedication: boolean;
  dueTime: string | null;
  addedFromHandoff: boolean;
};
export type PlanTask = PlanTaskForShift & {
  name: string;
  is_medication_related: boolean;
};
export type MemberForShift = {
  id: string;
  name: string;
  role: string;
  slots: AvailabilitySlot[];
  limits: string | null;
};
export type ShiftDetail =
  | { status: "signed_out" }
  | { status: "not_member" }
  | { status: "error" }
  | { status: "not_found" }
  | {
      status: "ok";
      circleId: string;
      userId: string;
      role: CircleRole;
      timeZone: string;
      /** null for a new shift (owner only). */
      shift: ScheduleShift | null;
      people: Person[];
      /** The shift's tasks, when this person may read them. */
      tasks: ShiftTask[] | null;
      /** For the owner's editor: the plan, the members with availability, the pre-selection. */
      editor: {
        plan: PlanTask[];
        members: MemberForShift[];
        selected: string[];
      } | null;
    };

/** One shift for its page, or a new one for the owner (`shiftId` null). */
export async function loadShiftDetail(
  shiftId: string | null,
  newDate: string | null,
): Promise<ShiftDetail> {
  const c = await context();
  if (c.status === "signed_out") return { status: "signed_out" };
  if (c.status === "not_member") return { status: "not_member" };
  if (c.status !== "ok") return { status: "error" };
  const { supabase, circleId, userId, role, timeZone, seesOtherShifts } = c;
  const owner = role === "owner";
  try {
    let shift: ScheduleShift | null = null;
    if (shiftId) {
      const one = await supabase
        .from("shifts")
        .select(SHIFT_SELECT)
        .eq("circle_id", circleId)
        .eq("id", shiftId)
        .maybeSingle();
      if (one.error) return { status: "error" };
      if (!one.data) return { status: "not_found" };
      shift = shape(
        one.data as unknown as ShiftRow,
        userId,
        owner,
        seesOtherShifts,
        timeZone,
      );
    } else if (!owner) return { status: "not_found" };

    let tasks: ShiftTask[] | null = null;
    if (shift?.canOpen) {
      const t = await supabase
        .from("shift_tasks")
        .select(
          "task_definition_id, added_from_handoff_id, task_definitions(name, is_medication_related, due_time, sort_order)",
        )
        .eq("shift_id", shift.id);
      if (t.error) return { status: "error" };
      tasks = (t.data ?? [])
        .map((r) => {
          const d = r.task_definitions as unknown as {
            name: string;
            is_medication_related: boolean;
            due_time: string | null;
            sort_order: number;
          } | null;
          return {
            id: r.task_definition_id as string,
            name: d?.name ?? "",
            isMedication: d?.is_medication_related === true,
            // A medication task never shows a time (S-4).
            dueTime:
              d?.is_medication_related || !d?.due_time
                ? null
                : d.due_time.slice(0, 5),
            addedFromHandoff: Boolean(r.added_from_handoff_id),
            sort: d?.sort_order ?? 0,
          };
        })
        .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
        .map((t) => ({
          id: t.id,
          name: t.name,
          isMedication: t.isMedication,
          dueTime: t.dueTime,
          addedFromHandoff: t.addedFromHandoff,
        }));
    }

    let editor: Extract<ShiftDetail, { status: "ok" }>["editor"] = null;
    if (owner) {
      const [plan, members, availability] = await Promise.all([
        supabase
          .from("task_definitions")
          .select(
            "id, name, due_time, time_group, is_medication_related, sort_order, routine_templates!inner(is_active)",
          )
          .eq("circle_id", circleId)
          .eq("is_active", true)
          .eq("routine_templates.is_active", true)
          .order("sort_order"),
        supabase
          .from("memberships")
          .select("user_id, role")
          .eq("circle_id", circleId)
          .is("removed_at", null),
        supabase
          .from("caregiver_availability")
          .select("member_id, days_and_hours, limits")
          .eq("circle_id", circleId),
      ]);
      if (plan.error || members.error || availability.error)
        return { status: "error" };
      const planTasks = (plan.data ?? []).map((p) => ({
        id: p.id as string,
        name: p.name as string,
        due_time: p.is_medication_related
          ? null
          : ((p.due_time as string | null) ?? null),
        time_group: p.time_group as PlanTask["time_group"],
        is_medication_related: p.is_medication_related === true,
      }));
      const memberNames = await names(
        supabase,
        (members.data ?? []).map((m) => m.user_id as string),
      );
      if (!memberNames) return { status: "error" };
      const byId = new Map(memberNames.map((p) => [p.id, p.name]));
      const avail = new Map(
        (availability.data ?? []).map((a) => [a.member_id as string, a]),
      );
      editor = {
        plan: planTasks,
        members: (members.data ?? []).map((m) => {
          const a = avail.get(m.user_id as string);
          return {
            id: m.user_id as string,
            name: byId.get(m.user_id as string) ?? "",
            role: m.role as string,
            slots: ((a?.days_and_hours as AvailabilitySlot[] | null) ??
              []) as AvailabilitySlot[],
            limits: (a?.limits as string | null) ?? null,
          };
        }),
        // An existing shift keeps its picks; a new one starts from the times (R19.5).
        selected: shift
          ? (tasks ?? []).map((t) => t.id)
          : preselectTasks(planTasks, "11:00", "19:00"),
      };
      if (!shift && newDate && !DATE.test(newDate)) return { status: "error" };
    }
    const people = await names(supabase, shift?.caregiverIds ?? []);
    if (!people) return { status: "error" };
    return {
      status: "ok",
      circleId,
      userId,
      role,
      timeZone,
      shift,
      people,
      tasks,
      editor,
    };
  } catch {
    return { status: "error" };
  }
}
