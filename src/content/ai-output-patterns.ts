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
    // Only AI text is checked; the fixed sentences may still say completed, offered or declined.
    id: "form-words",
    patterns: [
      /\bcomplet(?:e|ed|es|ing|ion)\b/i,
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
    // The person is always {person}, never a pronoun (the placeholder carries the name).
    id: "pronoun",
    patterns: [
      /\b(?:he|she|they|their|theirs|his|her|hers|him|them)\b/i,
      /\b(?:himself|herself|themselves|themself)\b/i,
    ],
  },
];

/** The id of the first group whose pattern matches, or null when the text passes every list. */
export function firstPatternMatch(
  text: string,
  groups: readonly AiPatternGroup[],
): string | null {
  for (const g of groups)
    for (const p of g.patterns) if (p.test(text)) return g.id;
  return null;
}
