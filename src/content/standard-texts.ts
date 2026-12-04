/**
 * Shared standard wording and enum labels (task 0.4).
 *
 * Rules (design, "Frontend Design: Shared constants"):
 * - Components import these constants. They never write this text inline.
 * - Every text starts as "draft" (`{ text, source, status: "draft" }`). Nishita approves the
 *   wording. Use approved() only after she has approved that exact text. 18 texts below
 *   were approved on 2026-11-25 (docs/decisions/approved-wording-2026-11-25.md); later
 *   additions stay draft until she approves them.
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

/** Wording Nishita approved (docs/decisions/approved-wording-2026-11-25.md). */
const approved = (text: string, source: string): StandardText => ({
  text,
  source,
  status: "approved",
});

export const STANDARD_TEXTS = {
  guidanceDisclaimer: approved(
    "This is general information only, not medical advice or diagnoses. You make the care decisions. In an emergency, call 911.",
    "R7.10, requirements section 8.1",
  ),
  // The escalation notice is two lines (Nishita, 2026-11-25). Both show together until the
  // red-flag rules (OI-1) say which line a rule shows.
  escalationEmergency: approved(
    "In danger or badly hurt? Call 911 now.",
    "S-3, R7.9, R14.6",
  ),
  escalationUrgent: approved(
    "Sudden change, a fall, new confusion, wandering off, or a medication worry? Call the person's clinician right away.",
    "S-3, R7.9, R14.6",
  ),
  demoBanner: approved(
    "Fictional demo data. Not medical advice.",
    "R12.4, R3.6",
  ),
  tagsNote: approved("Tags organize notes. They are not diagnoses.", "R6.5"),
  trendNote: approved(
    "Trends are based on what caregivers recorded. They do not diagnose or explain why something changed.",
    "R8.6, S-11",
  ),
  medicationUncertainty: approved(
    "Follow your care plan or contact the prescriber or pharmacist.",
    "R4.13, R8.1 carried-over medication items, S-4",
  ),
  generalGuidanceOnly: approved("General guidance only", "R7.8, OD-29"),
  // R16.6 (task 3.12): the preparation task and the "Who is with me next" card are an idea being
  // tested, never a claim that it reduces anxiety. Draft until Nishita approves the wording.
  prepHypothesis: {
    text: "This is an idea we are testing. No study has shown that it helps.",
    source: "R16.6, design shift_prep_tasks",
    status: "draft",
  },
  // Shown when no approved card matches and the "no approved match" card is not approved yet (4.3).
  noApprovedMatch: {
    text: "No approved guidance matches this situation yet. Safety and escalation information is below.",
    source: "R7.4, OI-1",
    status: "approved",
  },
  notEnoughEntries: approved("Not enough entries to show a trend", "R8.9"),
  // Shown with every AI-written summary, suggestion or trend text. Nishita approved this exact
  // wording on 2026-11-28 (docs/decisions/ai-uses.md, OD-43). Used by the Trends screen (R8.14).
  aiSuggestiveLabel: approved(
    "This is suggestive and AI generated, not medical advice",
    "R8.14, OD-43, docs/decisions/ai-uses.md",
  ),
  notSavedYet: approved("Not saved yet", "E-4"),
  judgmentalWordPrompt: approved(
    "Could you describe what you saw or heard instead? You can still save it as it is.",
    "R6.6",
  ),
  fourChecksHeading: approved("Things to check", "R6.9, R14.5, OD-21"),
  fourChecksSavedLabel: approved("Things I checked", "R6.9, R6.1"),
  fourChecksHelper: approved(
    "Ideas that could help. Tick any that fit, or add your own.",
    "R6.9, OD-21",
  ),
  // Option (b), approved by Nishita on 2026-11-30 (blockers pack 2), for every place the four
  // checks appear.
  fourChecksClinicianStep: approved(
    "If a change is new or sudden, contact the person's clinician.",
    "OD-21, literature review V2, design Guidance Design",
  ),
  careInstructionsSource: approved(
    "Entered from clinician or care team",
    "R3.5, R13.5",
  ),
  carriedOverHeading: approved("Carried over", "R5.8, OD-27"),
  markReadButton: approved("I've read this", "R5.9, OD-27"),
  // Draft until Nishita approves this exact text (review on #120): OD-38 (2026-11-25) approves having
  // the line, and no decision record has its wording yet. Shown on the Today and Tasks screens
  // (R4.16 names the day screen; Nishita to confirm both).
  fewerTasksLine: {
    text: "A day with fewer tasks done can still be a good day.",
    source: "R4.16, OD-38",
    status: "draft",
  },
  // Task 4.5 and 3.3. Neutral on purpose: a tip and what happened next are shown side by side,
  // never as cause and result (R7.11, R14.8). No "worked", "result" or "effective" in this flow.
  // Approved by Nishita on 2026-11-30 (blockers pack 2). "Record what happened" and the
  // "afterwards" prompt were dropped there: "Did it help?" covers them.
  tipTriedButton: approved("I tried this", "R14.8, design Log a moment"),
  // Nishita, 2026-12-02: "Tried:" (was "You tried:"), because other caregivers read the moment too.
  tipTriedLine: approved(
    "Tried:",
    "R7.11, design Turning guidance into an ABC entry",
  ),
  // Log a moment (task 3.3, OD-44). Approved with R14.19 on 2026-11-29 and R14.17.
  logMomentIntro: approved(
    "Save a hard moment or a good one. You can add more later.",
    "R14.19, OD-44",
  ),
  notEveryIdeaWorks: approved(
    "Not every idea works. That does not mean you did something wrong.",
    "R14.17",
  ),
  // Named in R14.5, R14.6, R14.11 and R14.17; the exact wording is for Nishita to confirm.
  dangerQuestion: {
    text: "Is anyone in danger?",
    source: "R14.5, R14.6",
    status: "draft",
  },
  whatHelped: {
    text: "What helped?",
    source: "R14.11",
    status: "draft",
  },
  didItHelp: {
    text: "Did it help?",
    source: "R14.17",
    status: "draft",
  },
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
  // "Did it help?" in Log a moment shows calmer, about the same, more upset and not sure (R14.17).
  // "Calmer" is stored as more_comfortable. The other two older values are kept for past records.
  abcOutcome: {
    more_comfortable: "Calmer",
    about_the_same: "About the same",
    more_upset: "More upset",
    not_sure: "Not sure",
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
  // Approved by Nishita on 2026-11-28 (docs/decisions/blockers-answers-2026-11-28.md). Only the
  // words change; the keys are the database values of `not_done_choice`.
  notDoneChoice: {
    tired: "Tired",
    in_pain: "In pain or uncomfortable",
    not_interested: "Did not want to right now",
    confused_by_steps: "The steps were hard to follow",
    too_noisy: "Too noisy or busy",
    other: "Something else",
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
