// Labels for the Today plan and Tasks screens (task 2.3). Drafts for Nishita: nothing here ships
// until she approves it. TASK_LABELS_STATUS is the marker to change at that point.
export const TASK_LABELS_STATUS = "draft" as const;
// Kept apart from ui-labels.ts so task 2.3 and task 3.6 do not edit the same file.
// Status, support level and "What got in the way?" names come from LABELS in standard-texts.ts.
export const TASK_LABELS = {
  tasksTitle: "Tasks",
  planTitle: "Today's plan",
  planEmpty: "No tasks are planned for today.",
  fewerTasksLine: "A day with fewer tasks done can still be a good day.",
  openTasks: "Open the full plan",
  recordedCount: (done: number, total: number) =>
    `${done} of ${total} tasks recorded today`,
  followUpsTitle: "Open follow-ups",
  followUpWhy: "What got in the way:",
  followUpsEmpty: "No tasks are marked as needing follow-up.",
  groups: {
    morning: "Morning",
    afternoon: "Afternoon",
    evening: "Evening",
    named_shift: "Shift",
  },
  notRecorded: "Not recorded yet",
  dueAt: (time: string) => `Due ${time}`,
  medicationTask: "Medication-related",
  // A medication task that is not a verified dose is never shown as "Completed" (R4.12).
  medNotVerified: "Recorded, not verified as given",
  extraDetails: "Extra details",
  sheetStatus: "What happened?",
  sheetSupport: "How much help did it take?",
  supportNotRecorded: "Not recorded",
  supportHint: "Support level is about this task only. It is not a grade.",
  sheetNotDone: "What got in the way? (optional, up to 3)",
  sheetNote: "Note (optional)",
  sheetMedType: "What are you recording?",
  doseConcernTitle: "Dose concern",
  // Draft for Nishita (review on #129): the choice that clears a dose concern. The three kinds
  // below are one choice, so they are radio buttons with this as the "none" option.
  doseConcernNone: "No concern about a dose",
  doseConcern: {
    unsure: "I am unsure about a dose",
    missed: "A dose may have been missed",
    double: "A dose may have been given twice",
  },
  medContactsTitle: "Care contacts",
  save: "Save",
  saving: "Saving",
  close: "Close",
  draftKept: "Your draft is kept until you sign out or close this tab.",
  loadError: "We could not load the plan. Check your connection and try again.",
  saveError: "We could not save this. Your answers are still here. Try again.",
  sessionExpired: "Your session ended. Sign in again. Your answers are kept.",
  notFound: "This task could not be found. Go back to the plan.",
  tooMany: "Choose up to 3.",
  cannotVerify:
    "Only an owner or family caregiver can verify a dose. Choose another entry type.",
  verifiedNeedsCompleted: "A verified dose needs the status Completed.",
  conflictTitle: "This entry changed",
  conflictBody:
    "Someone else saved a change first. Your answers are still here. Compare them with the saved version, then choose.",
  conflictSaved: "Saved version",
  conflictMine: "Your answers",
  conflictNoNote: "No note",
  useSaved: "Use the saved version",
  keepMine: "Keep my answers",
  draftOutdated:
    "This entry changed after you started, so your earlier draft was not restored.",
} as const;
