import type { ComingDay } from "@/lib/shift-prep";
/**
 * Wording for time left, who is next and the preparation task on the shift screen (task 3.12, R16).
 * The time-left line and "No one is assigned next." were approved by Nishita on the wording page of
 * 2026-11-29 (section 2). The rest are drafts for her. The card speaks only of time left in this
 * shift and of time together (S-13).
 */
export const NEXT_LABELS = {
  timeLeft: (time: string, name: string) =>
    `${time} left in this shift. ${name} is next.`,
  timeLeftNoOne: (time: string) => `${time} left in this shift.`,
  noOneNext: "No one is assigned next.",
  // Drafts.
  duration: (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m} min`;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
  },
  prepTitle: "Prepare for the next caregiver",
  prepNow: "It is time to prepare for the next caregiver.",
  prepOnlyInApp: "Shown only while the app is open.",
  prepDone: "Done",
  prepNotNeeded: "Not needed today",
  prepPending: "Not done yet",
  prepStatusDone: "Marked done.",
  prepStatusNotNeeded: "Marked not needed today.",
  prepUndo: "Change",
  leadLabel: "Remind me before the end",
  leadOption: (minutes: number) => `${minutes} minutes before`,
  cardTitle: "Who is with me next",
  cardIntro: (name: string, relationship: string | null) =>
    relationship ? `${name}, your ${relationship.toLowerCase()}.` : `${name}.`,
  // Always with the day when it is not today (review on #140). Drafts.
  cardComing: (name: string, time: string, day: ComingDay) =>
    day.kind === "today"
      ? `${name} is coming at ${time}.`
      : day.kind === "tomorrow"
        ? `${name} is coming tomorrow at ${time}.`
        : `${name} is coming on ${day.kind === "weekday" ? day.weekday : day.date} at ${time}.`,
  lineLabel: "A friendly line to say (you can change it)",
  lineSave: "Save the line",
  saving: "Saving…",
  saved: "Saved.",
  saveError: "That did not save. Check your connection and try again.",
  conflict:
    "This was changed somewhere else. Reload the page to see the latest.",
} as const;
