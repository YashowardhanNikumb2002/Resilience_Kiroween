import "server-only";
import { STANDARD_TEXTS } from "@/content/standard-texts";

/**
 * The guidance engine (task 4.3, R7.1 to R7.10, S-3, S-7; design "Guidance Design" and
 * "Guidance module interface"). Pure functions: no database, no network, no clock, no randomness,
 * so the same input and library always give the same response (property E).
 *
 * - evaluateRedFlags(): transparent rules over the caregiver's words and record signals. It fails
 *   closed: if a rule cannot be evaluated, the urgent notice is shown.
 * - matchScenario(): picks one approved card, or none.
 * - buildResponse(): the R7.2 structure. The urgent notice is the first item whenever any rule
 *   matched or evaluation failed (property K). The disclaimer, the uncertainty line and when to get
 *   help are always present. Options come only from the approved card, at most three.
 *
 * Nothing here diagnoses, states a cause, or mentions medication beyond the approved texts, and
 * nothing here writes to the plan, the profile or care instructions (R7.15).
 */

/** The version of `guidanceDisclaimer` in src/content/standard-texts.ts (approved 2026-11-25).
 * record_guidance_request() accepts only this value. */
export const DISCLAIMER_VERSION = "2026-11-25";

export type RedFlagRule = {
  id: string;
  slug: string;
  category: string;
  kind: "keyword" | "record" | "answer";
  pattern_or_params: Record<string, unknown>;
};
/** Record-based signals from guidance_record_signals(), plus the the danger question (`dangerQuestion`) answer. */
export type Signals = {
  unresolved_tasks?: boolean;
  escalating_support?: boolean;
  record_flag?: boolean;
  safety_yes?: boolean;
};
export type Source = {
  id: string;
  title: string;
  publisher: string;
  url_or_citation: string;
  published_or_reviewed_on: string | null;
};
export type CardOption = {
  id: string;
  position: number;
  option_text: string;
  source: Source;
  preference_template: string | null;
};
export type Card = {
  id: string;
  slug: string;
  scenario_key:
    "outing_conflict" | "declined_task" | "other_situation" | "general_safety";
  title: string;
  plain_explanation: string;
  uncertainty_statement: string;
  seek_help_text: string;
  match_keywords: string[][];
  /** Moment buttons (behavior tag keys) that show this card's tips; each counts as one group (3.3). */
  match_tags?: string[];
  priority: number;
  options: CardOption[];
};
/** A confirmed profile field the owner marked for guidance, readable by this caregiver. */
export type ContextField = {
  id: string;
  field_key: string;
  value_text: string;
  recorded_by: string;
};

export type ResponseItem =
  | { kind: "escalation"; lines: [string, string] }
  | { kind: "title"; text: string }
  | { kind: "no_match"; text: string }
  | { kind: "explanation"; text: string }
  | {
      kind: "option";
      label: "Suggestion";
      optionId: string;
      position: number;
      text: string;
      source: Source;
      /** Only from a confirmed field marked for guidance, with consent; shown as Recorded. */
      personal?: { text: string; label: "Recorded"; fieldIds: string[] };
    }
  | { kind: "general_only"; text: string }
  | { kind: "uncertainty"; text: string }
  | { kind: "seek_help"; text: string }
  | { kind: "disclaimer"; text: string };

export type GuidanceResponse = {
  items: ResponseItem[];
  responseMode: "card" | "no_match";
  matchedCardId: string | null;
  redFlagRuleIds: string[];
  /** Built-in rules that matched (they always apply), and "Safety check" for the safety answer. */
  builtInFlags: string[];
  /** True when the rules could not be evaluated, so the notice is shown to be safe. */
  redFlagCheckFailed: boolean;
  escalationFirst: boolean;
  sourceIds: string[];
  contextRefs: { table: "profile_fields"; id: string; field: string }[];
  uncertaintyStatement: string;
  disclaimerVersion: string;
};

// ---------------------------------------------------------------------------------------------

/** Unicode-normalized (NFKC), lower case, straight apostrophes, punctuation to spaces, single spaces. */
export function normalize(text: string): string {
  return ` ${text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * Does the normalized text contain this word or phrase, on word boundaries? The last word may
 * also end in s, es, ed or ing, so "fall" finds "falls" and "falling" (review on #63).
 */
const hasPhrase = (normText: string, phrase: string) => {
  const p = normalize(phrase).trim();
  if (p.length === 0) return false;
  return new RegExp(` ${escape(p)}(?:s|es|ed|ing)? `).test(normText);
};

const SIGNALS = [
  "unresolved_tasks",
  "escalating_support",
  "record_flag",
  "safety_yes",
] as const;

/**
 * Built-in rules. They always apply, next to any approved rules (review on #63), so the urgent
 * notice never depends on library content being in place. The categories are the ones
 * Nishita approved under OI-1 (#57), with the phrases from her list. They err toward showing the
 * notice: a false alarm is safer than a missed one. Approved database rules add to them.
 */
export const BUILT_IN_KEYWORD_RULES: readonly {
  category: string;
  any: readonly string[];
  /** Phrases removed from the text before this category is checked ("fell asleep" is not a fall). */
  except?: readonly string[];
}[] = [
  {
    category: "Sudden change from baseline",
    any: [
      "suddenly",
      "all of a sudden",
      "out of the blue",
      "not like him",
      "not like her",
      "not like them",
      "not himself",
      "not herself",
      "not acting right",
      "much worse",
      "changed overnight",
    ],
  },
  {
    category: "Fall or injury",
    any: [
      "fell",
      "fall",
      "fallen",
      "head injury",
      "on the ground",
      "banged his head",
      "banged her head",
      "banged their head",
      "bumped his head",
      "bumped her head",
      "bumped their head",
      "tripped",
      "slipped",
      "on the floor",
      "can't get up",
      "cannot get up",
      "hit head",
      "hit his head",
      "hit her head",
      "bump on the head",
      "bleeding",
      "injured",
      "hurt himself",
      "hurt herself",
      "cut himself",
      "cut herself",
      "cut themselves",
      "limping",
    ],
    except: ["fell asleep", "fall asleep", "falling asleep", "fallen asleep"],
  },
  {
    category: "New confusion",
    any: [
      "new confusion",
      "more confused",
      "hallucinating",
      "very confused",
      "doesn't recognize",
      "didn't recognize",
      "can't tell where",
      "doesn't know where",
      "doesn't know who",
      "seeing things",
      "hearing things",
      "not making sense",
    ],
  },
  {
    category: "Medication concern",
    any: [
      "missed dose",
      "skipped dose",
      "forgot pill",
      "forgot medication",
      "forgot his medication",
      "forgot her medication",
      "double dose",
      "took twice",
      "took too many",
      // wording-ok: a word a caregiver might type, matched to show the urgent notice; never advice
      "overdose",
      // wording-ok: words a caregiver might type, matched to show the urgent notice; never shown as advice
      "pills twice",
      // wording-ok: as above
      "medicine twice",
      // wording-ok: as above
      "medication twice",
      // wording-ok: words a caregiver might type, matched to show the urgent notice; never shown as advice
      "extra pill",
      "wrong pill",
      "wrong medicine",
      "unsure if taken",
      "not sure if taken",
    ],
  },
  {
    category: "Unsafe exit",
    any: [
      "left the house",
      "went out alone",
      "out the door alone",
      // Any person: "we cannot find Henry". This also matches "can't find my keys", which shows the
      // notice when it isn't needed; a missed person is worse (review on #63).
      "can't find",
      "cannot find",
      "couldn't find",
      "could not find",
      "keeps wandering",
      "door was open",
      "door was left open",
      "walked out the door",
      "out the front door",
      "wandered off",
      "wandering off",
      "gone missing",
      "went outside alone",
      "is missing",
      "got lost",
      "lost outside",
    ],
  },
  {
    category: "Immediate danger",
    any: [
      "emergency",
      "can't breathe",
      "cannot breathe",
      "not breathing",
      "trouble breathing",
      "unconscious",
      "passed out",
      "fainted",
      "won't wake",
      "can't wake",
      "cannot wake",
      "couldn't wake",
      "unresponsive",
      "not waking up",
      "will not wake",
      "choking",
      "choked",
      "seizure",
      "face drooping",
      "face is drooping",
      "face drooped",
      "slurred speech",
      "on fire",
      "smell smoke",
      "smelled smoke",
      "burned",
      "burnt",
    ],
  },
  {
    category: "Concerning physical symptoms",
    any: [
      "chest pain",
      "severe pain",
      "fever",
      "vomiting",
      "throwing up",
      "very weak",
      "dizzy",
      "very sleepy",
      "not drinking",
      "hasn't eaten all day",
    ],
  },
];
const BUILT_IN_SIGNALS = [
  "unresolved_tasks",
  "escalating_support",
  "record_flag",
] as const;

export type RedFlagResult = {
  /** Ids of approved database rules that matched (recorded in the guidance log). */
  matched: string[];
  /** Categories matched by built-in rules, or "Safety check" for a yes to the danger question (`dangerQuestion`). */
  builtIn: string[];
  /** True when a rule or the signals could not be read; the notice shows to be safe. */
  failed: boolean;
};

/**
 * Keyword rules: `{ "any": ["had a fall", "fell"] }` matches when any phrase is in the text.
 * Record and answer rules: `{ "signal": "unresolved_tasks" }` matches when that signal is true.
 * Anything else is a broken rule, and a broken rule fails closed. The built-in keyword rules and
 * signals always apply as well, so an approved rule only adds coverage. A yes to "Is anyone in
 * danger?" always shows the notice, whatever the rules say (R14.6).
 */
export function evaluateRedFlags(
  text: string,
  signals: Signals | null | undefined,
  rules: readonly RedFlagRule[] | null | undefined,
): RedFlagResult {
  const matched: string[] = [];
  const builtIn: string[] = [];
  let failed = false;
  const norm = normalize(text ?? "");
  // Signals must be true or false. Anything else cannot be trusted.
  const sig: Signals = {};
  if (signals == null || typeof signals !== "object") failed = true;
  else
    for (const k of SIGNALS) {
      const v = (signals as Record<string, unknown>)[k];
      if (v === undefined) continue;
      if (typeof v !== "boolean") failed = true;
      else sig[k] = v;
    }
  if (!Array.isArray(rules)) failed = true;
  const list = Array.isArray(rules) ? rules : [];
  for (const rule of list) {
    try {
      const p = rule.pattern_or_params;
      if (rule.kind === "keyword") {
        const any = p.any;
        if (
          !Array.isArray(any) ||
          any.length === 0 ||
          !any.every((x) => typeof x === "string")
        )
          throw new Error("bad keyword rule");
        if ((any as string[]).some((phrase) => hasPhrase(norm, phrase)))
          matched.push(rule.id);
      } else if (rule.kind === "record" || rule.kind === "answer") {
        const signal = p.signal;
        if (
          typeof signal !== "string" ||
          !(SIGNALS as readonly string[]).includes(signal)
        )
          throw new Error("bad signal rule");
        if (sig[signal as keyof Signals] === true) matched.push(rule.id);
      } else {
        throw new Error("unknown rule kind");
      }
    } catch {
      failed = true;
    }
  }
  // The built-in rules always apply, next to the approved ones: an approved rule adds coverage
  // and never removes any (review on #63: one approved "had a fall" rule used to switch off every
  // other category).
  // `except` phrases are removed one piece at a time, so "She fell. Asleep now" and "She fell,
  // asleep now" are still a fall. Any character that is not a letter, a digit, a plain space or an
  // apostrophe is a hard break: commas, dashes, colons, brackets, ellipses and new lines too
  // (Suchith's reviews of #63). Red-flag phrases are still matched across the whole note.
  const sentences = (text ?? "")
    .split(/[^\p{L}\p{N} '\u2018\u2019\u02bc]+/u)
    .map(normalize);
  for (const r of BUILT_IN_KEYWORD_RULES) {
    const text = sentences
      .map((sentence) =>
        (r.except ?? []).reduce(
          (t, phrase) => t.replaceAll(normalize(phrase), " "),
          sentence,
        ),
      )
      .join(" ");
    if (r.any.some((phrase) => hasPhrase(text, phrase)))
      builtIn.push(r.category);
  }
  for (const k of BUILT_IN_SIGNALS)
    if (sig[k] === true) builtIn.push(`signal:${k}`);
  if (sig.safety_yes === true) builtIn.push("Safety check");
  return {
    matched: [...new Set(matched)].sort(),
    builtIn: [...new Set(builtIn)].sort(),
    failed,
  };
}

/**
 * Typed text: each card scores the number of its keyword groups with at least one hit (a group
 * is a list of words or phrases that mean the same thing). A tapped moment button adds one more
 * group when the card lists that tag in `match_tags` (Log a moment, task 3.3). The highest score of
 * at least 1 wins; ties go to the lower priority number, then the lower slug. A picked scenario
 * takes the card for that scenario. The "no approved match" card never wins a match.
 */
export function matchScenario(
  input: {
    text?: string;
    scenarioKey?: Card["scenario_key"];
    tagKey?: string;
  },
  cards: readonly Card[],
): Card | null {
  const candidates = cards
    .filter((c) => c.scenario_key !== "general_safety")
    .slice()
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0),
    );
  if (input.scenarioKey)
    return candidates.find((c) => c.scenario_key === input.scenarioKey) ?? null;
  const norm = normalize(input.text ?? "");
  let best: Card | null = null;
  let bestScore = 0;
  for (const card of candidates) {
    const score =
      (card.match_keywords ?? []).filter(
        (group) =>
          Array.isArray(group) &&
          group.some(
            (phrase) => typeof phrase === "string" && hasPhrase(norm, phrase),
          ),
      ).length +
      (input.tagKey && (card.match_tags ?? []).includes(input.tagKey) ? 1 : 0);
    if (score > bestScore) {
      best = card;
      bestScore = score;
    }
  }
  return best;
}

/** Fills {field_key} placeholders. Any placeholder without an allowed field: no line at all. */
function personalize(
  template: string | null,
  fields: readonly ContextField[],
  preferredName: string | null,
): { text: string; fieldIds: string[] } | null {
  if (!template) return null;
  const used: string[] = [];
  let missing = false;
  const text = template.replace(/\{([a-z][a-z0-9_]*)\}/g, (_, key: string) => {
    if (key === "preferred_name") {
      if (!preferredName) missing = true;
      return preferredName ?? "";
    }
    const f = fields.find((x) => x.field_key === key);
    if (!f) {
      missing = true;
      return "";
    }
    used.push(f.id);
    return f.value_text;
  });
  return missing ? null : { text, fieldIds: used };
}

/**
 * Builds the response a caregiver sees, in display order. `card` is the matched card, or null
 * for "no match"; `fallback` is the approved "no approved match" card when there is one.
 * Personal lines need consent and come only from the fields passed in, which the adapter limits
 * to confirmed fields marked for guidance that this caregiver may read.
 */
export function buildResponse(args: {
  card: Card | null;
  fallback: Card | null;
  redFlags: RedFlagResult;
  consentPersonalized: boolean;
  fields: readonly ContextField[];
  preferredName: string | null;
}): GuidanceResponse {
  const { card, fallback, redFlags, consentPersonalized } = args;
  const fields = consentPersonalized ? args.fields : [];
  const preferredName = consentPersonalized ? args.preferredName : null;
  const items: ResponseItem[] = [];
  const escalationFirst =
    redFlags.matched.length > 0 ||
    redFlags.builtIn.length > 0 ||
    redFlags.failed;
  if (escalationFirst)
    items.push({
      kind: "escalation",
      lines: [
        STANDARD_TEXTS.escalationEmergency.text,
        STANDARD_TEXTS.escalationUrgent.text,
      ],
    });
  const used = new Set<string>();
  const sourceIds: string[] = [];
  let uncertainty: string;
  let seekHelp: string;
  if (card) {
    items.push({ kind: "title", text: card.title });
    items.push({ kind: "explanation", text: card.plain_explanation });
    const options = card.options
      .slice()
      .sort((a, b) => a.position - b.position)
      .slice(0, 3);
    for (const o of options) {
      const personal = personalize(
        o.preference_template,
        fields,
        preferredName,
      );
      personal?.fieldIds.forEach((id) => used.add(id));
      if (!sourceIds.includes(o.source.id)) sourceIds.push(o.source.id);
      items.push({
        kind: "option",
        label: "Suggestion",
        optionId: o.id,
        position: o.position,
        text: o.option_text,
        source: o.source,
        ...(personal
          ? {
              personal: {
                text: personal.text,
                label: "Recorded" as const,
                fieldIds: personal.fieldIds,
              },
            }
          : {}),
      });
    }
    if (used.size === 0)
      items.push({
        kind: "general_only",
        text: STANDARD_TEXTS.generalGuidanceOnly.text,
      });
    uncertainty = card.uncertainty_statement;
    seekHelp = card.seek_help_text;
  } else {
    // R7.4: say so, and show general safety and escalation information. No ungrounded answer.
    items.push({
      kind: "no_match",
      text: fallback?.plain_explanation ?? STANDARD_TEXTS.noApprovedMatch.text,
    });
    uncertainty =
      fallback?.uncertainty_statement ?? STANDARD_TEXTS.noApprovedMatch.text;
    seekHelp =
      fallback?.seek_help_text ??
      `${STANDARD_TEXTS.escalationEmergency.text} ${STANDARD_TEXTS.escalationUrgent.text}`;
  }
  items.push({ kind: "uncertainty", text: uncertainty });
  items.push({ kind: "seek_help", text: seekHelp });
  items.push({
    kind: "disclaimer",
    text: STANDARD_TEXTS.guidanceDisclaimer.text,
  });
  return {
    items,
    responseMode: card ? "card" : "no_match",
    matchedCardId: card?.id ?? null,
    redFlagRuleIds: redFlags.matched,
    builtInFlags: redFlags.builtIn,
    redFlagCheckFailed: redFlags.failed,
    escalationFirst,
    sourceIds,
    contextRefs: fields
      .filter((f) => used.has(f.id))
      .map((f) => ({
        table: "profile_fields" as const,
        id: f.id,
        field: f.field_key,
      })),
    uncertaintyStatement: uncertainty,
    disclaimerVersion: DISCLAIMER_VERSION,
  };
}
