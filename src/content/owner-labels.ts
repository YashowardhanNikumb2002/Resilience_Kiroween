/**
 * Owner screen wording (task 1.5): members, invites, consent and the activity log.
 * Drafts. Nishita approves the wording with the standard texts.
 * The screens never show database messages. The server turns each database refusal into one of
 * the codes below (src/server/member-api.ts), and the screen shows the wording for that code.
 */
export const OWNER_LABELS = {
  moreHeading: "More",
  ownerOnlyHeading: "For the owner of the care circle",
  membersLink: "Members and invites",
  consentLink: "Consent",
  auditLink: "Activity log",
  backToMore: "Back",
  signOutLink: "Sign out",
  sourceCodeLink: "Source code (opens GitHub)",
  sourceCodeUrl:
    "https://github.com/YashowardhanNikumb2002/Resilience_Kiroween",
  notOwnerBody:
    "Only the owner of the care circle can open this page. Ask the owner if you need something changed.",
  loadFailed:
    "We could not load this page. Try again. If it keeps happening, tell the owner of your care circle.",
} as const;

export const ACCESS_LABELS = {
  medicationLocked:
    "Everyone in the care circle can mark a medication task as confirmed. This cannot be changed.",
  heading: "Access settings",
  backToMembers: "Back to Members",
  intro:
    "Choose what this person can edit and see. Changes take effect right away.",
  // Switch labels (R20.1)
  canEditPlan: "Can edit the plan",
  // Draft for Nishita (task 2.13): the switch now sends a request, it no longer edits directly.
  canEditPlanHelp:
    "They can ask to add a task to the routine. You decide each request in More.",
  canSeeTrends: "Can see trends",
  canSeeTrendsHelp: "They can open the Trends screen.",
  canSeeOtherShifts: "Can see other shifts' tasks",
  canSeeOtherShiftsHelp: "They can read task lists for shifts they are not on.",
  canVerifyMedication: "Can confirm medication given",
  canVerifyMedicationHelp: "They can mark a medication task as confirmed.",
  // Handoff parts (R5.12, R20.1)
  handoffPartsHeading: "What they see in a handoff",
  handoffPartsHelp:
    "The note written for them, tasks added to their shift, and any safety incident always reach them. Choose which of these other parts they also see.",
  taskSummary: "Task summary",
  taskSummaryHelp: "What was done in the shift, with statuses.",
  goodMoments: "Good moments",
  goodMomentsHelp: "Positive moments recorded in the shift.",
  incidentDetails: "Incident details",
  incidentDetailsHelp: "Details of incidents and their ABC summaries.",
  // Actions
  save: "Save",
  saving: "Saving",
  saved: "Saved.",
  defaultsNote: "These are proposals. Nishita confirms the defaults.",
} as const;

export const MEMBER_LABELS = {
  heading: "Members and invites",
  membersHeading: "Members",
  you: "You",
  joined: "Joined",
  medicationYes: "Can confirm medication given",
  medicationNo: "Cannot confirm medication given",
  roleSelectLabel: "Role",
  ownRoleLocked: "You cannot change your own role.",
  saveRole: "Save role",
  savingRole: "Saving",
  roleSaved: "Role saved.",
  removeButton: "Remove",
  removeAsk: "Remove this person from the care circle?",
  removeExplain:
    "They lose access right away. What they recorded stays in the record with their name.",
  removeConfirm: "Yes, remove",
  removeCancel: "Keep in care circle",
  removing: "Removing",
  removed: "Removed.",
  openInvitesHeading: "Open invite links",
  noOpenInvites: "No open invite links.",
  invitedAs: "Invited as",
  expires: "Expires",
  cancelInvite: "Cancel link",
  cancelingInvite: "Cancelling",
  cancelInviteName: "Cancel invite link",
  noMembers: "No other members yet.",
  accessSettings: "Access settings",
} as const;

export const INVITE_FORM_LABELS = {
  heading: "Invite someone",
  intro:
    "Make a link for one person. The link works once and stops working after 7 days. You send it yourself. The app does not send email.",
  emailLabel: "Their email address",
  emailHelp: "They must use this same address when they create their account.",
  roleLabel: "Role",
  roleHelp:
    "Owners manage members and consent. Family caregivers and professional helpers record care.",
  createButton: "Create invite link",
  creating: "Creating",
  linkHeading: "Invite link",
  linkNote:
    "This link is shown once. Copy it now and send it to the person. It stops working after 7 days or after it is used.",
  copy: "Copy link",
  copied: "Copied",
  copyFailed: "Could not copy. Select the link and copy it by hand.",
  another: "Make another link",
} as const;

export const CONSENT_LABELS = {
  heading: "Consent",
  intro:
    "This records who agreed to use this app for the person receiving care. Saving adds a new record. The earlier one is kept in the history.",
  noneYet: "No consent has been recorded yet.",
  currentHeading: "Current record",
  decisionMakerLegend: "Who gave consent",
  decisionMaker: {
    person: "The person receiving care",
    legal_decision_maker: "A legal decision maker for the person",
  },
  assentLegend: "The person's own response",
  assentHelp: "Record what happened when the person was asked.",
  assent: {
    given: "The person agreed",
    declined: "The person said no",
    not_feasible: "It was not possible to ask",
    not_asked: "The person was not asked",
  },
  purposesLegend: "What the care circle may use the record for",
  purposeCare: "Coordinating care across the care circle",
  purposeGuidance:
    "Personalized guidance. Uses only the profile details the owner allows.",
  optionalLegend: "Optional. Off unless you turn them on.",
  aiAssistance: "Allow AI assistance",
  aiAssistanceHelp:
    "AI assistance is optional and off until you turn it on. When off, guidance shows general information only.",
  // Draft added 2026-11-27 at Suchith's request, reworded after Yash's review of #72. Neutral on
  // purpose: it says what happens either way, does not push the owner to turn AI on, and promises
  // no feature. Needs Nishita's approval.
  aiAssistanceChoiceNote:
    "The app works with this off. AI features are not available yet. You can change this at any time.",
  trends: "Share counts without names",
  trendsHelp:
    "The project team sees these counts, with names and details removed, for review.",
  dateLabel: "Date of consent",
  save: "Save consent",
  saving: "Saving",
  saved: "Consent saved.",
  yes: "Yes",
  no: "No",
  recordedOn: "Date of consent",
  purposesShort: "Care coordination",
  purposesGuidance: "Personalized guidance",
  aiShort: "AI assistance",
  trendsShort: "Counts shared without names",
  chooseOne: "Choose one.",
  dateRequired: "Enter the date.",
} as const;

export const AUDIT_LABELS = {
  heading: "Activity log",
  intro:
    "Who did what, and when, in this care circle. It shows the kind of action, not the text that was written.",
  empty: "Nothing has been logged yet.",
  whenColumn: "When",
  whoColumn: "Who",
  whatColumn: "What happened",
  unknownPerson: "A person who is no longer in the care circle",
  system: "The app",
  showingLatest: "Showing the latest entries.",
  actions: {
    sign_in: "Signed in",
    member_invited: "Made an invite link",
    invite_accepted: "Joined the care circle",
    invite_cancelled: "Cancelled an invite link",
    member_removed: "Removed a member",
    role_changed: "Changed a member's role",
    consent_changed: "Saved consent",
    profile_edited: "Edited the profile",
    clinician_instruction_edited: "Edited a care instruction",
    medication_administration_verified: "Confirmed a medication entry",
    handoff_submitted: "Sent a handoff",
    handoff_read: "Read a handoff",
    carried_over_closed: "Closed a carried-over item",
    handoff_profile_note_saved: "Saved a handoff note for the profile",
    handoff_profile_note_decided: "Decided on a handoff note for the profile",
    guidance_requested: "Asked for guidance",
    suggestion_accepted: "Accepted a suggestion",
    suggestion_rejected: "Did not accept a suggestion",
    routine_template_saved: "Saved the routine",
    intake_submitted: "Sent the intake for review",
    intake_fields_confirmed: "Confirmed details from the intake",
    doctor_visit_confirmed: "Confirmed a doctor visit",
    demo_seeded: "Demo data was reset",
  },
  otherAction: "Other change",
} as const;

/** Wording for each error code that the member and consent routes return. */
export const OWNER_ERRORS = {
  ACCESS_DENIED:
    "You don't have access to this. Ask the owner of your care circle.",
  SESSION_EXPIRED:
    "Your session ended. Sign in again to keep going. What you typed is kept.",
  AUTH_UNAVAILABLE:
    "Sign-in is not available right now. Try again in a moment.",
  EMAIL_INVALID: "Enter an email address like name@example.com.",
  ROLE_NOT_ALLOWED: "Choose owner, family caregiver or professional helper.",
  LAST_OWNER:
    "A care circle needs at least one owner. Make someone else an owner first.",
  VERSION_CONFLICT:
    "Someone else saved a change while this page was open. Reload the page to see it, then try again.",
  CONSENT_DATE_FUTURE: "Choose today or an earlier date.",
  INVITE_NOT_OPEN:
    "This invite link was already used or cancelled. Reload the page to see the list.",
  // Draft wording, Nishita approves.
  MEMBER_IN_THIS_CIRCLE: "This person is already in your care circle.",
  MEMBER_IN_OTHER_CIRCLE:
    "This person is part of another care circle, so no invite link was made.",
  NO_PROFILE: "Add the person's preferred name first, then try again.",
  RECOMMENDER_MISSING: "Enter who recommended it and the date.",
  RECOMMENDED_ON_FUTURE: "The date recommended cannot be in the future.",
  MEDICATION_ENTRY_OFF:
    "Medication entries cannot be added or changed in this version.",
  // Task 2.5 (clinician-recommended items). Drafts, Nishita approves.
  RECOMMENDATION_KIND_REQUIRED: "Choose what kind of item this is.",
  RECOMMENDATION_TITLE_REQUIRED:
    "Add a short name for this item, up to 120 characters.",
  RECOMMENDATION_DETAILS_TOO_LONG: "Details can be up to 2000 characters.",
  RECOMMENDATION_MEDICATION_WORDS:
    "Medication information belongs in Care instructions, entered from the care team.",
  RECOMMENDATION_DECIDED:
    "This item was already decided. Reload the page to see it.",
  RECOMMENDATION_TIME_REQUIRED: "Choose when in the day this happens.",
  RECOMMENDATION_SHIFT_NAME: "A named shift needs its name.",
  RECOMMENDATION_DATES_INVALID: "The end date is before the start date.",
  TASK_DETAILS_TOO_LONG: "Extra details can be up to 2000 characters.",
  // Draft for Nishita (review on #115): a diagnosis or a stage typed in a task's extra details.
  DIAGNOSIS_WORDS:
    "A diagnosis or a stage does not belong here. Write what helps with the task instead.",
  // Draft for Nishita (review on #3): extra details reached a medication task (S-4). The screens
  // hide the box for a medication task, so this is a backstop.
  DETAILS_ON_MEDICATION_TASK:
    "Medication tasks have no extra details. Remove the details, or leave this task as not medication.",
  ANSWERS_INVALID:
    "Check the answers and try again. Each answer is short text.",
  PREFERRED_NAME_INVALID:
    "The preferred name goes in the first section, up to 60 characters.",
  PREFERRED_NAME_REQUIRED:
    "Add the person's preferred name in the first section, then send.",
  ROUTINE_INVALID:
    "Each task needs a name and a time of day. A time, if you add one, looks like 08:30.",
  NOTHING_TO_SUBMIT: "There is nothing new to send.",
  // Draft for Nishita (review on #121): a step 1 section after step 1 is sent.
  STEP1_CLOSED:
    "Step 1 is already sent. Change these details in Profile, under More.",
  // Draft for Nishita (option B, review on #113).
  STEP1_INCOMPLETE: "Fill in all of step 1 before you save. Then try again.",
  OWNER_CREATES_PROFILE:
    "The owner needs to send the intake first. That starts the person's profile.",
  NOT_A_DRAFT:
    "This is not a draft any more. Reload the page to see the latest.",
  AVAILABILITY_INVALID: "Choose days and times like 07:00 to 11:00.",
  LIMITS_TOO_LONG: "Keep limits short, up to 500 characters.",
  OWNER_MUST_ACTIVATE:
    "Only the owner can turn on the routine from the intake.",
  // Task 2.13 (requests to add a task). Drafts, Nishita approves.
  TASK_REQUEST_LIMIT:
    "You have 20 requests waiting for the owner. Wait for the owner to decide them.",
  TASK_REQUEST_DECIDED:
    "This request was already decided. Reload the page to see it.",
  NO_ACTIVE_ROUTINE:
    "Turn on a daily routine first, under More, then add the task.",
  BAD_REQUEST: "Check what you entered and try again.",
  SAVE_FAILED: "We could not save that. Try again.",
  ACCESS_SETTINGS_FAILED: "The access settings could not be saved.",
} as const;
export type OwnerErrorCode = keyof typeof OWNER_ERRORS;

/**
 * The member routes answer a missing or forbidden record with 403 ACCESS_DENIED. The task entry
 * route (2.2) answers the same case with 404 NOT_FOUND. Both are fine for E-3 (the person cannot
 * tell the two apart), and the screens show the same text for both.
 */
export function ownerErrorText(code: unknown): string {
  if (code === "NOT_FOUND") return OWNER_ERRORS.ACCESS_DENIED;
  return typeof code === "string" && code in OWNER_ERRORS
    ? OWNER_ERRORS[code as OwnerErrorCode]
    : OWNER_ERRORS.SAVE_FAILED;
}
