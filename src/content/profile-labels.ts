/**
 * Profile and care instruction wording (task 1.6). Drafts. Nishita approves the wording with the
 * standard texts. The exact safety texts stay in `standard-texts.ts`.
 *
 * Profile fields are chosen from this fixed list, so a field key is never free text (design,
 * profile_fields). The keys match the keys in the database and the demo seed.
 */
export const PROFILE_GROUPS = [
  "identity_connection",
  "daily_support",
  "known_context",
  "strengths_goals",
] as const;
export type ProfileGroup = (typeof PROFILE_GROUPS)[number];

export const PROFILE_GROUP_LABELS: Record<
  ProfileGroup,
  { title: string; help: string }
> = {
  identity_connection: {
    title: "Identity and connection",
    help: "Who the person is, and who and what matters to them.",
  },
  daily_support: {
    title: "Daily support",
    help: "What helps the day go well.",
  },
  known_context: {
    title: "Known context",
    help: "Things caregivers have noticed. Professional helpers see these only if the owner shares them.",
  },
  strengths_goals: {
    title: "Strengths and goals",
    help: "What the person can still do and enjoys.",
  },
};

export const PROFILE_FIELD_DEFS: Record<
  ProfileGroup,
  { key: string; label: string }[]
> = {
  identity_connection: [
    {
      key: "what_matters_to_me",
      label: "What matters to me and how I like to be spoken to",
    },
    { key: "relationships", label: "People who matter to me" },
    { key: "languages", label: "Languages I speak" },
    { key: "past_work", label: "My work and past roles" },
    { key: "interests", label: "Things I enjoy" },
    { key: "meaningful_roles", label: "Jobs and roles that feel meaningful" },
  ],
  daily_support: [
    { key: "daily_rhythm", label: "My daily rhythm" },
    { key: "meals", label: "Meals and drinks" },
    { key: "mobility", label: "Getting around" },
    { key: "communication", label: "How I communicate" },
    { key: "hearing", label: "Hearing and vision" },
    { key: "heat", label: "Heat and comfort" },
  ],
  known_context: [
    { key: "harder_moments", label: "Times when I need more support" },
    { key: "unmet_needs", label: "Needs to check for" },
    { key: "what_helps", label: "What helps" },
    { key: "dislikes", label: "Things I dislike" },
  ],
  strengths_goals: [
    { key: "choices_he_makes", label: "Choices I can still make" },
    { key: "enjoyed_tasks", label: "Tasks I enjoy" },
    { key: "good_day", label: "What a good day looks like" },
  ],
};

const ALL_DEFS = PROFILE_GROUPS.flatMap((g) => PROFILE_FIELD_DEFS[g]);
/** Label for a field key. A key not in the list (for example from a handoff) gets a plain label. */
export function fieldLabel(key: string): string {
  return ALL_DEFS.find((d) => d.key === key)?.label ?? "Note";
}

export const INSTRUCTION_KINDS = [
  "appointment",
  "dietary",
  "care_contact",
] as const;
export type InstructionKind = (typeof INSTRUCTION_KINDS)[number];
export const INSTRUCTION_KIND_LABELS: Record<string, string> = {
  appointment: "Appointment",
  dietary: "Dietary consideration",
  care_contact: "Care contact",
  medication_schedule_reference: "Medication schedule reference",
};

export const PROFILE_LABELS = {
  heading: "Profile",
  introFor: "Profile for",
  helperNote:
    "You see the parts of the profile that the owner shared with professional helpers.",
  noProfileOwner:
    "Add the person's preferred name to start the profile. Use the name they like to be called.",
  noProfileOther:
    "The owner has not added the profile yet. Ask the owner to start it.",
  preferredNameLabel: "Preferred name",
  preferredNameHelp: "The name the person likes to be called.",
  preferredNameRequired: "Enter the name.",
  createProfile: "Start the profile",
  editName: "Change name",
  saveName: "Save name",
  cancel: "Cancel",
  save: "Save",
  saving: "Saving",
  saved: "Saved.",
  edit: "Edit",
  add: "Add",
  addFieldHeading: "Add to this group",
  addFieldChoose: "What do you want to add?",
  addFieldEmpty: "Everything in this group has been added.",
  valueLabel: "Text",
  valueRequired: "Enter some text.",
  noFieldsInGroup: "Nothing has been added here yet.",
  recordedBy: "by",
  sharingHeading: "Who can use this",
  helperVisible: "Professional helpers can see this",
  usableForGuidance: "Guidance may use this",
  usableHelp:
    "Used only when the care circle's consent allows personalized guidance.",
  saveSharing: "Save sharing",
  earlierVersions: "Earlier versions",
  noEarlierVersions: "No earlier versions.",
  earlierBy: "Saved by",
  hiddenFromHelpers: "Hidden from professional helpers",
  shownToHelpers: "Shown to professional helpers",
  draftFromIntake: "Draft from intake. Not confirmed yet.",
} as const;

export const INSTRUCTION_LABELS = {
  intro:
    "These come from the person's clinician or care team. The app never changes them on its own, and guidance does not use them to make care decisions.",
  none: "No care instructions have been entered yet.",
  recommendedBy: "Recommended by",
  confirmedBy: "Confirmed in the app by",
  addHeading: "Add a care instruction",
  editHeading: "Edit this care instruction",
  addButton: "Add a care instruction",
  kindLabel: "Type",
  titleLabel: "Title",
  detailsLabel: "Details, as the clinician or care team gave them",
  detailsHelp: "Copy the wording you were given. Do not add your own advice.",
  recommendedByLabel: "Recommended by (name or office)",
  recommendedOnLabel: "Date recommended",
  titleRequired: "Enter a title.",
  detailsRequired: "Enter the details.",
  recommendedByRequired: "Enter who recommended it.",
  recommendedOnRequired: "Enter the date.",
  chooseKind: "Choose a type.",
  save: "Save care instruction",
  saving: "Saving",
  saved: "Care instruction saved.",
  cancel: "Cancel",
  edit: "Edit",
  medicationNote:
    "Medication entries cannot be added or changed in this version.",
} as const;
