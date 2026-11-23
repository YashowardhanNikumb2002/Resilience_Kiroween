// Banned-wording scan. Run with `npm run scan:wording`. Exits 1 if it finds anything.
// The rules and how to allow a deliberate use are in scripts/lib/wording.mjs.

import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { isScannable, scanSource } from "./lib/wording.mjs";

const root = resolve(import.meta.dirname, "..");

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return [full];
  });
}

const findings = [];
let filesScanned = 0;
for (const area of ["src", "content", "seed"]) {
  let files = [];
  try {
    files = walk(join(root, area));
  } catch {
    continue; // the folder does not exist yet
  }
  for (const full of files) {
    const rel = relative(root, full).replaceAll("\\", "/");
    if (!isScannable(rel)) continue;
    filesScanned += 1;
    findings.push(...scanSource(rel, readFileSync(full, "utf8")));
  }
}

console.log(`Wording scan: ${filesScanned} files checked.`);
if (findings.length === 0) {
  console.log("No banned wording found.");
  process.exit(0);
}
console.log(`\n${findings.length} problem(s):\n`);
for (const f of findings) {
  console.log(`${f.file}:${f.line}  [${f.rule}]  "${f.match}"`);
  console.log(`    text: ${f.text}`);
  console.log(`    why:  ${f.why}`);
}
console.log(
  "\nIf a use is deliberate, add a comment `wording-ok: <reason>` on that line or the line above, and say why in the pull request.",
);
process.exit(1);
