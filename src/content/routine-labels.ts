// Labels for the routine editor (owner only). Drafts for Nishita.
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
  remove: "Remove",
  removeNote:
    "Removing a task switches it off. Earlier entries stay in the record.",
  save: "Save routine",
  saving: "Saving",
  saved: "Saved. Caregivers now see this routine.",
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
    invalid: "Check this task and try again.",
  },
  nameRequired: "Enter a name for the routine.",
  tooMany: "A routine can hold up to 60 tasks.",
  fixFirst: "Fix the marked tasks, then save again.",
} as const;
