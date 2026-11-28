// Points this clone's git hooks at .githooks (task 0.10). Runs after `npm install` (the
// `prepare` script) and by hand with `npm run hooks:install`.
// It skips quietly on CI and on hosting builds, and when this is not a git checkout.

import { execFileSync } from "node:child_process";

if (process.env.CI || process.env.NETLIFY || process.env.VERCEL)
  process.exit(0);

try {
  const inside = execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
  if (inside !== "true") process.exit(0);
  execFileSync("git", ["config", "core.hooksPath", ".githooks"], {
    stdio: "ignore",
  });
  console.log(
    "Git hooks installed: this clone now runs .githooks/pre-commit (secret and personal-data check).",
  );
} catch {
  // Not a git checkout, or git is missing. Nothing to install.
}
