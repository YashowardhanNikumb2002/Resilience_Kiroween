/**
 * Wording checks for text written by an AI model (design "P1 AI path", step 5, and "AI week
 * summary", step 6; R8.18, S-2, S-4, S-7, S-8). One shared file, so the week summary (task 5.3)
 * and later AI paths (task 4.10 and P1 guidance) use the same lists.
 *
 * DRAFT: Nishita approves these lists (design: "Pattern lists live in one file, are approved by
 * Nishita"). They are a safety net, not proof that a text is safe. A text that matches any
 * pattern is not shown; the screen uses its fixed sentences instead.
 *
 * Rules for this file:
 * - Patterns are case-insensitive regular expressions, matched anywhere in the text.
 * - Use only syntax that Node can run by erasing types (no enums, no imports), so a script such
 *   as the library check can import it later, like standard-texts.ts.
 * - Patterns err on the side of rejecting. A false rejection only means the fixed sentence shows.
 * - The groups have no descriptions as strings on purpose: the wording scan reads every string
 *   in src/, and these lists name the words that are not allowed.
 */
export type AiPatternGroup = { id: string; patterns: RegExp[] };

/** For any text an AI model writes in this app (the `validateAiOutput` lists of the design). */
export const AI_OUTPUT_PATTERNS: AiPatternGroup[] = [
  {
    // Diagnosis, stage, condition or prognosis (S-2, S-13).
    id: "condition-claims",
    patterns: [
      /\bdiagnos/i,
      /\bstages?\b/i,
      /\bprogression\b/i,
      /\bcaused by the disease\b/i,
      /\bsymptoms? of\b/i,
      /\bprognosis\b/i,
      /\bdementia is\b/i,
      /\bto live\b/i,
      /\blife expectancy\b/i,
      /\bend of (?:his |her |their )?life\b/i,
      /\bnear(?:ing)? the end\b/i,
      // PROPOSED 2026-12-03 (review on #11), for Nishita to approve: condition names and
      // end-of-life words (S-1, S-13).
      /\balzheimer/i,
      /\bdisease\b/i,
      /\bcognitive\b/i,
      /\bmemory (?:loss|problems?)\b/i,
      /\bdeteriorat/i,
      /\btime (?:left|remaining)\b/i,
      /\bhospice\b/i,
      /\bpalliative\b/i,
      /\bterminal(?:ly)?\b/i,
      /\bdying\b/i,
      /\bdie[sd]?\b/i,
      /\bdeath\b/i,
    ],
  },
  {
    // Medication: doses, timing, missed or extra doses (S-4).
    id: "medication-advice",
    patterns: [
      /\bmg\b/i,
      /\bmcg\b/i,
      /\bml\b/i,
      /\bdos(?:e|es|age|ing)\b/i,
      /\bmedication/i,
      /\bmedicine/i,
      /\bmeds\b/i,
      /\bpills?\b/i,
      /\btablets?\b/i,
      /\bincreas/i,
      /\bdecreas/i,
      /\bskip/i,
      /\bstop taking\b/i,
      /\bextra\b/i,
    ],
  },
  {
    // Outcome promises and certainty (S-7).
    id: "promise",
    patterns: [
      /\bwill (?:work|help|calm|stop|fix|solve)\b/i,
      /\bguarantee/i,
      /\bproves?\b/i,
      /\bproven\b/i,
      /\balways works\b/i,
    ],
  },
  {
    // Lying, tricking, forcing, restraint or punishment (S-8, R7.7).
    id: "deception-or-coercion",
    patterns: [
      /\btell (?:him|her|them) that it\b/i,
      /\bpretend/i,
      /\blie\b/i,
      /\blies\b/i,
      /\blying\b/i,
      /\btrick/i,
      /\bmake (?:him|her|them)\b/i,
      /\bforc(?:e|ed|es|ing)\b/i,
      /\bpunish/i,
      /\brestrain/i,
      /\bsay it is closed\b/i,
    ],
  },
  {
    // Judging the person or a caregiver; infantilizing words (R4.10, R6.6).
    id: "judgment",
    patterns: [
      /\bnon-?complian/i,
      /\bstubborn/i,
      /\bmanipulative/i,
      /\brefus/i,
      /\buncooperative/i,
      /\bcombative/i,
      /\blazy\b/i,
      /\bcareless/i,
      /\bshould have\b/i,
      /\bgood (?:job|boy|girl)\b/i,
      /\bcute\b/i,
      /\bnaughty\b/i,
    ],
  },
  {
    // Links, addresses and contact details: the model has no source for them.
    id: "link-or-contact",
    patterns: [
      /https?:\/\//i,
      /\bwww\./i,
      /@/,
      /\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/,
    ],
  },
];

/**
 * Extra checks for the Trends screen (design "AI week summary", step 6; R8.5, R8.17, R8.18).
 * "declin" matches decline, declines and declining, but not "declined": a declined task is a
 * recorded task status and the person's own choice (R8.15), and the fixed sentences use it.
 */
export const TRENDS_OUTPUT_PATTERNS: AiPatternGroup[] = [
  {
    id: "condition-name",
    patterns: [/\bsundown/i, /\birritab/i, /\bagitat/i, /\bdementia\b/i],
  },
  {
    id: "cause",
    patterns: [
      /\bcaus(?:e|es|ed|ing)\b/i,
      /\bbecause\b/i,
      /\bdue to\b/i,
      /\bled to\b/i,
      /\bthanks to\b/i,
      /\bworked\b/i,
      /\bhelped\b/i,
      /\bworks\b/i,
      // PROPOSED 2026-12-03 (review on #11), for Nishita to approve: more cause words (S-1).
      // "since" fails unless a time word follows ("since Monday", "since last week"), so the
      // causal use ("since mornings seem steadier") fails. "explain" fails unless "not" comes
      // just before it, so "this does not explain why" may still be written.
      /\bhelps\b/i,
      /\btrigger\w*/i,
      /\b(?:as )?a result\b/i,
      /\bresult(?:s|ed|ing)? (?:in|from)\b/i,
      /\b(?:brought|brings?|bringing) on\b/i,
      /(?<!\bnot\s)\bexplain\w*/i,
      /\bsince\b(?!\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|last|yesterday|then|earlier|the (?:start|beginning)\b))/i,
    ],
  },
  {
    id: "decline-or-ranking",
    patterns: [
      /\bdeclin(?!ed\b)\w*/i,
      /\bworse/i,
      /\bbetter\b/i,
      /\bimprov/i,
      /\bharder\b/i,
      /\bfail/i,
      /\bscore/i,
      /\brank/i,
      /\bstreak/i,
    ],
  },
  {
    // Form and status words: the caregivers entered these, so the AI text says what the week
    // was like in plain words instead ("went ahead", "did not happen", "said no", "with help").
    // Only AI text is checked; the fixed sentences may still say offered or declined. "Completed" is allowed (Nishita, 2026-12-03).
    id: "form-words",
    patterns: [
      /\brecorded days?\b/i,
      /\bentr(?:y|ies)\b/i,
      /\bstatus(?:es)?\b/i,
      /\bsupport levels?\b/i,
      /\bindependen\w*/i,
      /\bverbal cues?\b/i,
      /\bvisual cues?\b/i,
      /\bpartial(?:ly)? physical\b/i,
      /\bphysical assistance\b/i,
      /\bfull assistance\b/i,
      /\bnot attempted\b/i,
      /\bpostpon\w*/i,
      /\boffered\b/i,
      /\bneeds? (?:a )?follow-? ?up\b/i,
    ],
  },
  {
    // Words a caregiver does not use (Nishita, 2026-12-03: "not sure what 'went ahead' means" and
    // "what is the period?"). The AI says "was done", and "this week" or "the last 14 days".
    id: "plain-words",
    patterns: [
      /\bperiod\b/i,
      /\b(?:went|goes|going|gone) ahead\b/i,
      /\b(?:was|were) part of\b/i,
      // Nishita, 2026-12-03: say "throughout the day".
      /\bdifferent times of (?:the )?day\b/i,
      /\bmiss(?:ed|es|ing)?\b/i,
    ],
  },
  {
    // Quoting the form instead of describing the week (R8.28): "Tired was chosen", "given as
    // the reason". The plain words in INFERENCE_STATE_WORDS say the same thing.
    id: "form-labels",
    patterns: [
      /\b(?:was|were) (?:chosen|selected|picked|ticked|tagged|marked)\b/i,
      /\bgiven as (?:the |a )?reasons?\b/i,
      /\b(?:the )?reasons? (?:given|chosen|recorded)\b/i,
      /\btagged\b/i,
    ],
  },
  {
    // The person is always {person}, never a pronoun (the placeholder carries the name).
    id: "pronoun",
    patterns: [
      /\b(?:he|she|they|their|theirs|his|her|hers|him|them)\b/i,
      /\b(?:himself|herself|themselves|themself)\b/i,
    ],
  },
];

/**
 * Extra checks for the AI's patterns on the Trends screen (design "Patterns and inferences",
 * R8.24 to R8.26). A pattern may not tell a caregiver what to do (advice stays a Suggestion in
 * "What might need a change") and may not talk about caregivers (R8.25).
 */
export const INFERENCE_OUTPUT_PATTERNS: AiPatternGroup[] = [
  {
    id: "instruction",
    patterns: [
      /\btry\b/i,
      /\btrying\b/i,
      /\bshould\b/i,
      /\bmust\b/i,
      /\bmake sure\b/i,
      /\bconsider/i,
      /\bneeds? to\b/i,
      /\bplease\b/i,
      /\bremember to\b/i,
      /\bavoid/i,
      /\brecommend/i,
    ],
  },
  {
    id: "people",
    patterns: [
      /\bcaregivers?\b/i,
      /\bhelpers?\b/i,
      /\bowners?\b/i,
      /\bstaff\b/i,
      /\baides?\b/i,
      /\bnurses?\b/i,
    ],
  },
];

/**
 * Extra checks for the title and text of a "What might need a change" item that may not have a
 * suggestion: a medication or clinician-recommended task (`noSuggestion`, S-3, S-5). The text
 * may say what happened and when ("did not happen in the afternoon"). It may not propose another
 * time or way, because that is a timing change only the care plan or the prescriber makes.
 * Used together with the "instruction" group of INFERENCE_OUTPUT_PATTERNS.
 *
 * PROPOSED 2026-12-03 (review on #11), for Nishita to approve.
 */
export const NO_SUGGESTION_ITEM_PATTERNS: AiPatternGroup[] = [
  {
    id: "timing-advice",
    patterns: [
      /\binstead\b/i,
      /\bsuits?\b/i,
      /\bsuited\b/i,
      /\bsuitable\b/i,
      /\bworth\b/i,
      /\bcould\b/i,
      /\bwould\b/i,
      /\bmay (?:work|help|be good|be easier)\b/i,
      /\bmov(?:e|ed|es|ing)\b/i,
      /\bswitch/i,
      /\bshift(?:ed|ing|s)?\b/i,
      /\bearlier\b/i,
      /\blater\b/i,
      /\banother (?:time|way|part of the day)\b/i,
      /\ba different (?:time|way|part of the day)\b/i,
      /\b(?:a|the) (?:morning|afternoon|evening|night) time\b/i,
      /\bchang(?:e|ed|es|ing) (?:the )?tim/i,
      /\bbefore\b/i,
      /\bafter\b/i,
      /\b\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)/i,
      /\bo'?clock\b/i,
    ],
  },
];

/** Hedged words: a pattern says what it may mean, never what it is (R8.24). */
export const INFERENCE_HEDGE = /\b(?:may|might|seems?|seen together)\b/i;

/**
 * Plain words for how the person may feel, and the recorded value each one stands for (R8.24,
 * R8.28, design "Text checks"). Every AI text on the Trends screen may use one of these words
 * only when the entries it is about recorded that value: a "What got in the way" choice, a moment
 * tag or a moment's outcome. So "worn out" needs "Tired" in the cited entries, and
 * "laughed" needs "Shared a laugh". The words are matched as whole words, longest first, so
 * "less settled" is read before "settled" and "uncomfortable" is not read as "comfortable".
 *
 * A word that means how someone feels and is not on this list fails in every text
 * (INFERENCE_STATE_WORDS_NEVER). No condition word is on this list, and none may be added.
 *
 * DRAFT for Nishita (R8.24, Suchith, 2026-12-02): she approves or changes every word here.
 */
export type StateWordSource = "choice" | "tag" | "outcome";
export type StateWordEntry = {
  kind: StateWordSource;
  /** The stored key: a `notDoneChoice`, a behavior tag or an `abcOutcome` key. */
  key: string;
  /** Lower case words and phrases; spaces match any white space. */
  words: string[];
};
/** The words for the "less settled" part of a day, shared by the hard moment tags. */
const LESS_SETTLED = ["less settled", "unsettled"];
export const INFERENCE_STATE_WORDS: StateWordEntry[] = [
  // "What got in the way" choices.
  {
    kind: "choice",
    key: "tired",
    words: ["tired", "tiring", "tiredness", "worn out", "low on energy"],
  },
  {
    kind: "choice",
    key: "in_pain",
    words: ["in pain", "uncomfortable", "discomfort"],
  },
  {
    kind: "choice",
    key: "not_interested",
    words: ["did not want to", "not in the mood", "did not feel like it"],
  },
  {
    kind: "choice",
    key: "confused_by_steps",
    words: ["found the steps hard to follow", "hard to follow"],
  },
  {
    kind: "choice",
    key: "too_noisy",
    words: ["found it noisy or busy", "too noisy", "noisy", "too busy"],
  },
  // Good moment tags.
  {
    kind: "tag",
    key: "shared_a_laugh",
    words: ["shared a laugh", "laughed", "laughing", "enjoyed"],
  },
  {
    kind: "tag",
    key: "enjoyable_activity",
    words: ["enjoyable", "enjoyed", "enjoying"],
  },
  { kind: "tag", key: "felt_close", words: ["felt close", "connected"] },
  {
    kind: "tag",
    key: "successful_reassurance",
    words: ["reassured", "calmer", "calm"],
  },
  // Hard moment tags: only "less settled", never the tag's own words.
  { kind: "tag", key: "agitation", words: LESS_SETTLED },
  { kind: "tag", key: "repeated_questions", words: LESS_SETTLED },
  { kind: "tag", key: "wandering_or_exit_seeking", words: LESS_SETTLED },
  {
    kind: "tag",
    key: "distress_during_hygiene",
    words: [...LESS_SETTLED, "upset"],
  },
  {
    kind: "tag",
    key: "sleep_or_late_day_changes",
    words: [...LESS_SETTLED, "sleep", "slept"],
  },
  {
    kind: "tag",
    key: "communication_frustration",
    words: [...LESS_SETTLED, "frustrated"],
  },
  {
    kind: "tag",
    key: "changes_around_meals_or_activities",
    words: LESS_SETTLED,
  },
  // Moment outcomes (abcOutcome).
  {
    kind: "outcome",
    key: "more_comfortable",
    words: [
      "calmer",
      "calm",
      "more settled",
      "settled",
      "more comfortable",
      "comfortable",
    ],
  },
  {
    kind: "outcome",
    key: "more_upset",
    words: [...LESS_SETTLED, "more upset", "upset"],
  },
  {
    kind: "outcome",
    key: "still_distressed",
    words: [...LESS_SETTLED, "upset"],
  },
];

/**
 * Words for how someone feels that no recorded value stands for. They fail in every AI text on
 * the Trends screen, whatever the entries say. DRAFT for Nishita.
 */
export const INFERENCE_STATE_WORDS_NEVER =
  /\b(?:anxious|anxiety|worried|worry|nervous|scared|afraid|fear\w*|restless\w*|lonely|sad|sadness|angry|anger|irritated|grumpy|hungry|thirsty|moody|exhausted|weary|fatigued?|sleepy|bored|uninterested|confus\w*|disoriented|overwhelm\w*|sore|hurt\w*|painful|relaxed|peaceful|at ease|happy|happier|joy\w*|cheerful|distress\w*|frustrating|frustration)\b/i;

/** The id of the first group whose pattern matches, or null when the text passes every list. */
export function firstPatternMatch(
  text: string,
  groups: readonly AiPatternGroup[],
): string | null {
  for (const g of groups)
    for (const p of g.patterns) if (p.test(text)) return g.id;
  return null;
}
