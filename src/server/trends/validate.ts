import "server-only";
import { describeClaim } from "./claim-words";
import {
  AI_OUTPUT_PATTERNS,
  INFERENCE_HEDGE,
  INFERENCE_OUTPUT_PATTERNS,
  INFERENCE_STATE_WORDS,
  INFERENCE_STATE_WORDS_NEVER,
  NO_SUGGESTION_ITEM_PATTERNS,
  TRENDS_OUTPUT_PATTERNS,
  firstPatternMatch,
  type StateWordSource,
} from "@/content/ai-output-patterns";
import { PROGRESS_LABELS, TREND_ITEMS_MAX } from "@/content/progress-labels";
import { verifyClaim, type CitedRecord, type Claim } from "./claims";
import type { CodePatternRef } from "./code-patterns";
import type { TimeGroup, WeekFacts } from "./facts";
import {
  checkPlacement,
  INFERENCES_PER_SECTION_MAX,
  isInferenceSection,
  type InferenceSection,
} from "./placement";
import type { ApprovedCardRef } from "./request";
import type { NeedsChangeSelection } from "./select";
import {
  timeBands,
  TREND_SECTION_KEYS,
  type NeedsChangeItem,
  type TrendItem,
  type TrendSectionKey,
  type TrendSections,
  type TrendSuggestion,
} from "./sections";

/**
 * The validator for the AI week summary (task 5.3, design "AI week summary", step 6, R8.18,
 * R8.19, Property 28). Pure: no network, no database, no logging.
 *
 * Each part is checked on its own, so a repair call can name what failed (week-summary.ts).
 * "The week in short" and "Times of day" pass or fail as a whole. In "What went well" and "What
 * might need a change" each item is checked on its own: a bad item is dropped (its reason goes
 * to `droppedItems`).
 *
 * All or nothing (R8.19, Suchith, 2026-12-02): the screen shows the AI text only when the output
 * is `complete` (`isComplete`): every section with enough entries passed, "What went well" kept
 * at least one item when there were candidates, and every rule-selected "What might need a
 * change" item has passing AI text. Otherwise `applyTrendOutput` gives the fixed sentences in all
 * four sections. No fixed sentence is ever mixed into an AI screen. What code decides is never
 * taken from the model: minimums, which items show, the time-of-day counts, the evidence behind
 * each item, the "What got in the way" choices and the grey notes. The model only words them.
 *
 * Checks:
 * - shape: the fields and types of WEEK_SUMMARY_SCHEMA; at most TREND_ITEMS_MAX items per list
 *   are kept, and an extra item is dropped alone;
 * - grounding: every entry id comes from the facts, and from the item it is attached to; "What
 *   went well" uses only the candidate keys; "What might need a change" words only the
 *   rule-selected items, at most once each; a suggestion appears only on an item without
 *   `noSuggestion`, cites `own_pattern` (only with a completed day) or a supplied card id; the
 *   busiest part of the day, when there is one, is named;
 * - text: NFKC form, no hidden or look-alike characters (only the letters a to z), lengths,
 *   the shared AI pattern lists and the trends list (which includes form and
 *   status words and pronouns), only the `{person}` and `{task:<key>}` placeholders for keys in
 *   the facts, only numbers that code can derive from the facts, at most one number per
 *   sentence, at most two task names per sentence, no support-level count, no help word in
 *   a sentence that names two tasks or "tasks" in general, and words for how the person may feel
 *   only from what the entries behind the text recorded (INFERENCE_STATE_WORDS, R8.24): the item's
 *   own entries for a list item, the whole period for "The week in short" and "Times of day".
 *
 * The "Times of day" caveat is the server's: it is removed from the model's text before the
 * checks and always added back by `applyTrendOutput`.
 *
 * Inferences (the patterns the AI found itself, design "Patterns and inferences", R8.22 to
 * R8.27) are checked one by one, not as a section: each claim goes through `verifyClaim`, then
 * `checkPlacement` for the section the model named, and the text through the same text checks,
 * with only the claim's own checked counts as numbers, plus a hedge word, no instruction to the
 * caregiver, no talk about caregivers, and words for how the person may feel only from what the
 * cited entries recorded. An inference is kept only when the output is complete and its section
 * has AI text, because it is shown under that text, and at most INFERENCES_PER_SECTION_MAX are
 * kept per section, in the model's order. A failing inference is dropped, nothing replaces it,
 * and it never makes the screen fall back.
 */
export type AiSuggestionOut = { text: string; source: string };
export type AiWentWellOut = {
  key: string;
  title: string;
  text: string;
  entry_ids: string[];
};
export type AiNeedsChangeOut = {
  task_key: string;
  title: string;
  text: string;
  entry_ids: string[];
  suggestion: AiSuggestionOut | null;
};
export type AiInferenceOut = {
  /** The section it shows in, as the model named it and `checkPlacement` accepted (R8.27). */
  section: InferenceSection;
  text: string;
  /** The verified claim, kept so a cached output is verified again on read. */
  claim: Claim;
  entry_ids: string[];
};
/**
 * The AI's wording of one code-found pattern (draft R8.35). Code owns the id, the section, the
 * entry ids and the basis lines; the model only supplies `text`.
 */
export type AiPatternTextOut = {
  pattern_id: string;
  section: InferenceSection;
  /** The part of the day the pattern is about, so an AI pattern that repeats it can be left out. */
  time_group: TimeGroup | null;
  text: string;
  entry_ids: string[];
  basis: string[];
};
/** The output after validation: a section that failed is null. This is what the cache stores. */
export type ValidTrendOutput = {
  summary: string | null;
  went_well: AiWentWellOut[] | null;
  needs_change: AiNeedsChangeOut[] | null;
  times_of_day: { text: string } | null;
  /** Only the inferences that passed; an empty list when none did. */
  inferences: AiInferenceOut[];
  /** Only the code-found pattern texts that passed. Absent in outputs cached before prompt v10. */
  pattern_texts?: AiPatternTextOut[];
};
export type TrendValidation = {
  output: ValidTrendOutput;
  /** Whether the screen may show the AI text: every section passed (`isComplete`, R8.19). */
  complete: boolean;
  /** The rule-selected "What might need a change" items with no passing AI text, by task key. */
  missingNeedsChange: string[];
  /** Why each section was dropped, as a short code (for tests; never logged with text). */
  rejected: Partial<Record<TrendSectionKey, string>>;
  /**
   * Why each dropped "What went well" or "What might need a change" item was dropped, by its
   * place in the model's list (for the drop codes in the log; never text). The other items of
   * the section stay.
   */
  droppedItems: {
    section: "went_well" | "needs_change";
    index: number;
    reason: string;
  }[];
  /**
   * Why each dropped inference was dropped, by its place in the model's list, with the section
   * the model named when it was a known one (for the drop codes in the log; never text).
   */
  droppedInferences: {
    index: number;
    reason: string;
    section: InferenceSection | null;
  }[];
  /** Why each dropped code-found pattern text was dropped, by its place in the list (codes only). */
  droppedPatternTexts?: {
    index: number;
    reason: string;
    section: InferenceSection | null;
  }[];
};
export type ValidationContext = {
  facts: WeekFacts;
  /** The fixed-sentence version, with placeholders (fixedSections(facts)). */
  fixed: TrendSections;
  selection: NeedsChangeSelection[];
  approvedCards: ApprovedCardRef[];
  /** The code-found patterns that were sent (the same ids as in the request). Default: none. */
  codePatterns?: CodePatternRef[];
};

export const SUMMARY_MAX_WORDS = 80;
export const ITEM_TEXT_MAX_WORDS = 60;
export const TITLE_MAX_WORDS = 8;
export const TITLE_MAX_CHARS = 60;
export const TIMES_TEXT_MAX_WORDS = 50;
/** At most this many inferences are read from the model's list; the rest are dropped. */
export const INFERENCES_MAX = 4;
export const INFERENCE_MAX_WORDS = 35;
export const INFERENCE_MAX_CHARS = 260;
const TEXT_MAX_CHARS = 700;

const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
  twice: 2,
};
const SUPPORT_WORDS =
  /\b(?:support|assistance|assist|independen\w*|cues?|help(?:ed)? with)\b/i;
/** Any word about help, for the per-task rule (R4.9, R8.18). */
const HELP_WORDS = /\b(?:help|assist|cue|support)\w*/i;
/** Number words for the one-number-per-sentence rule (wider than NUMBER_WORDS: "one" counts). */
const LIMIT_NUMBER_WORDS = new Set([
  ...Object.keys(NUMBER_WORDS),
  "one",
  "once",
  "thrice",
]);
/** At most this many numbers in one sentence of AI text. */
export const NUMBERS_PER_SENTENCE_MAX = 1;
/** At most this many different `{task:...}` names in one sentence of AI text (no lists). */
export const TASKS_PER_SENTENCE_MAX = 2;
const CAVEAT = PROGRESS_LABELS.sentences.timesOfDayCaveat;
/** The lists for the title and text of an item with `noSuggestion` (S-3). */
const NO_SUGGESTION_GROUPS = [
  ...INFERENCE_OUTPUT_PATTERNS.filter((g) => g.id === "instruction"),
  ...NO_SUGGESTION_ITEM_PATTERNS,
];
const PLACEHOLDER = /\{([^{}]*)\}/g;
const BAND_WORDS = {
  morning: /\bmornings?\b/i,
  afternoon: /\bafternoons?\b/i,
  evening: /\bevenings?\b/i,
};

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isStrArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

/** Every entry id in the facts. */
export function factEntryIds(facts: WeekFacts): Set<string> {
  return new Set([
    ...facts.tasks.flatMap((t) => t.days.flatMap((d) => d.entryIds)),
    ...facts.moments.map((m) => m.entryId),
    ...facts.carriedOver.map((c) => c.entryId),
  ]);
}

/** Every task key a placeholder may name. */
export function factTaskKeys(facts: WeekFacts): Set<string> {
  return new Set([
    ...facts.tasks.map((t) => t.taskKey),
    ...facts.carriedOver.map((c) => c.taskKey),
  ]);
}

/**
 * The keys of medication tasks. AI text never names one, in any section, except in that task's
 * own "What might need a change" item (R8.16, S-4): the app documents medication and never
 * comments on it, so "the medication reminder went ahead" is not a sentence it may write.
 */
export function medicationTaskKeys(facts: WeekFacts): Set<string> {
  return new Set([
    ...facts.tasks.filter((t) => t.medication).map((t) => t.taskKey),
    ...facts.carriedOver.filter((c) => c.medication).map((c) => c.taskKey),
  ]);
}

/** The numbers code can derive from the facts; any number in AI text must be one of them. */
export function allowedNumbers(
  facts: WeekFacts,
  fixed: TrendSections,
  selection: NeedsChangeSelection[],
): Set<number> {
  const n = new Set<number>([0, 1, facts.period.days]);
  const add = (...xs: number[]) => xs.forEach((x) => n.add(x));
  const allDays = facts.tasks.flatMap((t) => t.days);
  add(
    facts.tasks.length,
    allDays.length,
    allDays.filter((d) => d.completed).length,
    allDays.filter((d) => d.notDone).length,
    allDays.filter((d) => d.ownChoice).length,
    allDays.filter((d) => d.ownChoice && !d.completed).length,
  );
  for (const t of facts.tasks)
    add(
      t.days.length,
      t.days.filter((d) => d.completed).length,
      t.days.filter((d) => d.notDone).length,
      t.days.filter((d) => d.ownChoice).length,
    );
  const kinds = ["good", "hard", "other"] as const;
  add(facts.moments.length);
  for (const k of kinds) add(facts.moments.filter((m) => m.kind === k).length);
  add(
    facts.moments.filter((m) => m.tipTried).length,
    facts.moments.filter(
      (m) =>
        m.kind === "hard" && m.tipTried && m.outcome === "more_comfortable",
    ).length,
  );
  add(
    facts.carriedOver.length,
    facts.carriedOver.filter((c) => c.openAtEnd).length,
  );
  for (const b of timeBands(facts).bands)
    add(b.good, b.hard, b.notDone, b.good + b.hard + b.notDone);
  add(selection.length);
  for (const s of selection)
    add(s.notDoneDays, s.recordedDays, s.completedDays);
  // Anything the fixed sentences say, they derived from the facts.
  const texts: string[] = [];
  if (fixed.summary.status === "ok") texts.push(fixed.summary.text);
  if (fixed.wentWell.status === "ok")
    texts.push(...fixed.wentWell.items.map((i) => i.text));
  if (fixed.needsChange.status === "ok")
    texts.push(
      ...fixed.needsChange.items.flatMap((i) => [
        i.text,
        i.suggestion?.text ?? "",
      ]),
    );
  for (const t of texts)
    for (const m of t.replace(PLACEHOLDER, " ").matchAll(/\d+/g))
      n.add(Number(m[0]));
  return n;
}

type TextLimits = {
  maxWords: number;
  maxChars?: number;
  /** A title: too short to carry the context a sentence needs (steady in terms of what). */
  isTitle?: boolean;
};
/**
 * A word that rates a part of the day needs to say in terms of what (Nishita, 2026-12-03: "'steady'
 * in terms of what exactly needs to be added"). A sentence with one of these words must also name
 * what it is about: tasks, moments, routines, completed, incomplete or hard moments.
 */
const RATING_WORDS = /\b(?:steady|steadier|steadiest|settled|unsettled)\b/i;
const RATING_CONTEXT =
  /\b(?:tasks?|moments?|routines?|completed|incomplete|hard|happen(?:ed)?)\b/i;

/**
 * What the given entries recorded, for the state-word check: every entry of the period when `ids`
 * is left out ("The week in short" and "Times of day" describe the whole period).
 */
export function recordedIn(
  facts: WeekFacts,
  ids?: ReadonlySet<string>,
): CitedRecord {
  const has = (list: readonly string[]) =>
    !ids || list.some((id) => ids.has(id));
  const choices = new Set<string>();
  const tags = new Set<string>();
  const outcomes = new Set<string>();
  for (const t of facts.tasks)
    for (const d of t.days)
      if (has(d.entryIds)) d.notDoneChoices.forEach((c) => choices.add(c));
  for (const c of facts.carriedOver)
    if (has([c.entryId])) c.reasonChoices.forEach((x) => choices.add(x));
  for (const m of facts.moments)
    if (has([m.entryId])) {
      m.tagKeys.forEach((x) => tags.add(x));
      if (m.outcome) outcomes.add(m.outcome);
    }
  return {
    notDoneChoices: [...choices],
    tagKeys: [...tags],
    outcomes: [...outcomes],
  };
}

type TextContext = {
  taskKeys: Set<string>;
  numbers: Set<number>;
  /**
   * Numbers allowed in one sentence. Default NUMBERS_PER_SENTENCE_MAX (1). A code-found pattern
   * may compare two percentages in one sentence (Nishita, 2026-12-03: "About 80% were not done
   * that day compared to 8%..."); both numbers are checked against the pattern's own numbers.
   */
  maxNumbersPerSentence?: number;
  /** When set, words for how the person may feel must come from this record (R8.24). */
  cited?: CitedRecord;
};

/**
 * Every string in a model output (or a cached one) in Unicode NFKC form, so the checks and the
 * screen read the same characters: full-width or other compatibility forms become plain letters.
 */
export function normalizeStrings(v: unknown): unknown {
  if (typeof v === "string") return v.normalize("NFKC");
  if (Array.isArray(v)) return v.map(normalizeStrings);
  if (isObj(v))
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [k, normalizeStrings(x)]),
    );
  return v;
}
/**
 * Characters that are not plain English text: invisible format characters (zero-width space,
 * soft hyphen, direction marks), other control, private-use or unassigned characters, line and
 * paragraph separators, combining marks left after NFKC, and any letter other than a to z. That
 * covers letters outside the Latin script (a Cyrillic "а" that looks like a Latin "a") and
 * accented Latin letters ("stàge"), which would also slip past the word lists. Curly quotes,
 * dashes and other punctuation pass. A rejected text only means the fixed sentences show.
 */
const NOT_PLAIN_CHARS = /[\p{C}\p{Zl}\p{Zp}\p{M}]|(?![A-Za-z])\p{L}/u;

/** One AI text: null when it passes, else a short reason code. */
export function checkAiText(
  value: unknown,
  limits: TextLimits,
  ctx: TextContext,
): string | null {
  if (typeof value !== "string") return "not_text";
  const text = value.normalize("NFKC").trim();
  if (!text) return "empty";
  if (text.length > (limits.maxChars ?? TEXT_MAX_CHARS)) return "too_long";
  if (words(text) > limits.maxWords) return "too_many_words";
  // Control characters (including new lines) and markup are not plain sentences.
  if (/[\u0000-\u001f\u007f<>]/.test(text)) return "markup";
  // Hidden or look-alike characters could slip a listed word past the checks (review on #11).
  if (NOT_PLAIN_CHARS.test(text)) return "characters";
  for (const [, inner] of text.matchAll(PLACEHOLDER)) {
    if (inner === "person") continue;
    const m = /^task:([a-z0-9_]+)$/.exec(inner);
    if (!m || !ctx.taskKeys.has(m[1])) return "placeholder";
  }
  const plain = text.replace(PLACEHOLDER, " ");
  if (/[{}]/.test(plain)) return "placeholder";
  const hit =
    firstPatternMatch(plain, AI_OUTPUT_PATTERNS) ??
    firstPatternMatch(plain, TRENDS_OUTPUT_PATTERNS);
  if (hit) return `pattern:${hit}`;
  const digits = [...plain.matchAll(/\d+/g)].map((m) => Number(m[0]));
  const spelled = [...plain.toLowerCase().matchAll(/\b[a-z]+\b/g)]
    .map((m) => NUMBER_WORDS[m[0]])
    .filter((x): x is number => x !== undefined);
  if ([...digits, ...spelled].some((x) => !ctx.numbers.has(x))) return "number";
  // R4.9, R8.18: no support-level counts across tasks. A sentence with a support word and a
  // number must be about one named task.
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const bare = sentence.replace(PLACEHOLDER, " ");
    const hasNumber =
      /\d/.test(bare) ||
      [...bare.toLowerCase().matchAll(/\b[a-z]+\b/g)].some(
        (m) => NUMBER_WORDS[m[0]] !== undefined,
      );
    const tasksNamed = new Set(
      [...sentence.matchAll(/\{task:([a-z0-9_]+)\}/g)].map((m) => m[1]),
    ).size;
    if (SUPPORT_WORDS.test(bare) && hasNumber && tasksNamed !== 1)
      return "support_count";
    // Help belongs to one task: no help word next to two tasks, or next to "tasks" in general,
    // even without a number (R4.9, R8.18).
    if (HELP_WORDS.test(bare) && (tasksNamed >= 2 || /\btasks\b/i.test(bare)))
      return "help_across_tasks";
    // Few numbers: at most one per sentence, so the text is not a tally of the entries.
    const numbersInSentence =
      (bare.match(/\d+/g)?.length ?? 0) +
      [...bare.toLowerCase().matchAll(/\b[a-z]+\b/g)].filter((m) =>
        LIMIT_NUMBER_WORDS.has(m[0]),
      ).length;
    if (
      numbersInSentence >
      (ctx.maxNumbersPerSentence ?? NUMBERS_PER_SENTENCE_MAX)
    )
      return "too_many_numbers";
    // Groups, not lists: at most two task names in one sentence.
    if (tasksNamed > TASKS_PER_SENTENCE_MAX) return "too_many_tasks";
  }
  if (ctx.cited && !stateWordsRecorded(text, ctx.cited)) return "state_word";
  if (!limits.isTitle)
    for (const sentence of text.split(/(?<=[.!?])\s+/)) {
      const bare = sentence.replace(PLACEHOLDER, " ");
      if (RATING_WORDS.test(bare) && !RATING_CONTEXT.test(bare))
        return "steady_context";
    }
  return null;
}

/** The AI "Times of day" text without the fixed caveat, which the server adds itself. */
export function withoutCaveat(text: string): string {
  return text.split(CAVEAT).join(" ").replace(/\s+/g, " ").trim();
}

/** The text with the fixed caveat at the end, once (design "AI week summary", step 6). */
export function withCaveat(text: string): string {
  const base = withoutCaveat(text);
  return base ? `${base} ${CAVEAT}` : CAVEAT;
}

const subsetOf = (xs: string[], allowed: Set<string>) =>
  xs.every((x) => allowed.has(x));

export function validateTrendOutput(
  input: unknown,
  ctx: ValidationContext,
): TrendValidation {
  // Checked and kept in NFKC form, so what passed is exactly what shows (review on #11).
  const raw = normalizeStrings(input);
  const output: ValidTrendOutput = {
    summary: null,
    went_well: null,
    needs_change: null,
    times_of_day: null,
    inferences: [],
  };
  const rejected: TrendValidation["rejected"] = {};
  const droppedItems: TrendValidation["droppedItems"] = [];
  const droppedInferences: TrendValidation["droppedInferences"] = [];
  if (!isObj(raw)) {
    for (const k of [
      "summary",
      "wentWell",
      "needsChange",
      "timesOfDay",
    ] as const)
      rejected[k] = "shape";
    return {
      output,
      complete: false,
      missingNeedsChange:
        ctx.fixed.needsChange.status === "ok"
          ? ctx.fixed.needsChange.items.map((i) => i.key)
          : [],
      rejected,
      droppedItems,
      droppedInferences,
    };
  }
  const { facts, fixed, selection, approvedCards } = ctx;
  const allIds = factEntryIds(facts);
  const medication = medicationTaskKeys(facts);
  const base = {
    // A medication task cannot be named, except in its own item below.
    taskKeys: new Set(
      [...factTaskKeys(facts)].filter((k) => !medication.has(k)),
    ),
    numbers: allowedNumbers(facts, fixed, selection),
  };
  // The whole period, for the two sections that describe all of it.
  const t: TextContext = { ...base, cited: recordedIn(facts) };
  const forEntries = (ids: readonly string[], choices: string[] = []) => {
    const r = recordedIn(facts, new Set(ids));
    return {
      ...base,
      cited: {
        ...r,
        notDoneChoices: [...new Set([...r.notDoneChoices, ...choices])],
      },
    };
  };

  // ---- The week in short ----
  if (fixed.summary.status !== "ok") rejected.summary = "not_enough";
  else {
    const why = checkAiText(raw.summary, { maxWords: SUMMARY_MAX_WORDS }, t);
    if (why) rejected.summary = why;
    else output.summary = (raw.summary as string).trim();
  }

  // A list longer than TREND_ITEMS_MAX is not rejected as a whole: an extra item that the facts
  // do not support is dropped alone, like any other unsupported item, and the items that pass
  // can never be more than code's own candidates or selected items (review on #11, Property 28).
  // Only far past the limit is the rest dropped unread, so a long list costs little work.
  const overLimit = (index: number, kept: number): string | null =>
    index >= 2 * TREND_ITEMS_MAX || kept >= TREND_ITEMS_MAX
      ? "too_many_items"
      : null;

  // ---- What went well ----
  // Each item is checked on its own: a failing item is dropped (its reason goes to
  // droppedItems) and the others stay. With candidates, at least one item must pass.
  const wentWell = (): string | AiWentWellOut[] => {
    if (fixed.wentWell.status !== "ok") return "not_enough";
    const list = raw.went_well;
    if (!Array.isArray(list)) return "shape";
    const candidates = new Map(
      fixed.wentWell.items.map((i) => [i.key, new Set(i.entryIds)]),
    );
    // Nothing to word: the fixed version stays (it says nothing stood out).
    if (candidates.size === 0)
      return list.length === 0 ? "nothing_to_word" : "unknown_item";
    if (list.length === 0) return "empty";
    const seen = new Set<string>();
    const out: AiWentWellOut[] = [];
    const checkItem = (item: unknown): string | AiWentWellOut => {
      if (
        !isObj(item) ||
        typeof item.key !== "string" ||
        !isStrArray(item.entry_ids)
      )
        return "shape";
      const allowed = candidates.get(item.key);
      if (!allowed) return "unknown_item";
      if (seen.has(item.key)) return "duplicate";
      if (
        !subsetOf(item.entry_ids, allIds) ||
        !subsetOf(item.entry_ids, allowed)
      )
        return "entry_id";
      // State words come from the candidate's own entries, which code picked (R8.24).
      const own = forEntries([...allowed]);
      const why =
        checkAiText(
          item.title,
          {
            maxWords: TITLE_MAX_WORDS,
            maxChars: TITLE_MAX_CHARS,
            isTitle: true,
          },
          own,
        ) ?? checkAiText(item.text, { maxWords: ITEM_TEXT_MAX_WORDS }, own);
      if (why) return why;
      return {
        key: item.key,
        title: (item.title as string).trim(),
        text: (item.text as string).trim(),
        entry_ids: [...item.entry_ids],
      };
    };
    list.forEach((item, index) => {
      const checked = overLimit(index, out.length) ?? checkItem(item);
      if (typeof checked === "string")
        return droppedItems.push({
          section: "went_well",
          index,
          reason: checked,
        });
      seen.add(checked.key);
      out.push(checked);
    });
    return out.length > 0 ? out : "no_item_passed";
  };
  const ww = wentWell();
  if (typeof ww === "string") rejected.wentWell = ww;
  else output.went_well = ww;

  // ---- What might need a change ----
  // Each item is checked on its own, as above. Every item that stays matches a selected item,
  // once. A selected item without passing AI text makes the output incomplete, so the screen
  // shows the fixed version and no selected item disappears (R8.12, R8.16).
  const needsChange = (): string | AiNeedsChangeOut[] => {
    if (fixed.needsChange.status !== "ok") return "not_enough";
    const list = raw.needs_change;
    if (!Array.isArray(list)) return "shape";
    const selected = new Map(selection.map((s) => [s.taskKey, s]));
    if (selected.size === 0)
      return list.length === 0 ? "nothing_to_word" : "unknown_item";
    if (list.length === 0) return "empty";
    const cards = new Set(approvedCards.map((c) => c.id));
    const seen = new Set<string>();
    const out: AiNeedsChangeOut[] = [];
    const checkItem = (item: unknown): string | AiNeedsChangeOut => {
      if (
        !isObj(item) ||
        typeof item.task_key !== "string" ||
        !isStrArray(item.entry_ids) ||
        !("suggestion" in item)
      )
        return "shape";
      const s = selected.get(item.task_key);
      if (!s) return "items_differ";
      if (seen.has(item.task_key)) return "duplicate";
      if (
        !subsetOf(item.entry_ids, allIds) ||
        !subsetOf(item.entry_ids, new Set(s.entryIds))
      )
        return "entry_id";
      // State words come from the item's own entries and its "What got in the way" choices. The
      // item's own task may be named, even a medication task (R8.16).
      const tc = {
        ...forEntries(s.entryIds, s.reasons),
        taskKeys: new Set([...base.taskKeys, s.taskKey]),
      };
      const why =
        checkAiText(
          item.title,
          {
            maxWords: TITLE_MAX_WORDS,
            maxChars: TITLE_MAX_CHARS,
            isTitle: true,
          },
          tc,
        ) ?? checkAiText(item.text, { maxWords: ITEM_TEXT_MAX_WORDS }, tc);
      if (why) return why;
      // A medication or clinician-recommended task gets no suggestion, and its title and text
      // may not carry one either: no instruction and no other time or way (S-3, review on #11).
      if (s.noSuggestion) {
        const hit = firstPatternMatch(
          `${item.title} ${item.text}`.replace(PLACEHOLDER, " "),
          NO_SUGGESTION_GROUPS,
        );
        if (hit) return `pattern:${hit}`;
      }
      const own = `{task:${s.taskKey}}`;
      if (!`${item.title} ${item.text}`.includes(own)) return "task_not_named";
      // The sentence for a meal or rest belongs to that card only.
      if (!s.timeBound && /\bis not happening often\b/i.test(String(item.text)))
        return "wording_rule";
      let suggestion: AiSuggestionOut | null = null;
      if (item.suggestion !== null) {
        const sg = item.suggestion;
        if (!isObj(sg) || typeof sg.source !== "string") return "shape";
        if (s.noSuggestion) return "suggestion_not_allowed";
        if (sg.source === "own_pattern") {
          if (s.completedDays === 0) return "suggestion_source";
        } else if (!cards.has(sg.source)) return "suggestion_source";
        const sWhy = checkAiText(
          sg.text,
          { maxWords: ITEM_TEXT_MAX_WORDS },
          tc,
        );
        if (sWhy) return sWhy;
        suggestion = { text: (sg.text as string).trim(), source: sg.source };
      }
      return {
        task_key: item.task_key,
        title: (item.title as string).trim(),
        text: (item.text as string).trim(),
        entry_ids: [...item.entry_ids],
        suggestion,
      };
    };
    list.forEach((item, index) => {
      const checked = overLimit(index, out.length) ?? checkItem(item);
      if (typeof checked === "string")
        return droppedItems.push({
          section: "needs_change",
          index,
          reason: checked,
        });
      seen.add(checked.task_key);
      out.push(checked);
    });
    return out.length > 0 ? out : "no_item_passed";
  };
  const nc = needsChange();
  if (typeof nc === "string") rejected.needsChange = nc;
  else output.needs_change = nc;

  // ---- Times of day ----
  if (fixed.timesOfDay.status !== "ok") rejected.timesOfDay = "not_enough";
  else {
    const td = raw.times_of_day;
    // The fixed caveat is the server's sentence, not the model's: it is taken out before the
    // checks (it says "They") and always added back by applyTrendOutput.
    const text =
      isObj(td) && typeof td.text === "string"
        ? withoutCaveat(td.text)
        : isObj(td)
          ? td.text
          : undefined;
    const why = checkAiText(text, { maxWords: TIMES_TEXT_MAX_WORDS }, t);
    const busiest = fixed.timesOfDay.busiest;
    if (why) rejected.timesOfDay = why;
    else if (busiest && !BAND_WORDS[busiest].test(text as string))
      rejected.timesOfDay = "busiest_not_named";
    else output.times_of_day = { text: (text as string).trim() };
  }

  const complete = isComplete(fixed, output);
  const worded = new Set((output.needs_change ?? []).map((i) => i.task_key));
  const missingNeedsChange =
    fixed.needsChange.status === "ok"
      ? fixed.needsChange.items.map((i) => i.key).filter((k) => !worded.has(k))
      : [];

  // ---- Inferences (R8.22 to R8.27) ----
  // An inference shows under its section's AI text, so the screen must be the AI version and
  // that section must have AI text. A failing inference never makes the screen fall back.
  const sectionPassed: Record<InferenceSection, boolean> = {
    summary: output.summary !== null,
    went_well: output.went_well !== null && output.went_well.length > 0,
    needs_change:
      output.needs_change !== null && output.needs_change.length > 0,
    times_of_day: output.times_of_day !== null,
  };
  const list = raw.inferences;
  if (Array.isArray(list)) {
    const seen = new Set<string>();
    const perSection: Record<InferenceSection, number> = {
      summary: 0,
      went_well: 0,
      needs_change: 0,
      times_of_day: 0,
    };
    list.forEach((item, index) => {
      const named =
        isObj(item) && isInferenceSection(item.section) ? item.section : null;
      const drop = (reason: string) =>
        droppedInferences.push({ index, reason, section: named });
      if (index >= INFERENCES_MAX) return drop("too_many");
      const checked = checkInference(item, facts, t.taskKeys);
      if (typeof checked === "string") return drop(checked);
      if (!complete) return drop("screen_fixed");
      if (!sectionPassed[checked.section]) return drop("section_fixed");
      if (seen.has(checked.text)) return drop("duplicate");
      if (perSection[checked.section] >= INFERENCES_PER_SECTION_MAX)
        return drop("section_full");
      seen.add(checked.text);
      perSection[checked.section] += 1;
      output.inferences.push(checked);
    });
  }

  // Code-found pattern texts (draft R8.35): one text per pattern code sent, checked one by one. A
  // failing text is dropped and never makes the screen fall back. A text is kept only when the
  // screen is the AI version and its section has AI text, as for inferences.
  const droppedPatternTexts: NonNullable<
    TrendValidation["droppedPatternTexts"]
  > = [];
  const refs = ctx.codePatterns ?? [];
  const texts = raw.pattern_texts;
  if (refs.length > 0 && Array.isArray(texts)) {
    const used = new Set<string>();
    const kept: AiPatternTextOut[] = [];
    texts.forEach((item, index) => {
      if (index >= refs.length) {
        droppedPatternTexts.push({ index, reason: "too_many", section: null });
        return;
      }
      const checked = checkPatternText(item, refs, facts, t.taskKeys, used);
      if (typeof checked === "string") {
        const named = isObj(item)
          ? refs.find((r) => r.id === item.pattern_id)?.section
          : undefined;
        droppedPatternTexts.push({
          index,
          reason: checked,
          section: named ?? null,
        });
        return;
      }
      if (!complete || !sectionPassed[checked.section]) {
        droppedPatternTexts.push({
          index,
          reason: "section_fixed",
          section: checked.section,
        });
        return;
      }
      used.add(checked.pattern_id);
      kept.push(checked);
    });
    if (kept.length > 0) output.pattern_texts = kept;
  }

  return {
    output,
    complete,
    missingNeedsChange,
    rejected,
    droppedItems,
    droppedInferences,
    ...(droppedPatternTexts.length > 0 ? { droppedPatternTexts } : {}),
  };
}

/** Words that say the opposite way round from the pattern's direction (draft R8.35). */
const MORE_WORDS =
  /\b(?:more (?:often|tasks|days)|more than|increased?|rose|up from)\b/i;
const FEWER_WORDS =
  /\b(?:fewer|less often|less than|decreased?|dropped|down from)\b/i;
/** The direction words a text uses, for the repair call's list of words to leave out. */
export function directionWordsIn(text: string): string[] {
  const plain = text.replace(PLACEHOLDER, " ");
  return [MORE_WORDS, FEWER_WORDS].flatMap((re) =>
    [...plain.matchAll(new RegExp(re.source, "gi"))].map((m) =>
      m[0].toLowerCase(),
    ),
  );
}

/**
 * One code-found pattern text: the checked text, or a short reason code. The id must be one code
 * sent and used once. The text goes through the same text checks as an inference, with only that
 * pattern's own numbers allowed, a hedge word, no instruction or talk about caregivers, feeling
 * words only from the cited entries, the pattern's part of the day named, and no wording that
 * says the opposite direction. Code, not the model, supplies the section, the entry ids and the
 * basis lines.
 */
export function checkPatternText(
  item: unknown,
  refs: CodePatternRef[],
  facts: WeekFacts,
  taskKeys: Set<string>,
  used: Set<string>,
): AiPatternTextOut | string {
  if (
    !isObj(item) ||
    typeof item.pattern_id !== "string" ||
    typeof item.text !== "string"
  )
    return "shape";
  const ref = refs.find((r) => r.id === item.pattern_id);
  if (!ref) return "unknown_pattern";
  if (used.has(ref.id)) return "duplicate";
  const why = checkAiText(
    item.text,
    { maxWords: INFERENCE_MAX_WORDS, maxChars: INFERENCE_MAX_CHARS },
    {
      taskKeys,
      numbers: new Set(ref.numbers),
      maxNumbersPerSentence: 2,
      cited: recordedIn(facts, new Set(ref.entryIds)),
    },
  );
  if (why) return why;
  const text = item.text.trim();
  const plain = text.replace(PLACEHOLDER, " ");
  if (!INFERENCE_HEDGE.test(plain)) return "not_hedged";
  const hit = firstPatternMatch(plain, INFERENCE_OUTPUT_PATTERNS);
  if (hit) return `pattern:${hit}`;
  // A day when every task was incomplete is worded the way Nishita chose (2026-12-03).
  if (
    ref.kind === "unusual_day" &&
    ref.now.percent === 100 &&
    !/\bnone of the tasks could be completed\b/i.test(plain)
  )
    return "wording_rule";
  const named = ref.timeGroup
    ? BAND_WORDS[ref.timeGroup].test(plain)
    : ref.weekday !== null &&
      new RegExp(`\\b${ref.weekday}s?\\b`, "i").test(plain);
  if (!named) return "not_about_pattern";
  const wrongWay = ref.direction === "more_not_done" ? FEWER_WORDS : MORE_WORDS;
  if (wrongWay.test(plain)) return "wrong_direction";
  return {
    pattern_id: ref.id,
    section: ref.section,
    time_group: ref.timeGroup,
    text,
    entry_ids: [...ref.entryIds],
    basis: [...ref.basis],
  };
}

/**
 * Whether the screen may show the AI version (R8.19, all or nothing): every section with enough
 * entries has AI text, "What went well" has at least one AI item when code gave it candidates,
 * and every rule-selected "What might need a change" item has AI text. A section with no
 * candidates or no selected items needs no AI item. Inferences do not count.
 */
export function isComplete(
  fixed: TrendSections,
  valid: ValidTrendOutput,
): boolean {
  if (!TREND_SECTION_KEYS.some((k) => fixed[k].status === "ok")) return false;
  if (fixed.summary.status === "ok" && valid.summary === null) return false;
  if (fixed.timesOfDay.status === "ok" && valid.times_of_day === null)
    return false;
  if (fixed.wentWell.status === "ok" && fixed.wentWell.items.length > 0) {
    const keys = new Set(fixed.wentWell.items.map((i) => i.key));
    if (!(valid.went_well ?? []).some((i) => keys.has(i.key))) return false;
  }
  if (fixed.needsChange.status === "ok") {
    const worded = new Set((valid.needs_change ?? []).map((i) => i.task_key));
    if (fixed.needsChange.items.some((i) => !worded.has(i.key))) return false;
  }
  return true;
}

/**
 * Every word of INFERENCE_STATE_WORDS once, with the recorded values it may stand for, longest
 * first ("less settled" before "settled").
 */
const STATE_PHRASES = (() => {
  const by = new Map<string, { kind: StateWordSource; key: string }[]>();
  for (const e of INFERENCE_STATE_WORDS)
    for (const w of e.words) {
      const word = w.trim().toLowerCase();
      by.set(word, [...(by.get(word) ?? []), { kind: e.kind, key: e.key }]);
    }
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [...by.entries()]
    .sort(([a], [b]) => b.length - a.length || a.localeCompare(b))
    .map(([word, sources]) => ({
      pattern: new RegExp(
        `\\b${word.split(/\s+/).map(escape).join("\\s+")}\\b`,
        "gi",
      ),
      sources,
    }));
})();

/**
 * Words for how the person may feel come only from what the cited entries recorded (R8.24): a
 * word from INFERENCE_STATE_WORDS needs its choice, tag or outcome in `cited`, and a word from
 * INFERENCE_STATE_WORDS_NEVER always fails.
 */
export function stateWordsRecorded(text: string, cited: CitedRecord): boolean {
  let rest = text.replace(PLACEHOLDER, " ");
  const recorded: Record<StateWordSource, string[]> = {
    choice: cited.notDoneChoices,
    tag: cited.tagKeys,
    outcome: cited.outcomes,
  };
  for (const p of STATE_PHRASES) {
    const next = rest.replace(p.pattern, " ");
    if (next === rest) continue;
    if (!p.sources.some((s) => recorded[s.kind].includes(s.key))) return false;
    rest = next;
  }
  return !INFERENCE_STATE_WORDS_NEVER.test(rest);
}

/**
 * The words for how the person may feel that a text uses (the plain words of INFERENCE_STATE_WORDS
 * and the never-allowed ones). For the repair call: when a text failed the state-word check, the
 * model is told which of its own words to leave out. Words only, from the model's own text.
 */
export function stateWordsIn(text: string): string[] {
  let rest = text.replace(PLACEHOLDER, " ");
  const found: string[] = [];
  for (const p of STATE_PHRASES) {
    const hits = rest.match(p.pattern);
    if (!hits) continue;
    found.push(...hits.map((h) => h.toLowerCase().replace(/\s+/g, " ")));
    rest = rest.replace(p.pattern, " ");
  }
  const never = new RegExp(
    INFERENCE_STATE_WORDS_NEVER.source,
    `${INFERENCE_STATE_WORDS_NEVER.flags.replace("g", "")}g`,
  );
  found.push(...(rest.match(never) ?? []).map((h) => h.toLowerCase()));
  return [...new Set(found)];
}

/** One inference: the checked inference, or a short reason code. */
export function checkInference(
  item: unknown,
  facts: WeekFacts,
  taskKeys: Set<string>,
): AiInferenceOut | string {
  if (!isObj(item) || typeof item.text !== "string") return "shape";
  const section = item.section;
  if (!isInferenceSection(section)) return "misplaced";
  const verdict = verifyClaim(item.claim, item.entry_ids, facts);
  if (!verdict.ok) return `claim:${verdict.reason}`;
  // R8.27: the claim must fit the section the model named.
  if (!checkPlacement(verdict.claim, section)) return "misplaced";
  // The only numbers allowed are the ones the claim stated and the server checked.
  const why = checkAiText(
    item.text,
    { maxWords: INFERENCE_MAX_WORDS, maxChars: INFERENCE_MAX_CHARS },
    { taskKeys, numbers: new Set(verdict.counts) },
  );
  if (why) return why;
  const text = item.text.trim();
  const plain = text.replace(PLACEHOLDER, " ");
  if (!INFERENCE_HEDGE.test(plain)) return "not_hedged";
  const hit = firstPatternMatch(plain, INFERENCE_OUTPUT_PATTERNS);
  if (hit) return `pattern:${hit}`;
  if (!stateWordsRecorded(text, verdict.cited)) return "state_word";
  return {
    section,
    text,
    claim: verdict.claim,
    entry_ids: [...new Set(item.entry_ids as string[])],
  };
}

/**
 * The screen, all or nothing (R8.19): the AI version of every section when the output is
 * complete (`isComplete`), else exactly the fixed version of every section. The two are never
 * mixed. The result keeps its placeholders; `fillTrendSections()` adds the names afterwards.
 */
/** True when a title holds this task's placeholder and no other task's (prompt v9). */
export function namesOnlyOwnTask(title: string, taskKey: string): boolean {
  const keys = [...title.matchAll(/\{task:([^}]+)\}/g)].map((m) => m[1]);
  return keys.includes(taskKey) && keys.every((k) => k === taskKey);
}
/** Whether a claim is about exactly one part of the day, and that part is one of `bands`. */
function aboutBands(claim: Claim, bands: Set<TimeGroup>): boolean {
  if (bands.size === 0) return false;
  return claim.where.some(
    (c) =>
      c.field === "time_group" &&
      c.values.length === 1 &&
      bands.has(c.values[0] as TimeGroup),
  );
}
const sentencesOf = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean);
/** The words of a sentence, for comparing two sentences; names are kept as their placeholders. */
const wordSet = (sentence: string) =>
  new Set(
    sentence
      .toLowerCase()
      .replace(/\{task:([a-z0-9_]+)\}/g, " task_$1 ")
      .replace(/\{person\}/g, " person ")
      .replace(/[^a-z0-9_ ]+/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 || /\d/.test(w)),
  );
/** Two sentences that share most of their words say the same thing. */
export const SAME_SENTENCE_SHARE = 0.7;
function saysTheSame(a: Set<string>, b: Set<string>): boolean {
  if (a.size === 0 || b.size === 0) return false;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared += 1;
  return shared / (a.size + b.size - shared) >= SAME_SENTENCE_SHARE;
}
const RESPECTED = /\brespected\b/i;
/**
 * A sentence that repeats an earlier sentence on the screen is taken out (Nishita, 2026-12-03:
 * "significant repetition of information with no new content"). The screen is read from the top:
 * the summary, "What went well", "What might need a change", then "Times of day". A text always
 * keeps at least one sentence. "The choice was respected" lives in "What went well" when it has
 * an item that says so, and is taken out of the other sections. Only whole sentences are
 * removed, so no wording is added and nothing the safety checks passed is changed.
 */
export function dropRepeatedSentences(sections: TrendSections): TrendSections {
  const seen: Set<string>[] = [];
  const wentWellSaysRespected =
    sections.wentWell.status === "ok" &&
    sections.wentWell.items.some((i) => RESPECTED.test(i.text));
  const clean = (text: string, fromWentWell = false): string => {
    const all = sentencesOf(text);
    const kept = all.filter((sentence) => {
      if (!fromWentWell && wentWellSaysRespected && RESPECTED.test(sentence))
        return false;
      const words = wordSet(sentence);
      return !seen.some((s) => saysTheSame(s, words));
    });
    const result = kept.length > 0 ? kept : all.slice(0, 1);
    for (const sentence of result) seen.push(wordSet(sentence));
    return result.join(" ");
  };
  const out: TrendSections = { ...sections };
  if (sections.summary.status === "ok")
    out.summary = { ...sections.summary, text: clean(sections.summary.text) };
  if (sections.wentWell.status === "ok")
    out.wentWell = {
      ...sections.wentWell,
      items: sections.wentWell.items.map((i) => ({
        ...i,
        text: clean(i.text, true),
      })),
    };
  if (sections.needsChange.status === "ok")
    out.needsChange = {
      ...sections.needsChange,
      items: sections.needsChange.items.map((i) => ({
        ...i,
        text: clean(i.text),
      })),
    };
  if (sections.timesOfDay.status === "ok")
    out.timesOfDay = {
      ...sections.timesOfDay,
      text: clean(sections.timesOfDay.text),
    };
  return out;
}
export function applyTrendOutput(
  fixed: TrendSections,
  valid: ValidTrendOutput,
  approvedCards: ApprovedCardRef[],
): TrendSections {
  if (!isComplete(fixed, valid))
    return { ...fixed, sectionSources: { ...fixed.sectionSources } };
  // The verified inferences go under their own section's AI text only (R8.27), never with a
  // Suggestion; the fixed version never has one.
  // Code-found patterns take the slots first, then the AI's own (draft R8.39), at most
  // INFERENCES_PER_SECTION_MAX together (R8.27).
  const inferencesFor = (section: InferenceSection) => {
    const fromCode = (valid.pattern_texts ?? [])
      .filter((p) => p.section === section)
      .map((p) => ({
        text: p.text,
        entryIds: [...p.entry_ids],
        basis: [...p.basis],
      }));
    // An AI pattern about the same part of the day as a code-found one in the same section is
    // left out (draft criterion 39); the code-found one has the stronger evidence.
    const codeBands = new Set(
      (valid.pattern_texts ?? [])
        .filter((p) => p.section === section)
        .flatMap((p) => (p.time_group ? [p.time_group] : [])),
    );
    const fromAi = (valid.inferences ?? [])
      .filter((i) => i.section === section)
      .filter((i) => !aboutBands(i.claim, codeBands))
      .map((i) => ({
        text: i.text,
        entryIds: [...i.entry_ids],
        basis: describeClaim(i.claim),
      }));
    const list = [...fromCode, ...fromAi].slice(0, INFERENCES_PER_SECTION_MAX);
    return list.length > 0 ? { inferences: list } : {};
  };
  const out: TrendSections = {
    ...fixed,
    source: "ai",
    sectionSources: {
      summary: "ai",
      wentWell: "ai",
      needsChange: "ai",
      timesOfDay: "ai",
    },
  };
  if (fixed.summary.status === "ok" && valid.summary !== null)
    out.summary = {
      ...fixed.summary,
      text: valid.summary,
      ...inferencesFor("summary"),
    };
  // "What went well" shows the AI items that passed, in the model's order. With no candidates,
  // the section has no items in either version.
  if (fixed.wentWell.status === "ok" && fixed.wentWell.items.length > 0) {
    const byKey = new Map(fixed.wentWell.items.map((i) => [i.key, i]));
    const items: TrendItem[] = (valid.went_well ?? []).flatMap((a) => {
      const f = byKey.get(a.key);
      return f ? [{ ...f, title: a.title, text: a.text }] : [];
    });
    out.wentWell = {
      status: "ok",
      entryIds: items.flatMap((i) => i.entryIds),
      items,
      ...inferencesFor("went_well"),
    };
  }
  // Every selected item shows, in code's order, each with its AI text (complete means each one
  // has it). Code keeps the reasons, the evidence and the no-suggestion flag (R8.12, R8.16).
  if (fixed.needsChange.status === "ok" && fixed.needsChange.items.length > 0) {
    const byKey = new Map(
      (valid.needs_change ?? []).map((a) => [a.task_key, a]),
    );
    const titles = new Map(approvedCards.map((c) => [c.id, c.title]));
    const suggestionOf = (
      a: AiNeedsChangeOut,
      f: NeedsChangeItem,
    ): TrendSuggestion | null => {
      if (f.noSuggestion) return null;
      // The AI may leave the suggestion out. Then the item keeps the fixed version's suggestion
      // (the caregivers' own pattern, made only when the task went ahead on some days), so an
      // item that may have a suggestion does not lose it because of the model (2026-12-02).
      if (!a.suggestion) return f.suggestion;
      if (a.suggestion.source === "own_pattern")
        return {
          text: a.suggestion.text,
          source: { kind: "own_pattern" },
          byAi: true,
        };
      const title = titles.get(a.suggestion.source);
      return title
        ? {
            text: a.suggestion.text,
            source: { kind: "card", cardId: a.suggestion.source, title },
            byAi: true,
          }
        : null;
    };
    out.needsChange = {
      ...fixed.needsChange,
      items: fixed.needsChange.items.map((f) => {
        const a = byKey.get(f.key)!;
        // The model's title (prompt v9: "{task:KEY}: <its idea>") is used only when it names
        // this item's own task and no other. Otherwise the title is code's, the task's own name,
        // as in the fixed version: v8 titles were vague ("Afternoon task"), so two cards could
        // look the same (2026-12-02).
        return {
          ...f,
          title: namesOnlyOwnTask(a.title, f.key) ? a.title : f.title,
          // A meal or rest always reads the same sentence (Nishita, round 2, option C).
          text: f.timeBound
            ? `{task:${f.key}} is not happening often.`
            : a.text,
          suggestion: suggestionOf(a, f),
        };
      }),
      ...inferencesFor("needs_change"),
    };
  }
  if (fixed.timesOfDay.status === "ok" && valid.times_of_day)
    // The model cannot remove the caveat: it is added here, after validation.
    out.timesOfDay = {
      ...fixed.timesOfDay,
      text: withCaveat(valid.times_of_day.text),
      ...inferencesFor("times_of_day"),
    };
  return dropRepeatedSentences(out);
}
