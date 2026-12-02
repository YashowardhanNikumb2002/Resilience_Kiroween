/**
 * Pure rules for the Schedule tab (task 3.11, R19). No clock and no database: the caller passes
 * times as "HH:MM" in the care circle's time zone.
 */
export type PlanTaskForShift = {
  id: string;
  /** "HH:MM" or "HH:MM:SS", or null when the task has no time (every medication task, S-4). */
  due_time: string | null;
  time_group: "morning" | "afternoon" | "evening" | "named_shift";
};
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
/** The part of the day a shift starts in: morning before 12:00, afternoon before 17:00, else evening. */
export function partOfDay(start: string): "morning" | "afternoon" | "evening" {
  const m = minutes(start);
  return m < 12 * 60 ? "morning" : m < 17 * 60 ? "afternoon" : "evening";
}
/**
 * The part of the day a shift is in: the one its middle falls in, so 11:00 to 19:00 is the
 * afternoon, not the morning. A shift across midnight takes the part it starts in.
 */
export function shiftPart(
  start: string,
  end: string,
): "morning" | "afternoon" | "evening" {
  const s = minutes(start);
  const e = minutes(end);
  if (e <= s) return partOfDay(start);
  const mid = Math.floor((s + e) / 2);
  const hh = String(Math.floor(mid / 60)).padStart(2, "0");
  const mm = String(mid % 60).padStart(2, "0");
  return partOfDay(`${hh}:${mm}`);
}
/**
 * The tasks pre-selected for a new shift (R19.5, design "shift_tasks"): a task whose time falls in
 * the shift (start included, end not), and a task with no time whose part of the day is the
 * shift's (shiftPart). A shift that ends after midnight counts the times after its start and
 * before its end the next morning. The owner may change the selection.
 */
export function preselectTasks(
  tasks: readonly PlanTaskForShift[],
  start: string,
  end: string,
): string[] {
  const s = minutes(start);
  const e = minutes(end);
  const inShift = (t: number) => (e > s ? t >= s && t < e : t >= s || t < e);
  const part = shiftPart(start, end);
  return tasks
    .filter((t) =>
      t.due_time
        ? inShift(minutes(t.due_time.slice(0, 5)))
        : t.time_group === part,
    )
    .map((t) => t.id);
}
const DAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type AvailabilitySlot = { days: string[]; from: string; to: string };
/**
 * One line per slot, days in week order, for the owner while making a shift (R19.5, R15.9).
 * `dayNames` maps "mon" to a short label.
 */
export function availabilityLines(
  slots: readonly AvailabilitySlot[],
  dayNames: Record<string, string>,
): string[] {
  return slots.map((s) => {
    const days = DAY_ORDER.filter((d) => s.days.includes(d))
      .map((d) => dayNames[d] ?? d)
      .join(", ");
    return `${days}: ${s.from} to ${s.to}`;
  });
}
/** Seven calendar days from a "YYYY-MM-DD" date, as "YYYY-MM-DD". */
export function weekFrom(date: string): string[] {
  const [y, m, d] = date.split("-").map(Number);
  return Array.from({ length: 7 }, (_, i) =>
    new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10),
  );
}
/** The date `days` days from a "YYYY-MM-DD" date. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
