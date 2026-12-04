// Labels for the routine editor (owner only). Drafts for Nishita: nothing here ships until she
// approves it (task 2.3). ROUTINE_LABELS_STATUS is the marker to change at that point.
export const ROUTINE_LABELS_STATUS = "draft" as const;
export const ROUTINE_LABELS = {
  link: "Daily routine",
  heading: "Daily routine",
  intro:
    "These are the tasks caregivers see each day. Nothing changes until you press Save.",
  inactiveNote:
    "This routine is switched off, so caregivers do not see it yet. It may be a draft from the intake.",
  routineName: "Routine name",
  addTask: "Add a task",
  empty: "There are no tasks yet. Add the first one.",
  taskHeading: (n: number) => `Task ${n}`,
  name: "Task name",
  timeGroup: "Time of day",
  shiftLabel: "Shift name",
  dueTime: "Time (optional)",
  category: "Kind of task",
  medication: "This task is about medication",
  medicationHelp:
    "A medication task is a reminder and a record only. It has no time, and the app never says when or how much to give.",
  details: "Extra details (optional)",
  detailsHelp:
    // Draft for Nishita (review on #115): the box also refuses a diagnosis or a stage.
    "Everyone in the care circle sees this with the task. For example: use the blue cup. No medication information, diagnosis or stage.",
  // Draft for Nishita (review on #3): shown in place of the box when a task with extra details is
  // switched to medication. Medication tasks have no extra details (S-4).
  detailsMedicationNote:
    "Medication tasks have no extra details. If you keep this as a medication task, its extra details are removed when it is saved.",
  remove: "Remove",
  removeNote:
    "Removing a task switches it off. Earlier entries stay in the record.",
  save: "Save routine",
  saving: "Saving",
  saved: "Saved. Caregivers now see this routine.",
  savedInactive:
    "Saved. This routine is still switched off, so caregivers do not see it yet.",
  activate: "Switch this routine on so caregivers see it",
  activateHelp:
    "Switching it on makes every task in the list part of today's plan. Any routine that was on is switched off.",
  nameHelp:
    "Write what the task is. Do not write doses, amounts or medication times here.",
  groups: {
    morning: "Morning",
    afternoon: "Afternoon",
    evening: "Evening",
    named_shift: "Named shift",
  },
  categories: {
    meal: "Meal",
    personal_care: "Personal care",
    activity: "Activity",
    rest: "Rest",
    other: "Other",
  },
  problems: {
    name_required: "Enter a name for this task.",
    name_too_long: "Use 120 characters or fewer.",
    shift_label_required: "Enter a shift name.",
    shift_label_too_long: "Use 60 characters or fewer.",
    time_invalid: "Enter a time like 08:30.",
    details_too_long: "Use 2000 characters or fewer.",
    invalid: "Check this task and try again.",
  },
  nameRequired: "Enter a name for the routine.",
  tooMany: "A routine can hold up to 60 tasks.",
  fixFirst: "Fix the marked tasks, then save again.",
  // DRAFT for Nishita (gap check, task 2.12): wording is not approved yet.
  fromTasksNote:
    "A task you add here joins the daily routine. It shows every day, not only today.",
  leaveTitle: "Leave without saving?",
  leaveBody:
    "You have changes that are not saved. If you leave, they are lost.",
  leaveStay: "Keep editing",
  leaveGo: "Leave without saving",
} as const;
