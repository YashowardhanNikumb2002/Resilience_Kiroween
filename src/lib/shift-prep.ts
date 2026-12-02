/**
 * The time rules for the shift screen (task 3.12, R16.2 and R16.7, Property 26 "Z").
 *
 * Plain functions with no clock of their own: the caller passes `now`, so a test can fix the time.
 * Times are instants (milliseconds since the epoch, or Date), so the circle's time zone and shifts
 * that cross midnight need no special case here. Only the display uses the time zone.
 *
 * The reminder works only while the app is open. Nothing here sends a notification.
 */
export type ShiftPrepStatus = "pending" | "done" | "not_needed";
type Instant = Date | number;
const ms = (t: Instant) => (typeof t === "number" ? t : t.getTime());
const MINUTE = 60_000;
/** The lead time the database accepts (shift_prep_tasks.lead_minutes). */
export const LEAD_MINUTES_MIN = 1;
export const LEAD_MINUTES_MAX = 60;
export const LEAD_MINUTES_DEFAULT = 10;
/**
 * True from `lead_minutes` before the shift ends until it ends: ends_at - lead <= now < ends_at.
 * Used to highlight the time-left line (R16.7). Any invalid input gives false.
 */
export function inLeadWindow(
  now: Instant,
  endsAt: Instant,
  leadMinutes: number,
): boolean {
  const n = ms(now);
  const e = ms(endsAt);
  if (
    !Number.isFinite(n) ||
    !Number.isFinite(e) ||
    !Number.isFinite(leadMinutes)
  ) {
    return false;
  }
  return e - leadMinutes * MINUTE <= n && n < e;
}
/**
 * Property 26: the "Prepare for the next caregiver" reminder shows exactly when the task is
 * pending and the time is inside the lead window. Done or "not needed today" hides it. A pending
 * task never blocks the handoff, so nothing here is read by the submit step.
 */
export function prepReminderVisible(input: {
  now: Instant;
  endsAt: Instant;
  leadMinutes: number;
  status: ShiftPrepStatus;
}): boolean {
  return (
    input.status === "pending" &&
    inLeadWindow(input.now, input.endsAt, input.leadMinutes)
  );
}
/**
 * Whole minutes left in this shift, rounded up so the last partial minute reads "1". Null once the
 * shift has ended or when a time is invalid. The wording speaks only of time left in this shift
 * (S-13); it lives in the labels, not here.
 */
export function minutesLeftInShift(
  now: Instant,
  endsAt: Instant,
): number | null {
  const n = ms(now);
  const e = ms(endsAt);
  if (!Number.isFinite(n) || !Number.isFinite(e) || n >= e) return null;
  return Math.ceil((e - n) / MINUTE);
}
