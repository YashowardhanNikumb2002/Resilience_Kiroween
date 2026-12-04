/**
 * Intake wording and question lists (task 2.4, R15). Drafts. Nishita approves every question
 * and label before the intake ships (OI-13). The field keys match the profile field keys in
 * `profile-labels.ts` and the database; the situation keys match `bar_tag_hints` (3.2).
 *
 * The intake never asks for doses, diagnoses or stages. The care instructions section holds
 * notes a caregiver entered from the care team, never clinician Care instructions (S-10).
 */
export const INTAKE_SECTION_KEYS = [
  "identity_connection",
  "daily_support",
  "hearing_vision",
  "stressful_situations",
  "strengths_goals",
  "care_instructions",
] as const;
export type IntakeSectionKey = (typeof INTAKE_SECTION_KEYS)[number];
/** Essentials (R15.7): the first four sections. Later: the rest. Availability is not part of the intake (OD-44, R15.9). */
export const ESSENTIAL_SECTIONS: readonly IntakeSectionKey[] =
  INTAKE_SECTION_KEYS.slice(0, 4);
export const isIntakeSection = (v: unknown): v is IntakeSectionKey =>
  typeof v === "string" &&
  (INTAKE_SECTION_KEYS as readonly string[]).includes(v);
export type IntakeFieldDef = {
  key: string;
  label: string;
  help?: string;
  multiline?: boolean;
};
export type IntakeSectionDef = {
  key: IntakeSectionKey;
  step: "essentials" | "later";
  title: string;
  intro: string;
  /** Asks for the preferred name (first section only). */
  preferredName?: boolean;
  fields: IntakeFieldDef[];
  /** Shows the stressful situations checklist and the free text. */
  situations?: boolean;
  /** Shows the notes box (care instructions section). */
  notes?: boolean;
  /** Shows the first routine list (daily support section). */
  routine?: boolean;
};
export const INTAKE_SECTIONS: Record<IntakeSectionKey, IntakeSectionDef> = {
  identity_connection: {
    key: "identity_connection",
    step: "essentials",
    title: "Who the person is",
    intro:
      "Start with the person. Answer what you can. You can leave anything blank and come back.",
    preferredName: true,
    fields: [
      {
        key: "what_matters_to_me",
        label: "What matters to them and how they like to be spoken to",
        multiline: true,
      },
      {
        key: "relationships",
        label: "People who matter to them",
        multiline: true,
      },
      { key: "languages", label: "Languages they speak" },
      { key: "past_work", label: "Their work and past roles", multiline: true },
      { key: "interests", label: "Things they enjoy", multiline: true },
    ],
  },
  daily_support: {
    key: "daily_support",
    step: "essentials",
    title: "Daily support",
    intro:
      "What helps the day go well. Then list the tasks of a usual day. You review the list before anyone sees it.",
    fields: [
      { key: "daily_rhythm", label: "A usual day", multiline: true },
      { key: "meals", label: "Meals and drinks", multiline: true },
      { key: "mobility", label: "Getting around", multiline: true },
      { key: "communication", label: "How they communicate", multiline: true },
      { key: "heat", label: "Heat and comfort", multiline: true },
    ],
    routine: true,
  },
  hearing_vision: {
    key: "hearing_vision",
    step: "essentials",
    title: "Hearing and vision",
    intro:
      "Anything that helps them hear and see well, such as glasses or hearing aids.",
    fields: [
      {
        key: "hearing",
        label: "Hearing and vision",
        help: "For example: where to stand when you speak, or glasses kept by the bed.",
        multiline: true,
      },
    ],
  },
  stressful_situations: {
    key: "stressful_situations",
    step: "essentials",
    title: "Hard moments",
    intro:
      "Choose the situations that are hard right now. This helps suggest buttons for the behavior bar. You choose the final bar.",
    fields: [],
    situations: true,
  },
  strengths_goals: {
    key: "strengths_goals",
    step: "later",
    title: "Strengths and goals",
    intro: "What they can still do and enjoy.",
    fields: [
      {
        key: "choices_he_makes",
        label: "Choices they can still make",
        multiline: true,
      },
      { key: "enjoyed_tasks", label: "Tasks they enjoy", multiline: true },
      { key: "good_day", label: "What a good day looks like", multiline: true },
    ],
  },
  care_instructions: {
    key: "care_instructions",
    step: "later",
    title: "Notes from the care team",
    intro:
      "Notes you were given by the person's clinician or care team, in your own words.",
    fields: [],
    notes: true,
  },
};
/** The checklist. Keys match bar_tag_hints.situation_key. */
export const SITUATION_OPTIONS: { key: string; label: string }[] = [
  {
    key: "asks_same_question",
    label: "Asks the same question again and again",
  },
  { key: "bath_time_hard", label: "Bath time is hard" },
  { key: "dressing_hard", label: "Getting dressed is hard" },
  { key: "restless_late_day", label: "Late afternoons and evenings are hard" },
  {
    key: "wants_to_go_out",
    label: "Wants to go out at times that are not safe",
  },
  { key: "hard_to_hear", label: "It is hard to hear each other" },
  { key: "trouble_sleeping", label: "Sleep is hard" },
  { key: "meals_hard", label: "Meals can be hard" },
  { key: "medication_hard", label: "Medication time can be hard" },
];
export const INTAKE_LABELS = {
  heading: "Set up the profile",
  intro:
    "Answer a few questions about the person. Your answers are saved as you type. Nothing is used for guidance or shown to the care circle until the owner reviews it.",
  // Draft for Nishita (review on #113): the owner's own save adds the answers to the profile at
  // once, so "until the owner reviews it" is true only for a family caregiver.
  ownerIntro:
    'Answer a few questions about the person. Your answers are saved as you type. When you press "Save to the profile", they are added to the profile.',
  menuLink: "Set up the profile",
  // Draft for Nishita (2026-11-30): shown once step 1 is sent and step 2 is still open. Step 2
  // never blocks anything (R15.7), so the line asks for no "completing".
  introLater: "Step 1 is sent. Step 2 can be done any time.",
  // Draft for Nishita: the More link and the intake heading once step 1 is done and only step 2 is
  // left, so it no longer reads as if setup never happened (review on #113).
  menuLinkLater: (name: string | null) =>
    name ? `Add more about ${name}` : "Add more to the profile",
  essentialsHeading: "Step 1: Essentials",
  essentialsHelp:
    "Do these first. The app is ready to use once step 1 is sent.",
  // Draft for Nishita (2026-11-30): once step 1 is sent, the list no longer opens its sections.
  essentialsSentNote:
    "Step 1 is sent. You can change those details on the profile screen later.",
  laterHeading: "Step 2: Later",
  laterHelp:
    "You can do these any time. The app works without them, and nothing waits for them.",
  availabilityLink: "Your availability and limits",
  status: {
    not_started: "Not started",
    in_progress: "Started, not sent yet",
    submitted: "Sent for review",
    reviewed: "Reviewed",
  },
  // The owner's own save goes straight into the profile, so nothing is "sent for review" from the
  // owner's side. Draft for Nishita.
  // Answers save as the owner types, so "Started" is already saved; "Done" means it went into the
  // profile with "Save to the profile".
  ownerStatus: {
    not_started: "Not started",
    in_progress: "Started",
    submitted: "Done",
    reviewed: "Done",
  },
  open: "Open",
  back: "Back to the intake",
  submit: "Send for review",
  submitting: "Sending",
  submitHelp:
    "Sending turns your answers into drafts. The owner reviews them before anything is used.",
  nothingToSend: "Nothing new to send.",
  // Owner only (draft wording, Nishita approves): the owner wrote the answers, so saving adds
  // them to the profile at once.
  ownerSubmit: "Save to the profile",
  ownerSubmitting: "Saving",
  ownerSubmitHelp:
    "Saving adds your answers to the profile. You can change any detail on the profile screen later.",
  savedTitle: "Saved to the profile",
  savedDetails: (n: number) =>
    `${n} ${n === 1 ? "detail was" : "details were"} added to the profile.`,
  routineStillDraft:
    'The routine is not on yet. Turn it on from "Review the drafts" when you are ready.',
  goToToday: "Go to Today",
  // Draft for Nishita (2026-11-29): the "later" link under "Review the drafts".
  doThisLater: "Do this later and go to Today",
  // Draft for Nishita (option B, review on #113): the owner saves step 1 in one go, so the save
  // button waits until each step 1 section has an answer or "Nothing to add here".
  fillStep1First: (titles: string[]) =>
    `Fill in all of step 1 before you save. Still to fill in: ${titles.join(", ")}. If a section does not apply, tick "Nothing to add here".`,
  // Draft for Nishita (2026-11-29): the intake list once everything is sent and nothing waits.
  setupDone:
    "Setup is finished. Change any detail on the profile screen, or the routine in More.",
  // Check your answers (draft wording, Nishita approves).
  checkLink: "Check your answers",
  // Drafts for Nishita: the name of the "Check your answers" screen (link and heading). The owner
  // saves there, so "Check and save" while something can be saved; once nothing is left, the
  // screen is only for reading, so "Your answers". A family caregiver keeps "Check your answers".
  checkName: (isOwner: boolean, canSend: boolean) =>
    !canSend
      ? "Your answers"
      : isOwner
        ? "Check and save"
        : "Check your answers",
  answersIntro: "This is everything you entered. Use Edit to change an answer.",
  // Draft for Nishita: step 1 is saved and step 2 is not, so setup is not "finished" yet (review
  // on #113).
  step1Done:
    "Step 1 is done. Step 2 can wait. Change any detail on the profile screen, or the routine in More.",
  checkLinkHelp:
    "Read everything you entered before it goes any further. You finish on the next screen.",
  checkIntro:
    "This is everything you entered. Use Edit to change an answer. Nothing goes any further until you press the button at the bottom.",
  checkNotAnswered: "Not answered",
  checkEdit: "Edit",
  sentTitle: "Sent for review",
  // Draft for Nishita: the owner's result when the save added no profile detail (for example only
  // a preferred name, a routine or "Nothing to add here").
  ownerSavedTitle: "Your answers are saved.",
  sentDetails: (fields: number, tasks: number) =>
    `${fields} draft ${fields === 1 ? "detail" : "details"} and ${tasks} draft routine ${tasks === 1 ? "task" : "tasks"} were made.`,
  keptConfirmed:
    "Some answers were not used, because the profile already has a confirmed value for them. Change confirmed details in the profile.",
  keptName:
    "The profile already has a preferred name, so the name you typed was not used. Change the name in the profile.",
  reviewLink: "Review the drafts",
  backToReview: "Back to the drafts",
  // Drafts for Nishita (2026-11-29).
  nothingToAdd: "Nothing to add here",
  nothingToAddHelp:
    "Tick this if nothing in this section applies right now. You can fill it in later.",
  checkNothingToAdd: "Nothing to add.",
  // Moved here from IntakeReview and IntakeSummary, text unchanged (review on #113). Shown after a
  // routine task that is a medication reminder, and for a routine task without a name.
  medicationReminderTag: "Medication reminder",
  noTaskName: "(no name)",
  // Draft for Nishita (2026-11-29): shown once everything is saved and only the drafts wait.
  draftsWaiting:
    "Your answers are saved. Review the drafts to turn on the routine and finish setting up.",
  reviewNote: "The owner reviews the drafts and turns on the routine.",
  ownerOnlyNote: "Only the owner can review the drafts.",
  lockedHeading: "Set up the profile",
  noAccess:
    // Draft for Nishita (2026-11-30): family caregivers no longer fill in the intake.
    "The profile setup is done by the owner of this care circle.",
  welcomeTitle: "Welcome. One more thing before you start.",
  welcomeBody:
    "Answer the questions in step 1 so the app knows who it is helping. You can change any answer later, any time. Step 2 can wait.",
  nagText:
    "Step 1 of the setup is not finished. Add the basic details so the app can work for you.",
  nagAction: "Finish step 1",
  availabilityWelcomeTitle: "One more thing: when can you help?",
  availabilityWelcomeBody:
    "Tell the care circle which days and hours you can help, and what you cannot do. You can change this any time.",
  availabilityPromptTitle: "Add your availability",
  availabilityPromptBody:
    "Say which days and hours you can help, and any limits. It takes a minute and you can change it later.",
  availabilityPromptAction: "Add my availability",
  availabilityDone: "Go to Today",
  // Draft wording, Nishita approves (R15.9: joiners can skip it and add it later).
  availabilitySkip: "Skip for now",
  availabilitySkipHelp: "You can add this later from More.",
  // Section screen
  preferredNameLabel: "Preferred name",
  preferredNameHelp: "The name they like to be called.",
  otherSituations:
    "Anything else that is hard? Describe what you see and hear.",
  situationsLegend: "Which of these are hard right now?",
  notesLabel: "Notes from the care team",
  notesHelp:
    "Write what you were told, in your own words. This is not a clinician's instruction. Do not add doses or medication times here. Follow the care plan or ask the prescriber or pharmacist.",
  routineHeading: "A usual day",
  routineHelp:
    "Add the tasks of a usual day. You review and switch on the list later. Nothing here can be recorded until then.",
  routineAdd: "Add a task",
  routineRemove: "Remove",
  routineTask: (n: number) => `Task ${n}`,
  taskName: "Task name",
  taskTime: "Time of day",
  taskExactTime: "Time (optional)",
  taskCategory: "Kind of task",
  taskMedication: "This task is about medication",
  medicationNote:
    "A medication task is a reminder and a record only. It gets no time, and the app never says when or how much to give.",
  groups: { morning: "Morning", afternoon: "Afternoon", evening: "Evening" },
  categories: {
    meal: "Meal",
    personal_care: "Personal care",
    activity: "Activity",
    rest: "Rest",
    other: "Other",
  },
  saveAndBack: "Save and go back",
  saveNow: "Save now",
  nextSection: "Next",
  conflictTitle: "This section was saved somewhere else",
  conflictBody:
    "Someone saved this section while you were typing. Your text is still here.",
  keepMine: "Keep what I typed",
  useLatest: "Use the latest",
  draftNote: "Saved as you type. You can leave and come back.",
  // Review
  reviewHeading: "Review the drafts",
  reviewIntro:
    "These came from the intake. Nothing here is used for guidance until you confirm it. Details you leave unticked stay as drafts.",
  reviewNone: "There are no drafts to review.",
  confirmSelected: "Confirm the ticked details",
  confirming: "Confirming",
  confirmedTitle: "Confirmed",
  confirmedDetail: (n: number) =>
    `${n} ${n === 1 ? "detail" : "details"} confirmed.`,
  draftsLeft: (n: number) =>
    n === 0
      ? "No drafts left."
      : `${n} still ${n === 1 ? "a draft" : "drafts"}.`,
  nothingTicked: "Tick at least one detail to confirm.",
  fieldsHeading: "Profile details",
  routineReviewHeading: "Draft routine",
  routineReviewInactive:
    "This routine is switched off. Caregivers do not see it until you turn it on.",
  routineReviewReplaces:
    "Turning this on replaces the routine caregivers see now. Earlier entries stay in the record.",
  routineEdit: "Edit the routine first",
  routineActivate: "Turn on this routine",
  routineActivating: "Turning on",
  routineActivated: "The routine is on. Caregivers now see it.",
  routineAlreadyOn: "This routine is already on.",
  // Availability
  availabilityHeading: "Your availability and limits",
  availabilityIntro:
    "Say when you can help and what you cannot do. The owner sees this. Do not add health details.",
  availabilityAdd: "Add days and hours",
  availabilityRemove: "Remove",
  availabilitySlot: (n: number) => `Time ${n}`,
  availabilityDays: "Days",
  availabilityFrom: "From",
  availabilityTo: "To",
  // Nishita's wording of 2026-11-30 (docs/decisions/blockers-pack-2-answers-2026-11-30.md).
  limitsLabel: "Limits (for example, no overnights)",
  // DRAFT for Nishita (gap check, task 1.12): the second sentence puts the "no health details" note
  // next to the field itself, as the task asks (it was only in the page intro).
  limitsHelp:
    "For example: not on weekday mornings, or no lifting. Do not add health details.",
  availabilitySave: "Save",
  availabilitySaving: "Saving",
  availabilitySaved: "Saved.",
  availabilityFix: "Choose at least one day and a start and end time.",
  days: {
    mon: "Mon",
    tue: "Tue",
    wed: "Wed",
    thu: "Thu",
    fri: "Fri",
    sat: "Sat",
    sun: "Sun",
  },
  // Today prompt
  todayPromptTitle: "Finish setting up",
  todayPromptBody:
    "Step 1 of the intake is not sent yet. Answer a few questions about the person to start the profile and the daily routine.",
  todayPromptAction: "Open the intake",
  laterReminderBody:
    "Step 2 of the intake is still open. It never blocks anything. Finish it when you can.",
} as const;
