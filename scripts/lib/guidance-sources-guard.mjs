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
// Rule 4 (task 5.3, OD-43, OD-46): the AI adapter, src/server/guidance/model.ts, is the one
//         exception to rule 3. It may name exactly ADAPTER_URLS (the OpenAI Responses API) and
//         nothing else; any other address or a direct fetch(...) call there is still flagged.
// Rule 5 (task 5.3, design "P0 AI card matching", step 7): code in src/server/trends/ may import
//         from src/server/guidance/ only the adapter file, and from it only the names in
//         TRENDS_ALLOWED_IMPORTS. No default, namespace or re-export import, and no other
//         guidance module. This applies to every file there, whatever its name.
//
// Add a name to a list only in a reviewed pull request. The database is the real lock (RLS and
// record_guidance_request() checks); this guard keeps the code from even trying.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";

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

export const ADAPTER_FILE = "src/server/guidance/model.ts";
export const ADAPTER_URLS = ["https://api.openai.com/v1/responses"];
export const TRENDS_ALLOWED_IMPORTS = ["GuidanceModel", "summarizeWeek"];
const TRENDS_PATH = /^src\/server\/trends\//;
const GUIDANCE_DIR = "src/server/guidance";

const RESTRICTED_PATH =
  /(^|[/._-])(guidance|suggestions?|ai|assistant|llm|prompts?)([/._-]|$)/i;
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const TEST = /\.test\.(ts|tsx|js|jsx|mjs|cjs)$/;
const TABLE_READ = /\.from\(\s*["'`]([^"'`]+)["'`]/g;
const FUNCTION_CALL = /\.rpc\(\s*["'`]([^"'`]+)["'`]/g;
const NETWORK = /\bfetch\s*\(|https?:\/\/|\bXMLHttpRequest\b|\bWebSocket\b/;
// fetch("/api/...") or fetch(`/api/...`) with a literal same-origin path: removed before the check.
const OWN_ROUTE = /\bfetch\s*\(\s*(["'`])\/api\/[A-Za-z0-9/_-]*\1/g;

// import ... from "x", export ... from "x", import "x" and import("x").
const STATIC_IMPORT =
  /\b(import|export)\s+(type\s+)?([^;"'`]*?)\s*from\s*["'`]([^"'`]+)["'`]/g;
const BARE_IMPORT = /\bimport\s*["'`]([^"'`]+)["'`]/g;
const DYNAMIC_IMPORT = /\bimport\s*\(\s*([^)]*)\)/g;

/** The repo path a module specifier points at, or null for a package. */
function resolveSpecifier(from, spec) {
  if (spec.startsWith("@/")) return posix.normalize(`src/${spec.slice(2)}`);
  if (spec.startsWith("."))
    return posix.normalize(posix.join(posix.dirname(from), spec));
  return null;
}
const inGuidance = (target) =>
  target !== null &&
  (target === GUIDANCE_DIR || target.startsWith(`${GUIDANCE_DIR}/`));
const isAdapter = (target) =>
  target !== null &&
  target.replace(/\.(ts|tsx|js|mjs)$/, "") ===
    ADAPTER_FILE.replace(/\.ts$/, "");

/** Rule 5: what trends code may take from guidance code. */
export function checkTrendsImports(path, text) {
  if (!TRENDS_PATH.test(path) || TEST.test(path)) return [];
  const problems = [];
  const bad = (why) => problems.push(`${path}: trends code ${why}`);
  for (const [, kind, , clause, spec] of text.matchAll(STATIC_IMPORT)) {
    const target = resolveSpecifier(path, spec);
    if (!inGuidance(target)) continue;
    if (!isAdapter(target)) {
      bad(`may not import "${spec}" (only ${ADAPTER_FILE})`);
      continue;
    }
    const braces = /^\{([^}]*)\}$/.exec(clause.trim());
    if (kind === "export" || !braces) {
      bad(
        `may import from the adapter only by name (${TRENDS_ALLOWED_IMPORTS.join(", ")})`,
      );
      continue;
    }
    for (const raw of braces[1].split(",")) {
      const name = raw
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/)[0]
        .trim();
      if (name && !TRENDS_ALLOWED_IMPORTS.includes(name))
        bad(
          `may not import "${name}" from the adapter (only ${TRENDS_ALLOWED_IMPORTS.join(", ")})`,
        );
    }
  }
  for (const [, spec] of text.matchAll(BARE_IMPORT))
    if (inGuidance(resolveSpecifier(path, spec)))
      bad(`may not import "${spec}"`);
  for (const [, arg] of text.matchAll(DYNAMIC_IMPORT)) {
    const literal = /^["'`]([^"'`]+)["'`]$/.exec(arg.trim());
    if (!literal || inGuidance(resolveSpecifier(path, literal[1])))
      bad("may not import guidance code at run time");
  }
  return problems;
}

export function checkFile(path, text) {
  const problems = [...checkTrendsImports(path, text)];
  if (!RESTRICTED_PATH.test(path) || TEST.test(path)) return problems;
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
  let rest = text.replace(OWN_ROUTE, "");
  if (path === ADAPTER_FILE)
    for (const url of ADAPTER_URLS) rest = rest.replaceAll(`"${url}"`, '""');
  if (NETWORK.test(rest))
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
