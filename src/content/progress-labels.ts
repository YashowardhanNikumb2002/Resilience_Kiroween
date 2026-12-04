/**
 * Wording for the Trends screen at /progress (task 5.2, R8, R8.14 to R8.21, OD-46).
 *
 * Everything here is DRAFT until Nishita approves it: the section titles, the fixed sentences,
 * the time-of-day bands and the suggestion lines. The approved texts (the R8.9 "not enough
 * entries" text, the trend note R8.6, the guidance disclaimer, the AI label and the carried-over
 * heading) come from standard-texts.ts and are not repeated here.
 *
 * Rules for every line (product-safety, terminology-and-copy):
 * - Say what was recorded. No cause, condition, stage, score, ranking or streak (R8.5, R8.18).
 * - Declined and offered tasks are the person's own choices (R8.15).
 * - A tip followed by a calmer moment is "recorded as calmer afterwards" and "seen together",
 *   never a tip that worked (R7.11, R14.8).
 * - Support level is shown per task only, never counted across tasks (R4.9).
 *
 * The fixed sentences use placeholders that the server fills after the text is built, so the same
 * text can later come from the AI call without the provider seeing a name (design "AI week
 * summary", step 8): `{person}` is the person's preferred name and `{task:<key>}` a task name.
 */
const count = (n: number, one: string, many: string) =>
  n === 1 ? `1 ${one}` : `${n} ${many}`;
/** "A", "A and B", "A, B and C". */
const listWords = (items: string[]) =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const wasWere = (n: number, one: string, many: string) =>
  n === 1 ? `1 ${one} was` : `${n} ${many} were`;

/**
 * The caveat after "Times of day" text (draft, Nishita): seen together, not explained.
 * 2026-12-03 (Yash, with Kiro): was "They may not be connected, and this does not explain why.",
 * which Nishita's review called dry; "They" also had no clear referent.
 * 2026-12-03, Nishita's answer on the review page, her words: "This is only to show when thing
 * happened, it does not explain causes." Kiro fixed "thing" to "things" and the comma to a full
 * stop. She confirms.
 */
const TIMES_OF_DAY_CAVEAT =
  "This is only to show when things happened. It does not explain causes.";

/**
 * How the screen and the AI call the days a trend covers, instead of "the period" (Nishita,
 * 2026-12-03: "not sure what it refers to"). Code fills this in; the AI is given these exact
 * words and told never to write "period". Draft for Nishita.
 */
export function periodWords(days: number): string {
  return days === 7 ? "this week" : `the last ${days} days`;
}

/** "this week" or "in the last 14 days": the phrase after a count, as in "3 of 9 not done ...". */
export function periodPhrase(days: number): string {
  return days === 7 ? "this week" : `in the last ${days} days`;
}

/** The time-of-day groups of the routine (task_time_group, without named shifts). */
export type TimeBandKey = "morning" | "afternoon" | "evening";

export const PROGRESS_LABELS = {
  /** The tab is "Trends" (OD-45); the route stays /progress. */
  title: "Trends",
  periodLabel: "Period",
  periods: [
    { days: 7, label: "Last 7 days", short: "7 days" },
    { days: 14, label: "Last 14 days", short: "14 days" },
    { days: 30, label: "Last 30 days", short: "30 days" },
  ],
  // ---- Section titles (draft, Nishita) -------------------------------------------------------
  /** 2026-12-03, Nishita: "A summary of {time period}". Was "The week in short" / "The last 14 days in short". */
  summaryTitle: (days: number) => `A summary of ${periodWords(days)}`,
  wentWellTitle: "What went well",
  needsChangeTitle: "What might need a change",
  timesOfDayTitle: "Times of day",
  // ---- Charts (draft, Nishita; 2026-12-04) -----------------------------------------------------
  highlightsTitle: "Highlights",
  dayByDayTitle: "Day by day",
  dayByDayText: "Tasks completed and not completed each day.",
  showAsList: "Show as a list",
  /** Under the summary strip. "Steady" always comes with this definition. */
  steadyMeans:
    "Steady means most tasks were completed and there were no hard moments.",
  stripLegend: {
    steady: "Steady",
    less: "Less settled",
    none: "Nothing recorded",
  },
  stripLabel: "Each day, by part of the day",
  chartCompleted: "Completed",
  chartIncomplete: "Not completed",
  chartGood: "Good moments",
  chartHard: "Hard moments",
  /** The note above the day bars when one day had no completed tasks. */
  noneCompletedCallout: (day: string) => `${day}: none could be completed`,
  taskStripLabel: "Each day for this task",
  taskStripLegend: {
    c: "Completed",
    x: "Not completed",
    n: "Nothing recorded",
  },
  goodDaysLabel: "Good moments each day",
  /** Screen-reader text for a chart (the list under "Show as a list" has the same numbers). */
  chartAria: (what: string) =>
    `Chart: ${what}. The same numbers are in the list below.`,
  /** While the four sections are written (draft, Nishita). Read out once by screen readers. */
  loadingStatus: "Loading the trends for this period.",
  /** On each section's loading card (draft, Nishita). */
  loadingSection: "Getting this part ready. It can take a few seconds.",
  /** Test-only button (AI_TRENDS_REGENERATE); never on the release site. */
  regenerateButton: "Write the AI summary again",
  regenerateNote:
    "Testing only. This skips the saved summary and makes a new AI request.",
  // ---- Details under an AI pattern (task 5.3; draft, Nishita) --------------------------------
  // Built by code from the claim the server checked, never by the model (claim-words.ts).
  patternHeading: "Pattern noticed",
  patternBasedOn: "What it is based on",
  patternCount: (subject: "task_entries" | "moments", n: number | null) =>
    subject === "task_entries"
      ? n === null
        ? "Task days where:"
        : `${count(n, "task day", "task days")} where:`
      : n === null
        ? "Moments where:"
        : `${count(n, "moment", "moments")} where:`,
  patternCondition: (field: string, values: string[]) =>
    `${field}: ${values.join(" or ")}`,
  patternAfter: (subject: "task_entries" | "moments", what: string) =>
    `Earlier the same day, ${subject === "task_entries" ? "a task" : "a moment"} with ${what}`,
  patternCompare: (
    other: string,
    subject: "task_entries" | "moments",
    n: number,
  ) =>
    `${other}: ${subject === "task_entries" ? count(n, "task day", "task days") : count(n, "moment", "moments")}`,
  patternCompareOther: {
    time_group: "Other parts of the day",
    task: "Other tasks",
    status: "Other task states",
    not_done_choice: "Other reasons",
    moment_polarity: "Other kinds of moment",
    moment_tag: "Other tags",
    outcome: "Other outcomes",
    tip_tried: "The other way round",
    weekday: "Other days of the week",
    after: "Without that earlier item",
  },
  patternFields: {
    time_group: "Part of the day",
    task: "Task",
    status: "What happened",
    not_done_choice: "What got in the way",
    moment_polarity: "Kind of moment",
    moment_tag: "Tag",
    outcome: "Afterwards",
    tip_tried: "A tip was tried",
    weekday: "Day of the week",
  },
  patternValues: {
    status: {
      completed: "Done",
      not_done: "Not done",
      own_choice: "{person}'s own choice",
    } as Record<string, string>,
    momentPolarity: {
      good: "Good moment",
      hard: "Hard moment",
      other: "Other moment",
    } as Record<string, string>,
    tipTried: { true: "Yes", false: "No" } as Record<string, string>,
  },
  patternDays: (days: string[]) => `Days: ${listWords(days)}`,
  patternRecordedBy: (names: string[]) => `Recorded by ${listWords(names)}`,
  // ---- When the AI summary was written, and the refresh (draft, Nishita) ----------------------
  writtenAt: (w: {
    day: "today" | "yesterday" | "date";
    date: string;
    time: string;
  }) => `AI summary written ${w.day === "date" ? w.date : w.day} at ${w.time}`,
  refreshButton: "Check for new entries",
  refreshing: "Checking",
  /** The chip on a section written by AI (task 5.3). Never shown on the fixed-sentence version. */
  aiChip: "Written by AI",
  // ---- Evidence drawer (R8.2, R8.7) ----------------------------------------------------------
  evidenceSummary: "See the entries",
  /** The drawer link under the week summary, as in the mockup (draft, Nishita). */
  evidenceSummaryBasedOn: "See what this is based on",
  evidenceHeading: "Entries behind this",
  evidenceNone: "No entries are linked to this.",
  recordedByOne: (name: string, when: string) => `${name}, ${when}`,
  someone: "Someone in the care circle",
  personFallback: "The person you care for",
  // ---- Who the screen is shared with (owner only, R8.13; draft, Nishita) ---------------------
  /** "Shared with Ruth and Noah", "Shared with Ruth, Noah and Sam". */
  sharedWith: (names: string[]) =>
    names.length === 0
      ? "Not shared with anyone else"
      : `Shared with ${
          names.length === 1
            ? names[0]
            : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
        }`,
  whoCanSee: "Who can see this",
  memberFallback: "a member",
  taskEntryLine: (task: string, status: string) => `${task}: ${status}`,
  /** The caregiver's own note under an entry (Nishita, 2026-12-03: "something else" is what the caregiver wrote). */
  noteLine: (text: string) => `Note: ${text}`,
  /** "Something else" with the note written under it: who wrote it and on which day. */
  noteBy: (name: string, day: string) => `${name}, ${day}`,
  moreNotes: (n: number) =>
    n === 1 ? "1 more note in the entries" : `${n} more notes in the entries`,
  supportLine: (level: string) => `Support: ${level}`,
  inTheWayLine: (choices: string) => `What got in the way: ${choices}`,
  momentGood: "A good moment",
  momentHard: "A hard moment",
  momentOther: "A moment",
  outcomeLine: (label: string) => `Afterwards: ${label}`,
  tipTriedEntry: "A tip was tried",
  urgentShownEntry: "The urgent safety notice was shown",
  carriedOpenLine: (task: string) => `${task}: still open`,
  carriedClosedLine: (task: string) => `${task}: closed`,
  handoffSubmittedEntry: "Handoff submitted",
  // ---- What might need a change --------------------------------------------------------------
  inTheWayHeading: "What got in the way",
  noReasonRecorded: "No reason was recorded.",
  suggestionSourceOwn: "Source: what your care circle recorded in this period.",
  suggestionSourceCard: (title: string) => `Source: ${title}.`,
  suggestionUncertainty:
    "This is an idea, not a sure thing. It may not fit every day. You decide.",
  tryInPlan: "Try this in the plan",
  tryInPlanHelp: "Opens the routine. Nothing changes until it is saved.",
  /** For a clinician-recommended or medication task: no suggestion, only this (R8.16). */
  careTeamLine: "Consider mentioning this to the care team if it continues.",
  /**
   * The care-team line on a meal or rest card (Nishita, round 2, 2026-12-03, option C), without
   * "if it continues". The line above is unchanged for medication and clinician tasks.
   */
  careTeamLineMeal: "Consider mentioning this to the care team.",
  nothingNeedsChange: "Nothing recorded in this period points to a change.",
  nothingWentWell: "Nothing in this period stood out yet.",
  // ---- Times of day --------------------------------------------------------------------------
  bands: {
    morning: "Morning",
    afternoon: "Afternoon",
    evening: "Evening",
  } satisfies Record<TimeBandKey, string>,
  /** Proposed boundaries (design "AI week summary", step 2). Nishita confirms. */
  bandHours: {
    morning: "Before 12 PM",
    afternoon: "12 PM to 5 PM",
    evening: "From 5 PM",
  } satisfies Record<TimeBandKey, string>,
  /**
   * One line per kind in each part of the day, always in this order (draft, Nishita). Words, not
   * marks to count, so older readers can compare the parts of the day (simplified 2026-12-02).
   * Zero reads "0 hard moments", in the same form, so the lines stay easy to compare.
   */
  bandLine: {
    good: (n: number) => count(n, "good moment", "good moments"),
    hard: (n: number) => count(n, "hard moment", "hard moments"),
    notDone: (n: number) => count(n, "task not done", "tasks not done"),
  },
  /**
   * The link that opens the bars and counts under the "Times of day" text (draft, Nishita,
   * 2026-12-03). The words come first; the numbers are one tap away.
   */
  timesOfDayNumbers: "See the numbers by part of the day",
  /** Marks the band with the most hard moments and tasks not done. */
  busiestTag: "Most hard moments and tasks not done",
  taskFallback: "A task",
  /** A band with no entries in this period (draft). */
  bandNothing: "Nothing recorded.",
  // ---- Fixed sentences (draft, Nishita; H1 to H5 in the decision record) ---------------------
  sentences: {
    tasksDone: (done: number, total: number) =>
      `${done} of the ${total} tasks recorded were completed.`,
    ownChoices: (n: number) =>
      `{person} chose not to do ${count(n, "task", "tasks")}, and that choice was respected.`,
    moments: (good: number, hard: number) =>
      `${count(good, "good moment", "good moments")} and ${count(hard, "hard moment", "hard moments")} were recorded.`,
    calmerAfterTip: (n: number) =>
      `After a tip was tried, ${wasWere(n, "hard moment", "hard moments")} recorded as calmer afterwards. This was seen together. It does not explain why.`,
    needsChangeCount: (n: number) =>
      `${n === 1 ? "One thing" : `${n} things`} might need a change. See below.`,
    tasksDoneTitle: "Tasks done",
    tasksDoneItem: (done: number) =>
      `${count(done, "task was", "tasks were")} completed.`,
    allRecordedDays: (taskKey: string, days: number) =>
      `{task:${taskKey}} was completed on all ${days} recorded days.`,
    ownChoicesTitle: "Own choices",
    goodMomentsTitle: "Good moments",
    goodMomentsItem: (n: number) =>
      `${wasWere(n, "good moment", "good moments")} recorded.`,
    mostOften: (tag: string) => `Most often: ${tag}.`,
    afterTipTitle: "After a tip",
    /**
     * The grey line under "After a tip" (draft, Nishita). 2026-12-03: was "It may help again.
     * It may not help every time." (Nishita's review: reads like a robot).
     */
    afterTipNote:
      "A calmer moment followed this tip before. It may not work every time.",
    /**
     * The grey line under "Own choices" (draft, Nishita). `{quote}` is the person's own
     * "what matters to me" profile field, added by the server after the AI boundary; it is
     * never part of the facts or of a model's output.
     */
    ownChoicesNote: 'What matters to {person}: "{quote}"',
    smoothTitle: "A smooth part of the day",
    smoothBand: (band: string, done: number) =>
      `In the ${band}, ${count(done, "task was", "tasks were")} completed and no hard moments were recorded.`,
    notDoneDays: (taskKey: string, days: number, total: number) =>
      `{task:${taskKey}} was not done on ${days} of ${total} recorded days.`,
    stillOpen: "It is still open.",
    carriedOnly: (taskKey: string) =>
      `{task:${taskKey}} was carried over and is still open.`,
    ownPatternSuggestion: (taskKey: string, days: number) =>
      `{task:${taskKey}} was completed on ${count(days, "recorded day", "recorded days")}. What was different on ${days === 1 ? "that day" : "those days"} may give an idea for how or when to offer it.`,
    busiestBand: (band: string) =>
      `Most hard moments and tasks not done were recorded in the ${band}. ${TIMES_OF_DAY_CAVEAT}`,
    /** Ends every "Times of day" text, fixed or AI; the server adds it after validation. */
    timesOfDayCaveat: TIMES_OF_DAY_CAVEAT,
    spreadAcrossDay:
      "Hard moments and tasks not done were recorded at different times of day.",
    noneInBands: "No hard moments or tasks not done were recorded.",
    bandInText: {
      morning: "morning",
      afternoon: "afternoon",
      evening: "evening",
    } satisfies Record<TimeBandKey, string>,
  },
  // ---- Counts-only view for a professional helper (R8.13) ------------------------------------
  comfortTitle: "Comfort and participation",
  continuityTitle: "Continuity",
  comfortObservations: "Comfort moments recorded",
  taskStatusHeading: "Tasks by status",
  handoffsSubmitted: "Handoffs submitted",
  handoffsRead: "Handoffs read",
  carriedOverClosed: "Carried-over items closed",
  countsOnlyTitle: "Counts only",
  countsOnlyBody:
    "You can see how many entries were recorded. The entries and who recorded them are shown to the owner and to family caregivers.",
  // ---- Notices -------------------------------------------------------------------------------
  noAccessTitle: "Trends are not shared with you",
  noAccessBody:
    "The owner of the care circle chooses who sees trends. Ask the owner if you would like to.",
  errorTitle: "Trends did not load",
  errorBody: "Check your connection and try again.",
  tryAgain: "Try again",
  notMemberTitle: "You are not in a care circle yet",
  notMemberBody: "Join a care circle to see its trends.",
} as const;

/** A section shows figures only from this many entries (OI-8, Nishita, #57). */
export const PROGRESS_MINIMUM_ENTRIES = 3;
/** A task counts in "What might need a change" when it was not done on this many days (R8.16). */
export const NEEDS_CHANGE_MIN_DAYS = 3;
/** At most this many items in "What went well" and "What might need a change" (design step 5). */
export const TREND_ITEMS_MAX = 4;
/** The periods the screen offers, in days. The database allows up to 93. */
export const PROGRESS_PERIOD_DAYS: readonly number[] =
  PROGRESS_LABELS.periods.map((p) => p.days);
export const PROGRESS_DEFAULT_DAYS = 7;
/**
 * Time-of-day boundaries in the circle's time zone, as minutes after midnight (design "AI week
 * summary", step 2; proposed, Nishita confirms): morning before 12:00, afternoon 12:00 to 17:00,
 * evening from 17:00.
 */
export const TIME_BAND_STARTS = { afternoon: 12 * 60, evening: 17 * 60 };
