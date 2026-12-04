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
  // Nishita, 2026-12-02 (grammar fix approved).
  notMemberTitle:
    "You are not part of a care circle. Please reach out to the owner for access.",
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
  nothingToReport: "Nothing to report.",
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
  // Task 3.7 additions to the start screen. Drafts.
  tasksHeading: "Tasks",
  // Nishita, 2026-11-30 (blockers pack 2) and 2026-12-02 (docs/decisions/nishita-answers-2026-12-02.md).
  writeHandoff: "End of shift: review and sign the handoff",
  // Nishita, 2026-12-02 (replaces #130, section A): the carried-over task buttons and the reason box.
  markDone: "Mark as done",
  closeWithReason: "Close without completing task",
  closeReasonLabel: "Reason",
  closeConfirm: "Save",
  cancel: "Back",
  closing: "Saving…",
  notesWaiting: "Notes about profile awaiting your review and approval",
  notesWaitingIntro:
    "A professional helper wrote these in a handoff. Nothing is added to the profile until you confirm.",
  proposedBy: (name: string, date: string) => `From ${name}, ${date}`,
  confirmNote: "Add to profile",
  declineNote: "Do not add",
} as const;

/** Wording for the end-of-shift handoff screen (task 3.7). Drafts: Nishita approves the final text. */
/**
 * The one line under a task's status at the handoff. A medication task gets no line about being
 * "moved to later": it is only ever a check against the care plan, never a dose to give later (S-4,
 * R5.8). The care-plan line shows instead.
 */
export const statusHelpFor = (
  status: string,
  isMedication: boolean,
): string | null =>
  isMedication && status === "postponed"
    ? null
    : (HANDOFF_LABELS.statusHelp[status] ?? null);
export const HANDOFF_LABELS = {
  // Task 3.10 (OD-44). Approved by Nishita on the wording page of 2026-11-29
  // (docs/decisions/wording-review-answers-2026-11-29.md, section 1) unless marked draft.
  summaryHeading: "What you recorded this shift",
  summaryIntro:
    "This is filled in from what was recorded. You don't need to retype it, but you can add to it in the notes section.",
  unfinishedHeading: "Unfinished tasks",
  unfinishedHelp: "Choose which tasks go to the next shift.",
  choiceAdd: "Add to the next shift",
  choiceDontAdd: "Don't add",
  offerAgain: "Offer again",
  noteLabel: "Note for the next caregiver (optional)",
  noteHelp: "Anything the next caregiver should know. They see this first.",
  initialsLabel: "Your initials",
  initialsHelp: "Type your initials to sign this handoff.",
  signAndSubmit: "Sign and submit",
  signIntro:
    "After you sign, the handoff cannot be changed. You can still add a note to it.",
  addedBy: (name: string) => `Added by ${name} at the end of the last shift.`,
  // One line under each status at the handoff (Nishita, 2026-11-30, blockers pack 2).
  statusHelp: {
    postponed: "Moved to later.",
    not_attempted: "Not tried this shift.",
    needs_follow_up: "Started, but something still needs doing.",
    declined: "They said no this time.",
    offered: "Offered, and they did not take it up.",
    not_recorded: "Nothing was saved for this task.",
  } as Record<string, string>,
  // DRAFT for Nishita (task 3.12, R16.5): the preparation task in the handoff. She approves the
  // wording. The three status lines match the shift screen (next-labels.ts).
  prepHeading: "Preparing for the next caregiver",
  prepStatus: {
    done: "Done",
    not_needed: "Not needed today",
    pending: "Not done yet",
  } as Record<string, string>,
  // Drafts (3.10), for Nishita.
  notRecorded: "Not recorded",
  doneHeading: "Done this shift",
  goodMomentsHeading: "Good moments today",
  momentsHeading: "Moments logged",
  momentToFinish: "To finish",
  nextLine: (name: string, when: string) => `${name} is next, ${when}.`,
  noOneNext: "No one is assigned next.",
  signedBy: (initials: string, when: string) => `Signed ${initials}, ${when}`,
  addedHeading: "Added to the next shift",
  notAddedHeading: "Not added",
  noteHeading: "Note for the next caregiver",
  submittedFocus: "Handoff submitted.",
  title: "End of shift handoff",
  intro:
    "We filled this in from what was recorded this shift. Change anything that is not right.",
  noShift:
    "There is no shift to hand off right now. You can write a handoff from two hours before your shift starts until 12 hours after it ends.",
  coverage: "Coverage",
  coverageWho: "Who covered this shift",
  coverageDate: "Date",
  coverageStart: "Start time",
  coverageEnd: "End time",
  nextPerson: "Who works next",
  notSure: "Not sure",
  sections: {
    completed_care: {
      label: "Care completed",
      help: "What was done, and how much support was used.",
    },
    exceptions: {
      label: "What did not go as planned",
      help: "Tasks that were declined, postponed or not attempted. Say what you saw or heard.",
    },
    observation_highlights: {
      label: "Observations",
      help: "Anything new or worth knowing.",
    },
    incidents_response: {
      label: "Incidents and what was done",
      help: "Linked to the notes you recorded this shift.",
    },
    next_shift_priorities: {
      label: "Priorities for the next shift",
      help: "What the next person should do first.",
    },
  },
  nothingToReport: "Nothing to report?",
  confirmNothing: "Yes, nothing to report here.",
  toFinish: (n: number) =>
    n === 1
      ? "1 note from this shift is still to finish. You can still submit."
      : `${n} notes from this shift are still to finish. You can still submit.`,
  helpersSee: "Professional helpers on the next shift see:",
  helperSectionNames: {
    coverage: "Coverage",
    next_shift_priorities: "Priorities",
    tasks: "Each task's status and support level",
    carried_over: "Carried-over items",
    completed_care: "Care completed",
    exceptions: "What did not go as planned",
    observation_highlights: "Observations",
    incidents_response: "Incidents",
  } as Record<string, string>,
  keepMine: "Keep my version",
  useLatest: "Use the latest version",
  submit: "Submit handoff",
  submitting: "Submitting…",
  submitIntro:
    "After you submit, the handoff cannot be changed. You can still add a note to it.",
  submittedByOther:
    "Another handoff for this shift was already submitted. Your notes are saved in your draft. Ask the owner or a family caregiver to add them to it as a note.",
  copyToAddendum: "Add my notes to that handoff",
  copied: "Your notes were added to the handoff.",
  submittedTitle: "Handoff submitted",
  submittedAt: (time: string) => `Submitted at ${time}`,
  // Nishita, 2026-11-30 (#130): the same words here and in SHIFT_HANDOFF_SUBMITTED.
  otherSubmitted:
    "A handoff for this shift was already submitted. You can add your notes to it as an extra note.",
  leftoverDraft:
    "Your draft for this shift was not submitted. Its text is in the box below, ready to add as a note.",
  addendumHeading: "Add a note to this handoff",
  addendumHelp:
    "Use this for a correction or something you forgot. It shows with your name and the time.",
  addendumButton: "Add note",
  addendumTooLong: (length: number, max: number) =>
    `This note is ${length} characters. One note can hold ${max}. Shorten it or split it into two notes. Nothing was cut.`,
  addendumSaved: "Note added.",
  profileHeading: "Add to the profile",
  // Nishita, 2026-12-02 (replaces #130, check 6): one help text for a professional helper, whose
  // note waits for approval, and one for an owner or family caregiver, whose note is saved at once.
  // Both keep the medication sentence.
  profileHelp:
    "Information about the person you are providing care for, such as what helps or what to avoid. If anything has changed or needs to be updated, you can add it here and it will be sent for approval. Medication information belongs in Care instructions, entered from the care team.",
  profileHelpDirect:
    "Information about the person you are providing care for, such as what helps or what to avoid. If anything has changed or needs to be updated, you can add it here and it is added to the profile right away. Medication information belongs in Care instructions, entered from the care team.",
  profileGroup: "Part of the profile",
  profileText: "Note",
  profileButton: "Add to profile",
  profileSaved:
    "Added to the profile. The next caregiver will see the updates at the start of their shift.",
  // Nishita, 2026-12-02.
  profileProposed: "Sent for approval.",
  saving: "Saving…",
  tasksHeading: "Tasks",
  supportLevel: "Support",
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
  // Task 3.7. Drafts.
  VERSION_CONFLICT:
    "This was changed in another window. Reload the page to see the latest. Your text is kept on this device.",
  CAREGIVER_NOT_IN_CIRCLE: "Choose someone who is in the care circle.",
  COVERAGE_REQUIRED:
    "Add who covered the shift, the date, and the start and end times.",
  CONFIRM_NOTHING_IN_EXCEPTIONS:
    '"What did not go as planned" is empty. Write something, or tick "nothing to report".',
  CONFIRM_NOTHING_IN_PRIORITIES:
    '"Priorities for the next shift" is empty. Write something, or tick "nothing to report".',
  // Task 3.10 (approved, wording page of 2026-11-29).
  INITIALS_REQUIRED: "Add your initials to sign this handoff.",
  // Draft for Nishita (review on #138): initials that are not plain letters, such as "J2" or "É".
  // Dots, spaces and hyphens are removed first, so "J.R." signs as "JR".
  INITIALS_FORMAT: "Use 1 to 4 letters from A to Z, for example RB.",
  CARRY_CHOICE_REQUIRED: "Choose what to do with each unfinished task.",
  // Nishita, 2026-11-30 (#130): the same words as HANDOFF_LABELS.otherSubmitted.
  SHIFT_HANDOFF_SUBMITTED:
    "A handoff for this shift was already submitted. You can add your notes to it as an extra note.",
  HANDOFF_SUBMITTED:
    "This handoff was already submitted. Add a note to it instead.",
  HANDOFF_DRAFT: "This handoff is still a draft. Change the draft instead.",
  ITEM_NOT_OPEN: "Someone already completed or closed this item.",
  REASON_REQUIRED: "Add a few words about why you are closing it.",
  TEXT_REQUIRED: "Write something first.",
  TOO_LONG: "This is too long. Make it shorter and try again.",
  MEDICATION_IN_NOTE:
    "Medication information belongs in Care instructions, entered from the care team. Remove it from this note.",
  NO_PROFILE:
    "The profile is not set up yet. Ask the owner to add the person's preferred name first.",
  NOTE_NOT_PROPOSED: "Someone already decided on this note.",
} as const;
export type ShiftErrorCode = keyof typeof SHIFT_ERRORS;
export const shiftErrorText = (code: unknown): string =>
  typeof code === "string" && code in SHIFT_ERRORS
    ? SHIFT_ERRORS[code as ShiftErrorCode]
    : SHIFT_ERRORS.SAVE_FAILED;

/**
 * The initials as they are signed: dots, spaces and hyphens removed, so "J.R." or "J R" is "JR"
 * (review on #138). The database accepts 1 to 4 letters A to Z.
 */
export const normalizeInitials = (raw: string): string =>
  raw.replace(/[\s.\-]/g, "");
