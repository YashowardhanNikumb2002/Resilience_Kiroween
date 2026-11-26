/**
 * Shared standard wording and enum labels (task 0.4).
 *
 * Rules (design, "Frontend Design: Shared constants"):
 * - Components import these constants. They never write this text inline.
 * - Every text starts as "draft". Nishita approves the wording. Change a status to
 *   "approved" only after she has approved that exact text.
 * - Keep wording plain (about 8th grade or lower), kind, and free of diagnosis,
 *   cause claims and promises. Follow .kiro/steering/terminology-and-copy.md.
 * - Use only syntax that Node can run by erasing types (no enums, no imports), so
 *   `npm run texts:report` can read this file directly.
 */

export type TextStatus = "draft" | "approved";

export interface StandardText {
  text: string;
  /** Where the requirement for this text comes from. */
  source: string;
  status: TextStatus;
}

const draft = (text: string, source: string): StandardText => ({
  text,
  source,
  status: "draft",
});

export const STANDARD_TEXTS = {
  guidanceDisclaimer: draft(
    "This is general information to support your own judgment. It is not medical advice and does not diagnose. For sudden changes or safety concerns, contact the person's clinician or emergency services.",
    "R7.10, requirements section 8.1",
  ),
  escalationNotice: draft(
    "Sudden change, possible injury, medication concern or immediate danger: contact the clinician or emergency services now.",
    "S-3, R7.9, R14.6",
  ),
  demoBanner: draft("Fictional demo data. Not medical advice.", "R12.4, R3.6"),
  tagsNote: draft("Tags organize notes. They are not diagnoses.", "R6.5"),
  trendNote: draft(
    "Trends are descriptive and do not show cause and effect.",
    "R8.6, S-11",
  ),
  medicationUncertainty: draft(
    "Follow your care plan or contact the prescriber or pharmacist.",
    "R4.13, R8.1 carried-over medication items, S-4",
  ),
  generalGuidanceOnly: draft("General guidance only", "R7.8, OD-29"),
  notEnoughEntries: draft("Not enough entries to show a trend", "R8.9"),
  notSavedYet: draft("Not saved yet", "E-4"),
  judgmentalWordPrompt: draft(
    "Could you describe what you saw or heard instead? You can still save it as it is.",
    "R6.6",
  ),
  fourChecksHeading: draft(
    "Possible causes I checked (not a finding)",
    "R6.9, R14.5, OD-21",
  ),
  fourChecksClinicianStep: draft(
    "A new or sudden change means contacting the person's clinician.",
    "OD-21, literature review V2, design Guidance Design",
  ),
  careInstructionsSource: draft(
    "Entered from clinician or care team",
    "R3.5, R13.5",
  ),
  carriedOverHeading: draft("Carried over", "R5.8, OD-27"),
  markReadButton: draft("I've read this", "R5.9, OD-27"),
} as const satisfies Record<string, StandardText>;

export type StandardTextKey = keyof typeof STANDARD_TEXTS;

/**
 * Enum labels. The keys are the database values. Nishita owns the final wording
 * (design OI-13). Labels must stay neutral: no "refused", "failed" or
 * "noncompliant" (R4.10).
 */
export const LABELS = {
  taskStatus: {
    completed: "Completed",
    offered: "Offered",
    declined: "Declined",
    postponed: "Postponed",
    not_attempted: "Not attempted",
    needs_follow_up: "Needs follow-up",
  },
  supportLevel: {
    independent: "Independent",
    verbal_cue_or_reassurance: "Verbal cue or reassurance",
    visual_cue_or_setup: "Visual cue or setup",
    partial_physical_assistance: "Partial physical assistance",
    full_assistance: "Full assistance",
  },
  /** Plain-language meaning of each support level (case study, section 6.2). */
  supportLevelHelp: {
    independent: "Person completed the activity without added help.",
    verbal_cue_or_reassurance:
      "Needed spoken guidance, a reminder, or supportive conversation.",
    visual_cue_or_setup:
      "Needed objects arranged, a demonstration, or visual guidance.",
    partial_physical_assistance: "Caregiver helped with part of the task.",
    full_assistance: "Caregiver provided most or all physical help.",
  },
  medicationEntryType: {
    scheduled_reminder: "Scheduled reminder",
    willingness_observation: "Observation about willingness",
    administration_verified: "Administration verified by a caregiver",
  },
  abcOutcome: {
    more_comfortable: "More comfortable",
    still_distressed: "Still distressed",
    declined_help: "Declined help",
    needs_follow_up: "Needs follow-up",
  },
  // The four checks (R6.9). Keys match the cause_check_area enum. Draft labels from R6.9.
  causeCheckArea: {
    body: "Their body",
    needs: "What they may need",
    surroundings: "Their surroundings",
    approach: "How the moment was going",
  },
  notDoneChoice: {
    tired: "Tired",
    in_pain: "In pain",
    not_interested: "Not interested",
    confused_by_steps: "Confused by the steps",
    too_noisy: "Too noisy",
    other: "Other",
  },
  informationLabel: {
    recorded: "Recorded",
    pattern_noticed: "Pattern noticed",
    suggestion: "Suggestion",
  },
  role: {
    owner: "Owner",
    family_caregiver: "Family caregiver",
    professional_helper: "Professional helper",
  },
  trend: {
    up: "More independence this week",
    same: "About the same as last week",
    more_support: "More support used this week",
  },
} as const;

export type TaskStatus = keyof typeof LABELS.taskStatus;
export type SupportLevel = keyof typeof LABELS.supportLevel;
export type MedicationEntryType = keyof typeof LABELS.medicationEntryType;
export type AbcOutcome = keyof typeof LABELS.abcOutcome;
export type NotDoneChoice = keyof typeof LABELS.notDoneChoice;
export type InformationLabel = keyof typeof LABELS.informationLabel;
export type CircleRole = keyof typeof LABELS.role;
export type TrendLabel = keyof typeof LABELS.trend;

/**
 * Behavior tags (R6.4, R14.18). Tags describe what was observed. They are not diagnoses.
 * Keys match public.behavior_tags (task 3.1); a database test checks the two lists agree.
 * The "medication_declined" label is an interim change from "medication refusal"
 * and waits for Nishita's confirmation (design OI-13).
 */
export const BEHAVIOR_TAGS = {
  agitation: { label: "Agitation", polarity: "concern" },
  repeated_questions: { label: "Repeated questions", polarity: "concern" },
  wandering_or_exit_seeking: {
    label: "Wandering or exit-seeking",
    polarity: "concern",
  },
  distress_during_hygiene: {
    label: "Distress during hygiene",
    polarity: "concern",
  },
  sleep_or_late_day_changes: {
    label: "Sleep or late-day changes",
    polarity: "concern",
  },
  communication_frustration: {
    label: "Communication frustration",
    polarity: "concern",
  },
  medication_declined: { label: "Medication declined", polarity: "concern" },
  changes_around_meals_or_activities: {
    label: "Changes around meals or preferred activities",
    polarity: "concern",
  },
  successful_reassurance: {
    label: "Successful reassurance",
    polarity: "positive",
  },
  enjoyable_activity: { label: "Enjoyable activity", polarity: "positive" },
  // R14.18 (OD-38): two more positive tags. Draft labels, Nishita's wording (OI-13).
  felt_close: { label: "Felt close", polarity: "positive" },
  shared_a_laugh: { label: "Shared a laugh", polarity: "positive" },
} as const;

export type BehaviorTagKey = keyof typeof BEHAVIOR_TAGS;
