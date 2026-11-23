// Dependency license scan. Run with `npm run scan:licenses`.
// Exits 1 if a dependency that ships with the app has a license outside the policy.
// Policy: scripts/license-policy.json (draft until OD-18 is decided).

import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { scanLock } from "./lib/licenses.mjs";

const root = resolve(import.meta.dirname, "..");
const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
const policy = JSON.parse(
  readFileSync(join(root, "scripts", "license-policy.json"), "utf8"),
);
const result = scanLock(lock, policy);

console.log(`License scan: ${result.total} packages in package-lock.json.`);
console.log(
  `  allowed: ${result.byClass.allowed}   needs a look: ${result.byClass.review}   blocked: ${result.byClass.blocked}`,
);

if (result.review.size > 0) {
  console.log("\nNeeds a look (passes, but a person decides before we ship):");
  for (const [license, names] of result.review) {
    const base = license
      .split(/\s+(?:AND|OR)\s+/)
      .find((id) => Object.hasOwn(policy.review, id));
    console.log(
      `  ${license}: ${names.length} package(s), for example ${names.slice(0, 3).join(", ")}`,
    );
    if (base) console.log(`    note: ${policy.review[base]}`);
  }
}
if (result.blockedDev.length > 0) {
  console.log("\nBlocked, but development tools only (listed, does not fail):");
  for (const b of result.blockedDev) console.log(`  ${b.name}  ${b.license}`);
}
if (result.blocked.length > 0) {
  console.log(
    "\nBLOCKED (ships with the app, license is unknown or not in the policy):",
  );
  for (const b of result.blocked) console.log(`  ${b.name}  ${b.license}`);
  console.log(
    "\nCheck the license, then either replace the package or add it to scripts/license-policy.json with a reason.",
  );
  process.exit(1);
}
console.log("\nNo blocked dependencies.");
