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
/** Record-based signals from guidance_record_signals(), plus the "Is anyone in danger?" answer. */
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
  scenario_key: "outing_conflict" | "declined_task" | "general_safety";
  title: string;
  plain_explanation: string;
  uncertainty_statement: string;
  seek_help_text: string;
  match_keywords: string[][];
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
  /** True when the rules could not be evaluated, so the notice is shown to be safe. */
  redFlagCheckFailed: boolean;
  escalationFirst: boolean;
  sourceIds: string[];
  contextRefs: { table: "profile_fields"; id: string; field: string }[];
  uncertaintyStatement: string;
  disclaimerVersion: string;
};

// ---------------------------------------------------------------------------------------------

/** Lower case, straight apostrophes, punctuation to spaces, single spaces. */
export function normalize(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
}
/** Does the normalized text contain this word or phrase, on word boundaries? */
const hasPhrase = (normText: string, phrase: string) => {
  const p = normalize(phrase).trim();
  return p.length > 0 && normText.includes(` ${p} `);
};

const SIGNALS = [
  "unresolved_tasks",
  "escalating_support",
  "record_flag",
  "safety_yes",
] as const;

/**
 * Keyword rules: `{ "any": ["had a fall", "fell"] }` matches when any phrase is in the text.
 * Record and answer rules: `{ "signal": "unresolved_tasks" }` matches when that signal is true.
 * Anything else is a broken rule, and a broken rule fails closed.
 */
export function evaluateRedFlags(
  text: string,
  signals: Signals,
  rules: readonly RedFlagRule[],
): { matched: string[]; failed: boolean } {
  const matched: string[] = [];
  let failed = false;
  const norm = normalize(text ?? "");
  for (const rule of rules) {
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
        if (signals[signal as keyof Signals] === true) matched.push(rule.id);
      } else {
        throw new Error("unknown rule kind");
      }
    } catch {
      failed = true;
    }
  }
  return { matched: [...new Set(matched)].sort(), failed };
}

/**
 * Typed text: each card scores the number of its keyword groups with at least one hit (a group
 * is a list of words or phrases that mean the same thing). The highest score of at least 1 wins;
 * ties go to the lower priority number, then the lower slug. A picked scenario takes the card for
 * that scenario. The "no approved match" card never wins a match.
 */
export function matchScenario(
  input: { text?: string; scenarioKey?: Card["scenario_key"] },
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
    const score = (card.match_keywords ?? []).filter(
      (group) =>
        Array.isArray(group) &&
        group.some(
          (phrase) => typeof phrase === "string" && hasPhrase(norm, phrase),
        ),
    ).length;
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
  redFlags: { matched: string[]; failed: boolean };
  consentPersonalized: boolean;
  fields: readonly ContextField[];
  preferredName: string | null;
}): GuidanceResponse {
  const { card, fallback, redFlags, consentPersonalized } = args;
  const fields = consentPersonalized ? args.fields : [];
  const preferredName = consentPersonalized ? args.preferredName : null;
  const items: ResponseItem[] = [];
  const escalationFirst = redFlags.matched.length > 0 || redFlags.failed;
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
