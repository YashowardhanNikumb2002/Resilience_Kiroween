// Banned-wording scan (task 0.9). Enforces the rules in:
//   .kiro/steering/product-safety.md, .kiro/steering/terminology-and-copy.md,
//   requirements R4.10, R6.6, S-2, S-4, S-8, S-9, OD-21.
//
// It checks text a person could read: string literals and JSX text in src/, plus
// the text in content/ and seed/. Comments, identifiers and docs are not checked.
//
// To allow one deliberate use, put `wording-ok: <reason>` in a comment on the same
// line or on the line above. The reason is required in review.
//
// This is a safety net, not a proof. A clean scan does not mean the wording is
// right. Nishita still approves wording, and the safety-reviewer agent (task 0.13)
// reads text in context.

import ts from "typescript";

/** @typedef {"src" | "content" | "seed"} Area */

/**
 * @typedef {object} Rule
 * @property {string} id
 * @property {string} why        Plain reason, shown in the report.
 * @property {RegExp[]} patterns
 * @property {Area[]} areas      Where the rule applies.
 * @property {boolean} [allowIfNegated]  Skip a text that says "not", "never", "no" and so on.
 * @property {RegExp[]} [excludePaths]   Paths where the rule does not apply.
 */

/** @type {Rule[]} */
export const RULES = [
  {
    id: "judgmental-label",
    why: "Describe what was seen or heard. Do not label the person (R4.10, R6.6).",
    patterns: [
      /\bnon-?complian(?:t|ce)\b/i,
      /\bstubborn\b/i,
      /\bmanipulative\b/i,
      /\brefus(?:e|ed|es|ing|al)\b/i,
      /\b(?:difficult|problem|combative|uncooperative) (?:patient|resident|person)\b/i,
      /\bagitated patient\b/i,
      /\bwandering patient\b/i,
    ],
    areas: ["src", "content", "seed"],
  },
  {
    id: "infantilizing",
    why: "No baby talk or praise that treats the person like a child.",
    patterns: [/\bgood (?:job|boy|girl)\b/i, /\bcute\b/i, /\bnaughty\b/i],
    areas: ["src", "content", "seed"],
  },
  {
    id: "decline-wording",
    why: "Use neutral wording for higher support needs. No decline, worse or failed labels, and no progression language (R8.5).",
    patterns: [
      /\bgetting worse\b/i,
      /\bworsen(?:s|ed|ing)?\b/i,
      /\bdeteriorat\w*/i,
      /\bis declining\b/i,
      /\bcognitive decline\b/i,
      /\bdisease progression\b/i,
      /\bfailed (?:task|attempt)\b/i,
      /\bfail(?:s|ed)? to (?:complete|do|finish|eat|dress|bathe|cooperate)\b/i,
    ],
    areas: ["src", "content", "seed"],
    allowIfNegated: true,
  },
  {
    id: "diagnosis-or-cause",
    why: "Never diagnose, name a stage, or state a cause (S-2, R6.7).",
    patterns: [
      /\bdiagnos(?:is|es|e|ed|ing)\b/i,
      /\bsymptoms? of\b/i,
      /\bcaused by\b/i,
      /\b(?:early|mild|moderate|severe|late)[- ]stage\b/i,
      /\bstage [1-7]\b/i,
    ],
    areas: ["src", "content", "seed"],
    allowIfNegated: true,
  },
  {
    id: "time-left",
    why: "Never predict how long someone has, say they are near the end, or name an end stage. Speak of time together and good moments (S-13, OD-38).",
    patterns: [
      /\b(?:days|weeks|months|years) (?:left )?to live\b/i,
      /\blife expectancy\b/i,
      // Not about a shift, a visit or a task: "how much time is left in this shift" is fine.
      // Not "how much time is left today" or "this evening" either (review on #32).
      /\b(?:little|not much|limited|how much) time (?:is )?left\b(?! (?:in|on|for|before|until) (?:the|this|a|your|today's) (?:shift|day|week|visit|walk|meal|task|break|appointment))(?! (?:today|tonight|this (?:morning|afternoon|evening))\b)/i,
      /\bnot (?:long|much longer) (?:left|now)\b/i,
      // Only about time left to live, not "how long he has slept" (review on #32).
      /\bhow long (?:he|she|they|the person) (?:has|have) (?:left|got left|to live)\b/i,
      // "near the end" only about a life, not "near the end of the shift".
      /(?<!\b(?:shift|day|week|visit|walk|meal|break|movie|song|show|game|book|list|tour) )\b(?:is|are|'s) near(?:ing)? the end\b(?! of (?:the|this|a|his|her|their) (?:shift|day|week|visit|walk|meal))/i,
      /\bnearing the end\b(?! of (?:the|this|a) (?:shift|day|week|visit|walk|meal))/i,
      /\bnear the end of (?:life|(?:his|her|their) life)\b/i,
      // "Final stage of setup" and "the last stage of onboarding" are fine (review on #32).
      /\b(?:end|terminal)[- ]stage\b/i,
      // The final or last stage of the disease or of life, decided on #32: the scanner catches
      // these, not only the reviewer agent. "Final stage of setup" stays fine.
      /\b(?:final|last|late|end|terminal)[- ]stages? of (?:alzheimer'?s|dementia|the disease|(?:his|her|their) (?:illness|life)|life)\b/i,
      /\b(?:final|last)[- ]stage (?:alzheimer'?s|dementia)\b/i,
      /\bterminally ill\b/i,
      /\bprognosis\b/i,
    ],
    areas: ["src", "content", "seed"],
    allowIfNegated: true,
  },
  {
    id: "certainty-or-promise",
    why: "Do not promise that something will work or prove anything (S-7, R7.6).",
    patterns: [
      /\bwill (?:work|help|calm|fix|solve)\b/i,
      /\bguarantee[sd]?\b/i,
      /\bproves?\b/i,
      /\balways works\b/i,
    ],
    areas: ["src", "content", "seed"],
    allowIfNegated: true,
  },
  {
    id: "outcome-claim",
    why: "No claim that the product improves outcomes or is validated (S-9). Trends are descriptive.",
    patterns: [
      /\bclinically (?:proven|validated|tested)\b/i,
      /\bevidence-based\b/i,
      /\bproven\b/i,
      /\bHIPAA[- ]compliant\b/i,
      /\b(?:reduces?|lowers?|prevents?|improves?|cures?) (?:agitation|anxiety|distress|behaviou?rs?|symptoms|burden|memory|outcomes)\b/i,
      /\bcalming (?:colou?rs?|palette|theme|view|interface|design)\b/i,
    ],
    areas: ["src", "content", "seed"],
    allowIfNegated: true,
  },
  {
    id: "dice-name",
    why: "The four checks are informed by, never branded as, DICE or WeCareAdvisor (OD-21, HC-9). Library entries may cite them as sources.",
    patterns: [/\bDICE\b/, /\bWeCareAdvisor\b/],
    areas: ["src"],
  },
  {
    id: "third-party-trademark",
    why: "No third-party trademarks in the UI or the demo (HC-5).",
    patterns: [/\bCentralReach\b/i],
    areas: ["src", "content", "seed"],
  },
  {
    id: "patient-in-ui",
    why: "Say the person's preferred name, not 'patient', in text people read (terminology steering).",
    patterns: [/\bpatients?\b/i],
    areas: ["src"],
  },
  {
    id: "medication-advice",
    why: "No doses, timing or missed-dose advice. Medication is documentation and reminders only (S-4).",
    patterns: [
      /\b\d+(?:\.\d+)?\s?(?:mg|mcg|µg|ml|iu)\b/i,
      /\b(?:increase|decrease|halve|skip|stop|reduce|raise|lower)\b[^.]{0,20}\b(?:dose|dosage|pills?|tablets?|medication|medicine|meds)\b/i,
      /\bstop taking\b/i,
      /\b(?:give|take) (?:it|them|another|the (?:pill|dose|medication|medicine)) later\b/i,
      /\bextra (?:dose|pill)\b/i,
    ],
    areas: ["src", "content"],
    allowIfNegated: true,
    excludePaths: [/red-flag/i],
  },
  {
    id: "deception-or-coercion",
    why: "Favor truthful validation and choice. No lying, tricking, forcing, restraint or punishment (S-8, R7.7, R14.7).",
    patterns: [
      /\b(?:lie to|lying to|tell (?:him|her|them) (?:a )?lie|white lie)\b/i,
      /\bpretend (?:that|to be)\b/i,
      /\btrick(?:ing)? (?:him|her|them)\b/i,
      /\bforce (?:him|her|them)\b/i,
      /\bmake (?:him|her|them) (?:take|eat|go|stay|sit)\b/i,
      /\brestrain(?:t|ts|ed|ing)?\b/i,
      /\bpunish\w*/i,
    ],
    areas: ["src", "content"],
    allowIfNegated: true,
    excludePaths: [/red-flag/i],
  },
];

const NEGATION = /\b(?:not|never|no|without|cannot)\b|n't\b/i;
const ALLOW_MARK = "wording-ok:";

/** @param {string} file @returns {Area | null} */
export function areaOf(file) {
  const f = file.replaceAll("\\", "/");
  if (/^src\//.test(f)) return "src";
  if (/^content\//.test(f)) return "content";
  if (/^seed\//.test(f)) return "seed";
  return null;
}

/** Test files and the report-only folders are not user-facing text. */
export function isScannable(file) {
  const f = file.replaceAll("\\", "/");
  if (!areaOf(f)) return false;
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(f)) return false;
  if (/(^|\/)README\.md$/i.test(f)) return false;
  return /\.(ts|tsx|json|md|txt)$/.test(f);
}

/**
 * Pull out the text a person could read.
 * @param {string} file @param {string} source
 * @returns {{ text: string, line: number }[]}
 */
export function extractTexts(file, source) {
  if (/\.(ts|tsx)$/.test(file)) {
    const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(
      file,
      source,
      ts.ScriptTarget.Latest,
      true,
      kind,
    );
    /** @type {{ text: string, line: number }[]} */
    const out = [];
    const add = (node, text) => {
      if (!text || !text.trim()) return;
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      out.push({ text, line: line + 1 });
    };
    const visit = (node) => {
      if (
        ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)
      ) {
        add(node, node.text);
      } else if (ts.isJsxText(node)) {
        add(node, node.text);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
    return out;
  }
  // JSON, Markdown and text files: every line counts.
  return source
    .split("\n")
    .map((text, i) => ({ text, line: i + 1 }))
    .filter((t) => t.text.trim());
}

/**
 * @param {string} file  Path relative to the repo root.
 * @param {string} source
 * @param {Rule[]} [rules]
 * @returns {{ file: string, line: number, rule: string, why: string, match: string, text: string }[]}
 */
export function scanSource(file, source, rules = RULES) {
  const area = areaOf(file);
  if (!area) return [];
  const lines = source.split("\n");
  const allowed = (line) =>
    (lines[line - 1] ?? "").includes(ALLOW_MARK) ||
    (lines[line - 2] ?? "").includes(ALLOW_MARK);

  const findings = [];
  for (const { text, line } of extractTexts(file, source)) {
    if (allowed(line)) continue;
    for (const rule of rules) {
      if (!rule.areas.includes(area)) continue;
      if (rule.excludePaths?.some((re) => re.test(file))) continue;
      if (rule.allowIfNegated && NEGATION.test(text)) continue;
      for (const pattern of rule.patterns) {
        const m = pattern.exec(text);
        if (m) {
          findings.push({
            file,
            line,
            rule: rule.id,
            why: rule.why,
            match: m[0],
            text: text.trim().slice(0, 100),
          });
          break;
        }
      }
    }
  }
  return findings;
}
