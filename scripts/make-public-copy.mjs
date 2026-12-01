#!/usr/bin/env node
// Builds the clean tree for the public repository (task 6.6, OD-19, OI-21 option i). It copies only
// tracked files, leaves out what the policy file says stays private, and adds the LICENSE, the
// license section in the README, the file headers and the library notice from
// docs/legal/notices.md. It never touches git history: the output is a plain folder, and the team
// creates the new repository from it with the private commit address.
//
//   node scripts/make-public-copy.mjs                 plan only, nothing is written
//   node scripts/make-public-copy.mjs --out ../copy   write the tree into ../copy (must be empty or new)
//
// Nothing here publishes anything. The repo stays private until all three members agree (HC-2).
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  copyFileSync,
} from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const policy = JSON.parse(
  readFileSync(join(root, "scripts/public-copy-policy.json"), "utf8"),
);
const notices = readFileSync(join(root, "docs/legal/notices.md"), "utf8");

/** The first fenced block under the heading that starts with `## <n>.` in notices.md. */
function noticeBlock(n) {
  const start = notices.indexOf(`\n## ${n}.`);
  if (start < 0) throw new Error(`notices.md has no section ${n}`);
  const open = notices.indexOf("```", start);
  const bodyStart = notices.indexOf("\n", open) + 1;
  const close = notices.indexOf("```", bodyStart);
  if (open < 0 || close < 0)
    throw new Error(`notices.md section ${n} has no block`);
  return notices.slice(bodyStart, close).trimEnd();
}

const COPYRIGHT_LINE = noticeBlock(1).split("\n")[1];
const README_LICENSE = noticeBlock(2);
const LIBRARY_NOTICE = noticeBlock(8);
const HEADER_LINES = noticeBlock(3).split("\n");

const args = process.argv.slice(2);
const outIndex = args.indexOf("--out");
const out = outIndex >= 0 ? resolve(args[outIndex + 1] ?? "") : null;
if (outIndex >= 0 && !args[outIndex + 1]) {
  console.error("--out needs a folder.");
  process.exit(2);
}

const tracked = execFileSync("git", ["ls-files", "-z"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean);

const isExcluded = (file) =>
  policy.exclude.some(
    (p) => file === p || file.startsWith(p.endsWith("/") ? p : `${p}/`),
  );
const kept = tracked.filter((f) => !isExcluded(f));
const dropped = tracked.filter(isExcluded);

// Code files get the three-line header. Generated and third-party files are skipped.
const HEADER_EXT = new Map([
  [".ts", "//"],
  [".tsx", "//"],
  [".mjs", "//"],
  [".js", "//"],
  [".sql", "--"],
]);
const SKIP_HEADER = (f) =>
  f.endsWith(".d.ts") ||
  f === "next-env.d.ts" ||
  /(^|\/)node_modules\//.test(f);
const headerFor = (file) => {
  if (SKIP_HEADER(file)) return null;
  const marker = HEADER_EXT.get(extname(file));
  if (!marker) return null;
  return HEADER_LINES.map((l) => l.replace(/^\/\/ ?/, ""))
    .map((l) => `${marker} ${l}`)
    .join("\n");
};
function withHeader(file, text) {
  const header = headerFor(file);
  if (!header || text.includes("SPDX-License-Identifier")) return text;
  // A first line starting with #! must stay first.
  if (text.startsWith("#!")) {
    const nl = text.indexOf("\n");
    return `${text.slice(0, nl + 1)}${header}\n${text.slice(nl + 1)}`;
  }
  return `${header}\n${text}`;
}

const headered = kept.filter((f) => headerFor(f));
console.log(`Tracked files:            ${tracked.length}`);
console.log(`Left out (policy):        ${dropped.length}`);
for (const f of dropped) console.log(`  - ${f}`);
console.log(`Copied:                   ${kept.length}`);
console.log(`Getting a file header:    ${headered.length}`);
console.log("Added: LICENSE, README license section, content/library notice");
console.log("\nStill to decide before publishing (copied as they are):");
for (const item of policy.reviewBeforePublishing)
  console.log(`  ? ${item.path}: ${item.why}`);
console.log(`\nCopyright line used (confirm legal names): ${COPYRIGHT_LINE}`);
console.log(
  'Not done here: the footer "Source code" link (needs the new repository\'s address) and git history.',
);

if (!out) {
  console.log("\nPlan only. Run again with --out <folder> to write the tree.");
  process.exit(0);
}
if (existsSync(out) && readdirSync(out).length > 0) {
  console.error(`\n${out} is not empty. Use a new or empty folder.`);
  process.exit(1);
}
mkdirSync(out, { recursive: true });
const binary = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".pdf",
]);
for (const file of kept) {
  const to = join(out, file);
  mkdirSync(dirname(to), { recursive: true });
  if (binary.has(extname(file).toLowerCase()) || !headerFor(file)) {
    copyFileSync(join(root, file), to);
  } else {
    writeFileSync(to, withHeader(file, readFileSync(join(root, file), "utf8")));
  }
}
copyFileSync(
  join(root, "docs/legal/LICENSE-AGPL-3.0.draft.txt"),
  join(out, "LICENSE"),
);
const readmePath = join(out, "README.md");
writeFileSync(
  readmePath,
  `${readFileSync(readmePath, "utf8").trimEnd()}\n\n${README_LICENSE}\n`,
);
const libReadme = join(out, "content/library/README.md");
mkdirSync(dirname(libReadme), { recursive: true });
writeFileSync(
  libReadme,
  `${existsSync(libReadme) ? `${readFileSync(libReadme, "utf8").trimEnd()}\n\n` : ""}${LIBRARY_NOTICE}\n`,
);
console.log(`\nWritten to ${out}`);
