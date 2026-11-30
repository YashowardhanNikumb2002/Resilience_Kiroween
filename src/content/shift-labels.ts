/**
 * Wording for the shift start screen (task 3.6). Drafts: Nishita approves the final text. The
 * approved standard texts (the carried-over heading, the mark-read button and the medication line)
 * come from standard-texts.ts and are not repeated here.
 */
export const SHIFT_LABELS = {
  title: "Start of shift",
  noShift:
    "No shift is planned for you right now. The owner of your care circle plans the shifts.",
  noShiftOwner: "No shift is planned right now.",
  opensAt: (time: string) => `You can start this shift from ${time}.`,
  recordedBy: (name: string, when: string) => `Recorded by ${name}, ${when}`,
  // Nishita, 2026-11-29: name the person the item is carried over from, when it is known.
  carriedOn: (when: string, from?: string) =>
    from ? `Carried over from ${from}, ${when}` : `Carried over ${when}`,
  errorTitle: "The shift did not load",
  errorBody: "Check your connection and try again.",
  tryAgain: "Refresh page and try again.",
  notMemberTitle:
    "You are not a part of care circle. Please reach out to owner for access.",
  notMemberBody:
    "Open the invite link the owner of the care circle sent you. If you cannot find it, ask them for a new one.",
  startButton: "Start shift",
  starting: "Starting…",
  startedAt: (time: string) => `Started at ${time}`,
  notStarted: "Not started yet",
  shiftTime: (date: string, from: string, to: string) =>
    `${date}, ${from} to ${to}`,
  carriedOverIntro:
    "From earlier shifts. These stay open until someone completes or closes them.",
  nothingCarriedOver: "Nothing was carried over.",
  kind: {
    to_do: "To do",
    medication_check: "Medication: check only",
    information: "For your information",
  },
  reasons: "What got in the way",
  latestHandoff: "Last handoff",
  noHandoff: "There is no handoff from the last shift yet.",
  handoffFrom: (name: string, time: string) => `From ${name}, ${time}`,
  handoffSections: {
    next_shift_priorities: "Priorities for this shift",
    exceptions: "What did not go as planned",
    completed_care: "Care completed",
    observation_highlights: "Observations",
    incidents_response: "Incidents and what was done",
  },
  nothingWritten: "Nothing written.",
  hiddenSections:
    "Some parts of this handoff are shared only if the owner turns them on.",
  addenda: "Added later",
  observationsToFinish: "Notes still to finish",
  urgentShown: "The urgent notice was shown for this note.",
  youReadThis: "You read this.",
  marking: "Saving…",
  followUps: "Open follow-ups",
  noFollowUps: "No open follow-ups.",
  profileUpdates: "Recent profile updates",
  fromHandoff: "From a handoff",
  handoffNoteLabel: (name: string, when: string) =>
    `Note from ${name}, ${when}`,
  noProfileUpdates: "No recent profile updates.",
  moreProfileUpdates: (n: number) =>
    `And ${n} more. See the profile for everything.`,
  openProfile: "Open the profile",
  someone: "A former member",
} as const;

/** Error codes from the shift routes, and what the screen says for each. */
export const SHIFT_ERRORS = {
  SHIFT_NOT_OPEN_YET:
    "This shift starts later. You can start it up to two hours early.",
  SHIFT_ENDED: "This shift has already ended.",
  ACCESS_DENIED:
    "You don't have access to this. Ask the owner of your care circle.",
  SESSION_EXPIRED: "Your session ended. Sign in again to keep going.",
  BAD_REQUEST: "Something was missing. Reload the page and try again.",
  SAVE_FAILED: "That did not save. Check your connection and try again.",
} as const;
export type ShiftErrorCode = keyof typeof SHIFT_ERRORS;
export const shiftErrorText = (code: unknown): string =>
  typeof code === "string" && code in SHIFT_ERRORS
    ? SHIFT_ERRORS[code as ShiftErrorCode]
    : SHIFT_ERRORS.SAVE_FAILED;
