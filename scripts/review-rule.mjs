// Review rule check (decision OD-37). Runs in GitHub Actions on every pull request and review.
//
//   1. When a pull request opens (or is reopened, or leaves draft), it asks for the reviewers
//      the rule needs.
//   2. On every run it checks whether the required approvals exist. It exits 1 (red) until they do.
//
// The logic is in scripts/lib/review-rule.mjs. GitHub cannot make this check required on our
// private free plan, so red means "do not merge yet", and it is on the people to respect it.

import { appendFileSync } from "node:fs";
import { CODING_ONLY_LABEL, evaluate } from "./lib/review-rule.mjs";

const {
  GITHUB_TOKEN,
  REPO,
  PR_NUMBER,
  EVENT_ACTION = "",
  GITHUB_STEP_SUMMARY,
} = process.env;
if (!GITHUB_TOKEN || !REPO || !PR_NUMBER) {
  console.error(
    "This needs GITHUB_TOKEN, REPO and PR_NUMBER in the environment.",
  );
  process.exit(2);
}

async function call(path, options = {}) {
  const response = await fetch(`https://api.github.com${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  if (!response.ok) {
    throw new Error(
      `${options.method ?? "GET"} ${path} -> ${response.status} ${await response.text()}`,
    );
  }
  return response.status === 204 ? null : response.json();
}

async function all(path) {
  const items = [];
  for (let page = 1; page <= 10; page += 1) {
    const batch = await call(
      `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`,
    );
    items.push(...batch);
    if (batch.length < 100) break;
  }
  return items;
}

function summarize(lines) {
  console.log(lines.join("\n"));
  if (GITHUB_STEP_SUMMARY)
    appendFileSync(GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
}

const pr = await call(`/repos/${REPO}/pulls/${PR_NUMBER}`);
if (pr.draft) {
  summarize([
    "### Review rule",
    "This pull request is a draft. The rule applies when it is ready for review.",
  ]);
  process.exit(0);
}

const author = pr.user.login;
const changed = await all(`/repos/${REPO}/pulls/${PR_NUMBER}/files`);
// A moved file counts under its old and its new path.
const files = changed.flatMap((f) =>
  f.previous_filename ? [f.filename, f.previous_filename] : [f.filename],
);
const reviews = await all(`/repos/${REPO}/pulls/${PR_NUMBER}/reviews`);

// Who put the `coding-only` label on, if it is on now. The latest labeled or unlabeled event wins.
const events = await all(`/repos/${REPO}/issues/${PR_NUMBER}/events`);
let codingOnlyBy = null;
for (const event of events) {
  if (event.label?.name !== CODING_ONLY_LABEL) continue;
  if (event.event === "labeled") codingOnlyBy = event.actor?.login ?? null;
  if (event.event === "unlabeled") codingOnlyBy = null;
}

const result = evaluate({ author, files, reviews, codingOnlyBy });

const alreadyAsked = (pr.requested_reviewers ?? []).map((u) => u.login);
const route = ["opened", "reopened", "ready_for_review"].includes(EVENT_ACTION);
let asked = [];
if (route) {
  const need = result.toRequest.filter(
    (login) => login !== author && !alreadyAsked.includes(login),
  );
  if (need.length > 0) {
    try {
      await call(`/repos/${REPO}/pulls/${PR_NUMBER}/requested_reviewers`, {
        method: "POST",
        body: JSON.stringify({ reviewers: need }),
      });
      asked = need;
    } catch (error) {
      // Not being able to ask must not hide the real result.
      console.warn(
        `Could not request reviewers (${error.message}). Please ask them in the pull request.`,
      );
    }
  }
}

const lines = ["### Review rule", `Pull request by **${author}**.`];
if (asked.length > 0) lines.push(`Asked for review: ${asked.join(", ")}.`);
if (result.waived) {
  lines.push(
    `Nishita is not asked: ${codingOnlyBy} marked this pull request \`${CODING_ONLY_LABEL}\` (its product-owner file changes are technical).`,
  );
}
if (result.ok) {
  lines.push("All required approvals are in. Merge when CI is green.");
} else {
  lines.push(
    "**Not ready to merge yet:**",
    ...result.problems.map((p) => `- ${p}`),
  );
  lines.push(
    "",
    "The author merges only after these are cleared. See OD-37 in the requirements.",
  );
}
summarize(lines);
process.exit(result.ok ? 0 : 1);
