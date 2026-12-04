/**
 * Wording for the Schedule tab (task 3.11, R19). Approved by Nishita on the wording page of
 * 2026-11-29 (docs/decisions/wording-review-answers-2026-11-29.md, section 2) unless marked draft.
 */
export const SCHEDULE_LABELS = {
  title: "Schedule",
  yourShift: "Your shift",
  suggestButton: "Suggest a change",
  suggestHelp:
    "Your changes would be sent to the owner. Nothing changes until the owner approves it.",
  suggestSent: "Sent to the owner for approval.",
  // Nishita's grammar fix, 2026-11-30 (blockers pack 2).
  notMember:
    "You are not part of a care circle. Please reach out to the owner for access.",
  // Drafts (3.11), for Nishita.
  intro: "Shifts for the week, by day.",
  previousWeek: "Earlier week",
  nextWeek: "Later week",
  thisWeek: "This week",
  noShifts: "No shifts on this day.",
  openShift: (label: string) => `Open ${label}`,
  shiftTime: (from: string, to: string) => `${from} to ${to}`,
  tasksHeading: "Tasks on this shift",
  noTasks: "No tasks are picked for this shift yet.",
  tasksHidden:
    "Only the people on this shift see its tasks, unless the owner allows it.",
  addedFromHandoff: "Added at the last handoff",
  newShift: "Add a shift",
  editShift: "Edit this shift",
  backToSchedule: "Back to Schedule",
  date: "Date",
  start: "Start time",
  end: "End time",
  label: "Name of the shift (optional)",
  labelHelp: "For example: Morning, Day or Evening.",
  caregivers: "Who works this shift",
  availability: "Available",
  noAvailability: "Has not added availability yet.",
  limits: "Limits",
  tasks: "Tasks for this shift",
  tasksHelp:
    "Tasks with a time in this shift are picked for you. Change the picks if you need to.",
  noTime: "No set time",
  save: "Save shift",
  saving: "Saving…",
  saved: "Shift saved.",
  suggestionsHeading: "Suggestions from the care circle",
  noSuggestions: "No open suggestions.",
  suggestionFrom: (name: string, when: string) => `From ${name}, ${when}`,
  suggestionAbout: (what: string) => `About: ${what}`,
  closeSuggestion: "Mark as handled",
  suggestLabel: "Your note to the owner",
  suggestSend: "Send",
  suggestTooLong: "Keep the note to 500 characters.",
  someone: "Someone",
  notOwner: "Only the owner changes the schedule.",
  errors: {
    BAD_REQUEST: "Something was missing. Check the form and try again.",
    ACCESS_DENIED:
      "You don't have access to this. Ask the owner of your care circle.",
    VERSION_CONFLICT:
      "This shift was changed in another window. Reload the page to see the latest.",
    CAREGIVERS_INVALID: "Choose between one and ten people for the shift.",
    TIMES_INVALID:
      "Check the times. A shift ends after it starts and lasts at most 24 hours.",
    STARTER_KEPT: "The person who started this shift stays on it.",
    TOO_MANY_OPEN:
      "You have 20 notes waiting for the owner. Wait for the owner to read them.",
    SESSION_EXPIRED:
      "Your session ended. Sign in again. Your answers are kept.",
    SAVE_FAILED: "That did not save. Check your connection and try again.",
  },
  dayNames: {
    mon: "Mon",
    tue: "Tue",
    wed: "Wed",
    thu: "Thu",
    fri: "Fri",
    sat: "Sat",
    sun: "Sun",
  } as Record<string, string>,
} as const;
export type ScheduleErrorCode = keyof typeof SCHEDULE_LABELS.errors;
export const scheduleErrorText = (code: unknown): string =>
  typeof code === "string" && code in SCHEDULE_LABELS.errors
    ? SCHEDULE_LABELS.errors[code as ScheduleErrorCode]
    : SCHEDULE_LABELS.errors.SAVE_FAILED;
