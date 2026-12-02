import "server-only";
import { RECOMMENDATION_TIME_GROUPS } from "@/content/recommendation-labels";

/**
 * The schedule a person picks when a clinician-recommended item is confirmed (R13.4, G22).
 * Used by the decide route and by the add route when the owner adds and confirms in one step.
 * The database checks the same rules again.
 */
export type Schedule = {
  timeGroup: string | null;
  shiftLabel: string | null;
  dueTime: string | null;
  validFrom: string | null;
  validTo: string | null;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// Empty or missing becomes null. A value that is not text is undefined, which is refused.
const optionalText = (v: unknown): string | null | undefined =>
  v === undefined || v === null
    ? null
    : typeof v === "string"
      ? v.trim() === ""
        ? null
        : v.trim()
      : undefined;

/** Reads the schedule fields of a body. Null when any of them is malformed. */
export function parseSchedule(b: Record<string, unknown>): Schedule | null {
  const shiftLabel = optionalText(b.shiftLabel);
  const dueTime = optionalText(b.dueTime);
  const validFrom = optionalText(b.validFrom);
  const validTo = optionalText(b.validTo);
  const timeGroup = b.timeGroup ?? null;
  if (
    shiftLabel === undefined ||
    dueTime === undefined ||
    validFrom === undefined ||
    validTo === undefined ||
    (shiftLabel !== null && shiftLabel.length > 60) ||
    (dueTime !== null && !TIME.test(dueTime)) ||
    (validFrom !== null && !DATE.test(validFrom)) ||
    (validTo !== null && !DATE.test(validTo)) ||
    (timeGroup !== null &&
      !(RECOMMENDATION_TIME_GROUPS as readonly unknown[]).includes(timeGroup))
  ) {
    return null;
  }
  return {
    timeGroup: timeGroup as string | null,
    shiftLabel,
    dueTime,
    validFrom,
    validTo,
  };
}

/** The schedule arguments of the database decide function, for a confirmation. */
export function scheduleArgs(s: Schedule) {
  return {
    p_time_group: s.timeGroup,
    p_shift_label: s.shiftLabel,
    p_due_time: s.dueTime,
    p_valid_from: s.validFrom,
    p_valid_to: s.validTo,
  };
}
