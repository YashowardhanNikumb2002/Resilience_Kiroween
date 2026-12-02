// Code-path guard for care instructions (task 1.6, R3.5, S-10; design "Clinician instructions are
// protected", defence layer 2).
//
// Rule 1: guidance, suggestion and AI code never mentions care instructions at all, neither the
//         table nor the write function. Guidance does not even read them (data minimization).
// Rule 2: anywhere else in src/, the write function `save_clinician_instruction` may be called
//         only from the files listed in ALLOWED_WRITERS: the owner's care-instructions screen
//         and its server code, once they exist. Add a file here only in a reviewed pull request.
// Rule 1 also covers clinician-recommended items (task 2.5, R13.7): no AI or suggestion feature
//         may create, edit or confirm one, so that code does not mention the table or its writers.
//
// The database is the real lock (only owners, only through the function). This guard keeps an AI
// or suggestion feature from even trying.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const ALLOWED_WRITERS = [
  // The owner's care-instructions screen (task 1.6).
  "src/app/api/profile/instructions/route.ts",
  // Clinician-recommended items (task 2.5, R13). These two routes call add_ and
  // decide_clinician_recommendation(); deciding a medication reference saves a care instruction.
  // They are people's screens, not AI or suggestion code, and the database lets only the owner
  // decide (R13.3). Being listed here exempts them from Rule 2 only: Rule 1 still applies to any
  // AI or suggestion path, and any other new writer needs its own reviewed entry (review on #114).
  "src/app/api/recommendations/route.ts",
  "src/app/api/recommendations/[recommendationId]/decide/route.ts",
];

const RESTRICTED_PATH =
  /(^|[/._-])(guidance|suggestions?|ai|assistant|llm|prompts?)([/._-]|$)/i;
const MENTION =
  /clinician_instructions|save_clinician_instruction|clinician_recommendations|add_clinician_recommendation|decide_clinician_recommendation/;
// Review on #69: the recommendation writers too, so a module with an ordinary name is flagged.
const WRITE_CALL =
  /save_clinician_instruction|add_clinician_recommendation|decide_clinician_recommendation/;
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;

export function checkFile(path, text) {
  const problems = [];
  if (RESTRICTED_PATH.test(path) && MENTION.test(text)) {
    problems.push(
      `${path}: guidance, suggestion or AI code must not touch care instructions`,
    );
  } else if (WRITE_CALL.test(text) && !ALLOWED_WRITERS.includes(path)) {
    problems.push(
      `${path}: only the files in ALLOWED_WRITERS may call the care-instruction or recommendation writers`,
    );
  }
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
