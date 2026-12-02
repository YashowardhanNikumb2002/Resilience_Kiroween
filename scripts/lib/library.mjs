// Checks content/library/library.json before it is imported (task 4.2, R7.3, R7.14, HC-9, S-4,
// S-8; design "Library content model and approval workflow").
//
// The database repeats the important rules (CHECKs and triggers in 4.1 and its follow-ups), so a
// file that slips past this check still cannot be imported. This check runs first, with no
// database, so a mistake shows up in `npm test` and in the pull request, with a plain message.
import { scanSource } from "./wording.mjs";

const SLUG = /^[a-z0-9-]{1,80}$/;
const TAG = /^[a-z][a-z0-9_]{1,40}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = ["draft", "approved", "retired"];
const SCENARIOS = [
  "outing_conflict",
  "declined_task",
  "other_situation",
  "general_safety",
];
const RULE_KINDS = ["keyword", "record", "answer"];
// Same list as the database CHECK knowledge_sources_not_forum (no forum or user content).
const FORUM =
  /(reddit\.com|alzconnected\.org|facebook\.com|quora\.com|twitter\.com|(^|[/.])x\.com|tiktok\.com|instagram\.com|youtube\.com|medium\.com|linkedin\.com|pinterest\.|substack\.com|healthunlocked\.com|tumblr\.com|discord\.(com|gg)|whatsapp\.com|telegram\.(org|me)|(^|[/.])forums?[./]|\/forums?(\/|$)|\/community(\/|$)|\/groups?(\/|$))/i;
// Danger guidance is limited to distance, hazards, emergency services and the clinician (4.2).
const RESTRAINT =
  /\b(restrain|restraint|tie (?:him|her|them)|hold (?:him|her|them) down|lock (?:him|her|them) in)\b/i;

// Same pattern as the database CHECK knowledge_sources_terms_checked (HC-9, review on #62).
const TERMS_UNCHECKED = /\bnot\s+(?:yet\s+)?checked\b/i;
// A paraphrase is a short summary in our own words, not a copy of the page (HC-9). The limit is a
// backstop; the no-copying rule still relies on Nishita's review.
const MAX_SUMMARY = 800;
const blank = (v) => typeof v !== "string" || v.trim() === "";
/** An approved entry may not keep fields Kiro drafted that Nishita has not seen (review on #62). */
const drafted = (e) => Array.isArray(e?._drafted) && e._drafted.length > 0;
const isDate = (v) =>
  typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(v));

/**
 * @param {unknown} lib  The parsed file.
 * @param {string} [text]  The raw file text, for the wording scan (line numbers).
 * @returns {string[]}  Problems in plain words. Empty means the file may be imported.
 */
export function checkLibrary(lib, text) {
  const problems = [];
  const add = (where, what) => problems.push(`${where}: ${what}`);
  if (!lib || typeof lib !== "object" || Array.isArray(lib))
    return ["The file must be one JSON object."];
  if (!Number.isInteger(lib.version))
    add("file", "needs a whole-number version");
  for (const key of ["sources", "scenario_cards"])
    if (!Array.isArray(lib[key])) add("file", `needs a "${key}" list`);
  if (problems.length) return problems;

  const sources = new Map();
  const seen = new Set();
  for (const [i, s] of lib.sources.entries()) {
    const where = `source ${s?.slug ?? `#${i + 1}`}`;
    if (!SLUG.test(String(s?.slug)))
      add(where, "slug must be lower-case letters, digits and hyphens");
    if (seen.has(s?.slug)) add(where, "slug is used twice");
    seen.add(s?.slug);
    const status = s?.status ?? "draft";
    if (!STATUSES.includes(status)) add(where, `unknown status "${status}"`);
    for (const f of ["title", "publisher", "url_or_citation"])
      if (blank(s?.[f])) add(where, `${f} is required`);
    const url = String(s?.url_or_citation ?? "");
    if (FORUM.test(url))
      add(where, "forums and social sites cannot be sources");
    // Same rule as the database CHECK knowledge_sources_https (#61): anything that looks like a
    // link ("://", a leading "//", or a scheme such as "mailto:") must be https.
    const looksLikeLink =
      url.includes("://") ||
      /^\s*\/\//.test(url) ||
      /^\s*[a-z][a-z0-9+.-]*:\S/i.test(url);
    if (looksLikeLink && !/^https:\/\//i.test(url))
      add(where, "a web address must start with https://");
    for (const f of ["published_or_reviewed_on", "approved_on"])
      if (s?.[f] != null && !isDate(s[f]))
        add(where, `${f} must be a date (YYYY-MM-DD)`);
    if (status === "approved") {
      // Same fields as the CHECK knowledge_sources_approved_complete.
      for (const f of [
        "paraphrased_summary",
        "applicability",
        "limitations",
        "terms_check_note",
        "reviewer",
      ])
        if (blank(s[f])) add(where, `approved, so ${f} is required`);
      for (const f of ["published_or_reviewed_on", "approved_on"])
        if (!isDate(s[f])) add(where, `approved, so ${f} is required`);
      if (TERMS_UNCHECKED.test(String(s.terms_check_note ?? "")))
        add(
          where,
          "approved, so the publisher's terms must be checked first: terms_check_note still says not checked",
        );
      if (drafted(s))
        add(
          where,
          "approved, so _drafted must be empty: keep or change each drafted field first",
        );
    }
    if (String(s?.paraphrased_summary ?? "").length > MAX_SUMMARY)
      add(
        where,
        `paraphrased_summary is over ${MAX_SUMMARY} characters; keep it a short summary in our own words`,
      );
    if (s?.slug) sources.set(s.slug, status);
  }

  const cardSlugs = new Set();
  for (const [i, c] of lib.scenario_cards.entries()) {
    const where = `card ${c?.slug ?? `#${i + 1}`}`;
    if (!SLUG.test(String(c?.slug)))
      add(where, "slug must be lower-case letters, digits and hyphens");
    if (cardSlugs.has(c?.slug)) add(where, "slug is used twice");
    cardSlugs.add(c?.slug);
    const status = c?.status ?? "draft";
    if (!STATUSES.includes(status)) add(where, `unknown status "${status}"`);
    if (!SCENARIOS.includes(c?.scenario_key))
      add(where, `unknown scenario "${c?.scenario_key}"`);
    if (blank(c?.title)) add(where, "title is required");
    if (c?.approved_on != null && !isDate(c.approved_on))
      add(where, "approved_on must be a date (YYYY-MM-DD)");
    if (
      c?.match_keywords != null &&
      !(
        Array.isArray(c.match_keywords) &&
        c.match_keywords.every(
          (g) =>
            Array.isArray(g) &&
            g.every((w) => typeof w === "string" && w.trim()),
        )
      )
    )
      add(where, "match_keywords must be a list of word groups");
    if (
      c?.match_tags != null &&
      !(
        Array.isArray(c.match_tags) &&
        c.match_tags.every((t) => typeof t === "string" && TAG.test(t))
      )
    )
      add(
        where,
        "match_tags must be a list of tag keys, like distress_during_hygiene",
      );
    const options = Array.isArray(c?.options) ? c.options : [];
    if (c?.options != null && !Array.isArray(c.options))
      add(where, "options must be a list");
    if (options.length > 3)
      add(where, "a card shows at most three options (R7.2)");
    const positions = new Set();
    for (const o of options) {
      if (![1, 2, 3].includes(o?.position))
        add(where, "option position must be 1, 2 or 3");
      if (positions.has(o?.position))
        add(where, `option position ${o?.position} is used twice`);
      positions.add(o?.position);
      if (blank(o?.option_text)) add(where, `option ${o?.position} needs text`);
      if (RESTRAINT.test(String(o?.option_text ?? "")))
        add(where, `option ${o?.position} suggests restraint (S-8)`);
      if (!sources.has(o?.source))
        add(
          where,
          `option ${o?.position} names source "${o?.source}", which is not in the file`,
        );
      else if (status === "approved" && sources.get(o.source) !== "approved")
        add(
          where,
          `approved, so option ${o?.position}'s source "${o.source}" must be approved too`,
        );
    }
    if (status === "approved") {
      // Same fields as the CHECK scenario_cards_approved_complete (S-7, R7.2).
      for (const f of [
        "plain_explanation",
        "uncertainty_statement",
        "seek_help_text",
        "reviewer",
      ])
        if (blank(c[f])) add(where, `approved, so ${f} is required`);
      if (!isDate(c.approved_on))
        add(where, "approved, so approved_on is required");
      if (c.scenario_key !== "general_safety" && options.length === 0)
        add(where, "approved, so it needs at least one option");
      if (drafted(c))
        add(
          where,
          "approved, so _drafted must be empty: keep or change each drafted field first",
        );
    }
  }

  const ruleSlugs = new Set();
  for (const [i, r] of (lib.red_flag_rules ?? []).entries()) {
    const where = `rule ${r?.slug ?? `#${i + 1}`}`;
    if (!SLUG.test(String(r?.slug)))
      add(where, "slug must be lower-case letters, digits and hyphens");
    if (ruleSlugs.has(r?.slug)) add(where, "slug is used twice");
    ruleSlugs.add(r?.slug);
    if (!RULE_KINDS.includes(r?.kind)) add(where, `unknown kind "${r?.kind}"`);
    if (blank(r?.category)) add(where, "category is required");
    if (
      !r?.pattern_or_params ||
      typeof r.pattern_or_params !== "object" ||
      Array.isArray(r.pattern_or_params)
    )
      add(where, "pattern_or_params must be an object");
    const status = r?.status ?? "draft";
    if (!STATUSES.includes(status)) add(where, `unknown status "${status}"`);
    if (
      status === "approved" &&
      (blank(r.approved_by) || !isDate(r.approved_on))
    )
      add(where, "approved, so approved_by and approved_on are required");
  }

  // The project's wording rules (diagnosis, doses, cause, coercion and so on), on every line.
  if (typeof text === "string")
    for (const f of scanSource("content/library/library.json", text))
      add(`line ${f.line}`, `${f.why} ("${f.match}")`);
  return problems;
}
