// Code-path guard for guidance sources (task 4.1 done-when, R7.5, P-2; product safety: guidance
// comes only from approved knowledge-library entries, and never from forum posts or other
// user-generated content).
//
// In guidance, suggestion and AI code (the same paths as the care-instructions guard):
// Rule 1: a table read (`.from("...")`) must be on ALLOWED_TABLES: the approved library, the
//         profile fields the owner marked for guidance (the database checks which ones), and the
//         guidance log itself. ABC notes, handoffs, task notes and every other caregiver-written
//         table are out of reach (design "Context used and consent": not used in P0).
// Rule 2: a database function call (`.rpc("...")`) must be on ALLOWED_FUNCTIONS.
// Rule 3: no network calls or web addresses. P0 guidance has no AI and no live fetch; a provider
//         is added only when the team chooses one (OI-6), in a reviewed pull request. One
//         exception (task 4.4): a screen may call this app's own routes with a literal path
//         starting "/api/", for example fetch("/api/guidance"). A computed address, a full URL or
//         any other call is still flagged.
//
// Add a name to a list only in a reviewed pull request. The database is the real lock (RLS and
// record_guidance_request() checks); this guard keeps the code from even trying.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const ALLOWED_TABLES = [
  "knowledge_sources",
  "scenario_cards",
  "scenario_card_options",
  "red_flag_rules",
  "profile_fields",
  "person_profiles",
  "guidance_requests",
];
export const ALLOWED_FUNCTIONS = [
  "record_guidance_request",
  // 4.3: true or false only, no record contents.
  "guidance_consent",
  "guidance_record_signals",
];

const RESTRICTED_PATH =
  /(^|[/._-])(guidance|suggestions?|ai|assistant|llm|prompts?)([/._-]|$)/i;
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const TEST = /\.test\.(ts|tsx|js|jsx|mjs|cjs)$/;
const TABLE_READ = /\.from\(\s*["'`]([^"'`]+)["'`]/g;
const FUNCTION_CALL = /\.rpc\(\s*["'`]([^"'`]+)["'`]/g;
const NETWORK = /\bfetch\s*\(|https?:\/\/|\bXMLHttpRequest\b|\bWebSocket\b/;
// fetch("/api/...") or fetch(`/api/...`) with a literal same-origin path: removed before the check.
const OWN_ROUTE = /\bfetch\s*\(\s*(["'`])\/api\/[A-Za-z0-9/_-]*\1/g;

export function checkFile(path, text) {
  if (!RESTRICTED_PATH.test(path) || TEST.test(path)) return [];
  const problems = [];
  for (const [, table] of text.matchAll(TABLE_READ)) {
    if (!ALLOWED_TABLES.includes(table))
      problems.push(
        `${path}: guidance code may not read "${table}" (only the approved library and guidance fields)`,
      );
  }
  for (const [, fn] of text.matchAll(FUNCTION_CALL)) {
    if (!ALLOWED_FUNCTIONS.includes(fn))
      problems.push(`${path}: guidance code may not call "${fn}"`);
  }
  if (NETWORK.test(text.replace(OWN_ROUTE, "")))
    problems.push(
      `${path}: guidance code may not call the network or name a web address (no live sources in P0)`,
    );
  return problems;
}

function walk(dir, root, out) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, root, out);
    else if (SOURCE.test(name))
      out.push(relative(root, full).split(sep).join("/"));
  }
  return out;
}

export function checkTree(root, dir = "src") {
  const problems = [];
  for (const path of walk(join(root, dir), root, [])) {
    problems.push(...checkFile(path, readFileSync(join(root, path), "utf8")));
  }
  return problems;
}
