/**
 * The setup reminders on Today, in the order they show (task 2.9; Suchith, 2026-12-01; Nishita has
 * not approved the order yet). Both sit above the day's summary and below the shift start
 * section. "Finish setting up" (step 2 of the intake still open, owner only) comes first, then
 * "Add your availability" (until it is saved). Reminders only: they never block anything.
 */
export type TodayReminder = "finishSetup" | "availability";

export function todayReminders({
  stepTwoOpen,
  needsAvailability,
}: {
  /** Step 1 of the intake is sent and step 2 is not (owner only; null when unknown). */
  stepTwoOpen: boolean;
  needsAvailability: boolean;
}): TodayReminder[] {
  const out: TodayReminder[] = [];
  if (stepTwoOpen) out.push("finishSetup");
  if (needsAvailability) out.push("availability");
  return out;
}
