// Kiro usage log: one file per entry (docs/kiro-usage-log/).
//   node scripts/usage-log.mjs check          checks entry file names and format (CI)
//   node scripts/usage-log.mjs build [--write <path>]
//                                             prints the full log: docs/kiro-usage-log.md, then the
//                                             entry files in file-name order
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MAIN = join(ROOT, "docs/kiro-usage-log.md");
const DIR = join(ROOT, "docs/kiro-usage-log");
const NAME = /^(\d{4}-\d{2}-\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const HEADING = /^### (\d{4}-\d{2}-\d{2}) · [^·]+ · .+$/;

function entryFiles() {
  return readdirSync(DIR)
    .filter((f) => f.endsWith(".md") && f !== "README.md")
    .sort();
}

export function checkEntry(file, text) {
  const problems = [];
  const name = NAME.exec(file);
  if (!name)
    problems.push(
      "file name must be YYYY-MM-DD-person-short-title.md, lower case",
    );
  const lines = text.replace(/\r\n/g, "\n").trimEnd().split("\n");
  const heading = HEADING.exec(lines[0] ?? "");
  if (!heading)
    problems.push("first line must be: ### YYYY-MM-DD · person · short title");
  if (name && heading && name[1] !== heading[1]) {
    problems.push(
      `date in the heading (${heading[1]}) differs from the file name (${name[1]})`,
    );
  }
  const bullets = lines.filter((l) => l.startsWith("- ")).length;
  if (bullets < 2 || bullets > 5)
    problems.push(`needs 2 to 5 bullets, found ${bullets}`);
  if (lines.slice(1).some((l) => l.startsWith("#"))) {
    problems.push("one entry per file: no other headings");
  }
  return problems;
}

function check() {
  let failed = 0;
  const files = entryFiles();
  for (const file of files) {
    for (const p of checkEntry(file, readFileSync(join(DIR, file), "utf8"))) {
      console.error(`docs/kiro-usage-log/${file}: ${p}`);
      failed++;
    }
  }
  if (failed) {
    console.error(
      `\n${failed} problem(s). See docs/kiro-usage-log/README.md for the format.`,
    );
    process.exit(1);
  }
  console.log(`Usage log: ${files.length} entry file(s), all valid.`);
}

function build(args) {
  const parts = [readFileSync(MAIN, "utf8").trimEnd()];
  for (const file of entryFiles())
    parts.push(readFileSync(join(DIR, file), "utf8").trim());
  const out = parts.join("\n\n") + "\n";
  const i = args.indexOf("--write");
  if (i >= 0 && args[i + 1]) {
    writeFileSync(args[i + 1], out);
    console.log(`Wrote ${args[i + 1]}`);
  } else {
    process.stdout.write(out);
  }
}

// Run a command only when this file is executed, not when a test imports `checkEntry`.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === "check") check();
  else if (cmd === "build") build(rest);
  else {
    console.error(
      "Usage: node scripts/usage-log.mjs check | build [--write <path>]",
    );
    process.exit(2);
  }
}
