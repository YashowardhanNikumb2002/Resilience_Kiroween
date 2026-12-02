/**
 * Words that label the person instead of describing what was seen (R6.6). When typed words contain
 * one, the screen shows the approved prompt and still saves the words as they are. The patterns
 * follow the "judgmental-label" rule in scripts/lib/wording.mjs.
 */
// prettier-ignore
const PATTERNS = [
  /\bnon-?complian(?:t|ce)\b/i, /\bstubborn\b/i, /\bmanipulative\b/i, /\brefus(?:e|ed|es|ing|al)\b/i, /\buncooperative\b/i, /\bcombative\b/i, /\blazy\b/i, /\battention[- ]seeking\b/i, // wording-ok: the words the prompt looks for (R6.6)
];
export function hasJudgmentalWord(text: string): boolean {
  return PATTERNS.some((re) => re.test(text));
}
