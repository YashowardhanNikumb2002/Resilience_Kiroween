// Labels for clinician-recommended items (task 2.5, R13). Drafts for Nishita.
// The screens never say that a clinician's item is advice from this app. A caregiver enters
// what the care team recommended, and a person confirms it before it reaches the plan (R13.3).

export const RECOMMENDATION_KINDS = [
  "activity",
  "exercise",
  "routine_change",
  "respite_session",
] as const;
export type RecommendationKind = (typeof RECOMMENDATION_KINDS)[number];

export const RECOMMENDATION_TIME_GROUPS = [
  "morning",
  "afternoon",
  "evening",
  "named_shift",
] as const;

export const RECOMMENDATION_LABELS = {
  link: "Items from the care team",
  heading: "Items from the care team",
  // Drafts for Nishita (review on #114): the person's preferred name, not "the person". Without a
  // name (none saved yet, or it could not load) the line says "the clinician".
  intro: (name: string | null) =>
    `Add something ${name ? `${name}'s` : "the"} clinician or care team recommended, such as an activity or an exercise. It joins the daily plan only after the owner confirms it.`,
  ownerIntro: (name: string | null) =>
    `Add something ${name ? `${name}'s` : "the"} clinician or care team recommended, such as an activity or an exercise. Items you add go into the daily plan when you save them. Items family caregivers add wait here for you to confirm or decline.`,
  waitingForOwner: "Waiting for the owner to confirm or decline.",
  ownerScheduleHeading: "When it happens",
  ownerScheduleIntro:
    "It goes into the daily plan as a task labeled with who recommended it.",
  ownerSave: "Add to the plan",
  ownerSaved: "Added to the daily plan.",
  // Draft for Nishita (review on #114): the owner's item was saved, but adding it to the plan
  // failed, so it waits under "Waiting for a decision".
  ownerSavedNotInPlan:
    'Saved, but not in the daily plan yet. Find it under "Waiting for a decision" and confirm it there.',
  notForMedication:
    "Medication information is not added here. It goes in Care instructions, entered from the care team.",
  proposedHeading: "Waiting for a decision",
  proposedEmpty: "Nothing is waiting for a decision.",
  confirmedHeading: "Confirmed",
  confirmedEmpty: "No items have been confirmed yet.",
  declinedHeading: "Declined",
  declinedEmpty: "No items have been declined.",
  // Draft for Nishita (review on #114): only the owner confirms an item (R13.3), so not "the family".
  helperIntro:
    "These items were recommended by the care team and confirmed by the owner. They are in the daily plan.",
  kindLabel: "What kind of item is it?",
  chooseKind: "Choose a kind",
  kinds: {
    activity: "Activity",
    exercise: "Exercise",
    routine_change: "Routine change",
    respite_session: "Respite session",
  },
  titleLabel: "Name of the item",
  titleHelp: "A short name, for example “Walk after lunch”.",
  detailsLabel: "Details (optional)",
  // Draft for Nishita (review on #115): the details go onto the task, so a diagnosis or a stage is refused.
  detailsHelp:
    "Write what the care team said, in their words if you can. No diagnosis or stage.",
  byLabel: "Recommended by (name or office)",
  onLabel: "Date recommended",
  addButton: "Add an item",
  addHeading: "Add an item",
  save: "Save item",
  saving: "Saving",
  cancel: "Cancel",
  saved: "Saved. It is waiting for a decision.",
  kindRequired: "Choose what kind of item this is.",
  titleRequired: "Enter a name for the item.",
  byRequired: "Enter who recommended it.",
  onRequired: "Enter the date.",
  recommendedLine: (by: string, date: string) =>
    `Recommended by ${by}, ${date}`,
  enteredLine: (name: string, date: string) => `Entered by ${name}, ${date}`,
  declinedLine: (name: string, date: string) => `Declined by ${name}, ${date}`,
  confirmedLine: (name: string, date: string) =>
    `Confirmed by ${name}, ${date}`,
  notInPlanYet: "Not in the daily plan yet.",
  inPlan: "In the daily plan.",
  declinedNote: "Not in the daily plan. Kept here for the record.",
  confirmButton: "Confirm",
  declineButton: "Decline",
  confirmHeading: "Add this to the daily plan",
  confirmIntro:
    "Choose when this happens. It becomes a task labeled with who recommended it. The details go with the task as extra details, and everyone in the care circle sees them.",
  timeGroupLabel: "Time of day",
  chooseTimeGroup: "Choose a time of day",
  timeGroups: {
    morning: "Morning",
    afternoon: "Afternoon",
    evening: "Evening",
    named_shift: "Named shift",
  },
  shiftLabel: "Shift name",
  dueTimeLabel: "Time (optional)",
  fromLabel: "First day (optional)",
  fromHelp: "Leave empty to start today.",
  toLabel: "Last day (optional)",
  toHelp: "Leave empty for no end date.",
  confirmSave: "Add to the plan",
  confirmSaving: "Adding",
  confirmed: "Added to the daily plan.",
  declineAsk: "Decline this item? It stays here for the record.",
  declineYes: "Yes, decline",
  declineNo: "Keep waiting",
  declining: "Declining",
  declined: "Declined.",
  timeRequired: "Choose a time of day.",
  shiftRequired: "Enter a shift name.",
  timeInvalid: "Enter a time like 08:30.",
  datesInvalid: "The last day is before the first day.",
  helperEmpty: "No items from the care team are in the plan yet.",
  loadFailed:
    "We could not load these items. Try again. If it keeps happening, tell the owner of your care circle.",
  backToMore: "Back",
  // Text label on a plan task (R13.6). Words, not color alone.
  planLabel: (by: string, date: string) => `Recommended by ${by}, ${date}`,
} as const;
