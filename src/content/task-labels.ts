// Labels for the Today plan and Tasks screens (task 2.3). Nishita answered all 45 on 2026-11-29
// (docs/decisions/wording-review-2-answers-2026-11-29.md) and closed the last four checks on
// 2026-12-02 (docs/decisions/nishita-answers-2026-12-02.md: recordedCount, followUpWhy,
// sessionExpired, sheetStatus).
export const TASK_LABELS_STATUS = "approved" as const;
// Kept apart from ui-labels.ts so task 2.3 and task 3.6 do not edit the same file.
// Status, support level and "What got in the way?" names come from LABELS in standard-texts.ts.
export const TASK_LABELS = {
  tasksTitle: "Tasks",
  // Draft for Nishita (2026-11-30): owner only. Opens the routine editor, so the task shows every day.
  addTask: "Add a task",
  backToTasks: "Back to Tasks",
  planTitle: "Today's plan",
  planEmpty: "No tasks are planned for today.",
  openTasks: "View tasks",
  // Nishita, 2026-11-30 (#130): her wording for the count line.
  recordedCount: (done: number, total: number) =>
    `${done} of ${total} tasks recorded today. This is a tracker, not a grade.`,
  followUpsTitle: "Open follow-ups",
  followUpWhy: "Reasons:",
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
  sheetStatus: "Status:",
  sheetSupport: "Level of help needed:",
  supportNotRecorded: "Not recorded",
  supportHint: "Support level is about this task only. It is not a grade.",
  sheetNotDone: "Reasons for incomplete tasks: (optional, up to 3)",
  sheetNote: "Notes (optional)",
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
  loadError:
    "We could not load the plan. Please check your connection and try again.",
  saveError: "We could not save this. Your answers are still here. Try again.",
  // Nishita, 2026-11-30 (#130): "Your answers are kept." is back. It is true: the draft stays.
  sessionExpired: "Your session ended. Sign in again. Your answers are kept.",
  notFound: "This task could not be found. Please return to the plan.",
  tooMany: "Choose up to 3. Details can be mentioned in notes.",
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
