/**
 * Wording for Log a moment (task 3.3, OD-44). Drafts: Nishita approves the final text. The approved
 * standard texts (the safety notice, the intro line, `tipTriedButton`, `tipTriedLine`, the four checks
 * heading, helper and clinician line, "Not every idea works", the disclaimer) come from
 * standard-texts.ts and are not repeated here. No "What happened?" heading (R6.12).
 */
export const MOMENT_LABELS = {
  // Approved in #103 ("Log a moment" replaces "What's happening?").
  openButton: "Log a moment",
  title: "Log a moment",
  close: "Close",
  hardMoments: "A hard moment",
  goodMoments: "A good moment",
  more: "More",
  fewer: "Fewer",
  dangerYes: "Yes",
  dangerNo: "No",
  dangerYesLine: "Get help first. Then come back to this.",
  wordsLabel: "A few words (optional)",
  wordsHelp: "What did you see or hear?",
  wordsSave: "Save these words",
  loading: "Opening",
  saving: "Saving",
  saved: "Saved",
  savedLine: "Saved. You can close this or add more.",
  toFinishLine: "Saved as to finish. You can add details now or later.",
  tipsHeading: "Ideas to try",
  tipsLoading: "Looking for ideas",
  tipsForChoice: "Tap a hard moment or write a few words to see ideas.",
  tipsUnavailable:
    "Ideas are not available right now. The safety information above still applies.",
  detailsHeading: "Add more (optional)",
  before: "Before",
  beforeHelp: "What was going on just before?",
  after: "After",
  afterHelp: "What did you see or hear after?",
  helpedHelp: "For example: we looked at old photos together.",
  somethingElse: "Something else",
  somethingElseNote: "What else? (a few words)",
  saveDetails: "Save details",
  detailsSaved: "Details saved.",
  clearTip: "Not this one",
  toFinishHeading: "Moments to finish",
  toFinishOpen: (when: string, what: string) => `${when}: ${what}`,
  toFinishNoTag: "A moment",
  newMoment: "Log a new moment",
  saveError:
    "We could not save that. Check your connection and try again. What you typed is still here.",
  versionConflict:
    "Someone changed this moment since you opened it. Close it and open it again to see their change.",
  signedOut: "Your session ended. Sign in again. What you typed is still here.",
  notMember:
    "You are not part of a care circle. Please reach out to the owner for access.",
  loadError: "We could not open this. Try again.",
} as const;

/**
 * Items under each of the four checks (R6.9). Drafts for Nishita. Words reused from her approved
 * "What got in the way?" list where they fit. The keys are saved in abc_cause_checks.item_key; each
 * area also has "Something else" (`other`) with a short note. These are prompts, never a cause.
 */
export const FOUR_CHECK_ITEMS = {
  body: [
    { key: "tired", label: "Tired" },
    { key: "in_pain", label: "In pain or uncomfortable" },
  ],
  needs: [
    { key: "hungry_or_thirsty", label: "Hungry or thirsty" },
    { key: "needs_the_toilet", label: "Needs the toilet" },
    { key: "wants_company", label: "Wants company" },
  ],
  surroundings: [
    { key: "too_noisy", label: "Too noisy or busy" },
    { key: "too_hot_or_cold", label: "Too hot or cold" },
    { key: "new_place_or_people", label: "New place or new people" },
  ],
  approach: [
    { key: "steps_hard_to_follow", label: "The steps were hard to follow" },
    { key: "felt_rushed", label: "Felt rushed" },
  ],
} as const;
