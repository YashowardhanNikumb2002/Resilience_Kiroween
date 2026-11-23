// The pull request review rule (decision OD-37). Pure logic, so it can be tested.
//
//   - A pull request by one developer is approved by the other developer.
//   - A pull request by Nishita is approved by a developer.
//   - Nishita also approves anything in the product-owner files below, unless she wrote it.
//   - Your own review never counts. A comment is not an approval.
//
// GitHub cannot enforce this on our private free plan (branch protection and rulesets are
// refused, and CODEOWNERS does not request reviewers), so scripts/review-rule.mjs asks for
// the reviews and reports red until they exist. It is a stop sign, not a lock.

export const YASH = "YashowardhanNikumb2002";
export const SUCHITH = "pinreddysu";
export const NISHITA = "09nishita";
export const DEVELOPERS = [YASH, SUCHITH];

/**
 * Files Nishita reviews as product owner: product requirements, wording, the guidance
 * library, the demo persona, research, decisions, and the two safety and wording steering
 * files. Technical specs (design, tasks) and technical steering are developer reviews.
 * Keep .github/CODEOWNERS and the README table in step with this list.
 */
export const PRODUCT_OWNER_PATHS = [
  /^src\/content\//,
  /^content\//,
  /^seed\//,
  /^docs\/research\//,
  /^docs\/decisions\//,
  /^\.kiro\/specs\/mvp-requirements\/requirements\.md$/,
  /^\.kiro\/steering\/(product-safety|terminology-and-copy)\.md$/,
];

export const productOwnerFiles = (files) =>
  files.filter((file) => PRODUCT_OWNER_PATHS.some((re) => re.test(file)));

/**
 * The state each person left with their latest review that counts.
 * Comments and pending reviews do not change anyone's state. The author is left out.
 * @param {{ user: { login: string } | null, state: string, submitted_at?: string }[]} reviews
 * @returns {Map<string, "APPROVED" | "CHANGES_REQUESTED" | "DISMISSED">}
 */
export function latestStates(reviews, author) {
  const states = new Map();
  const ordered = [...reviews].sort((a, b) =>
    String(a.submitted_at ?? "").localeCompare(String(b.submitted_at ?? "")),
  );
  for (const review of ordered) {
    const login = review.user?.login;
    if (!login || login === author) continue;
    if (review.state === "COMMENTED" || review.state === "PENDING") continue;
    states.set(login, review.state);
  }
  return states;
}

/**
 * Who has to approve.
 * @returns {{ oneOf: string[][], everyone: string[] }}
 *   `oneOf`: groups where any one person approving is enough.
 *   `everyone`: people who must each approve.
 */
export function requirements({ author, files, codingOnlyBy = null }) {
  const oneOf = [];
  const everyone = [];
  if (DEVELOPERS.includes(author)) {
    everyone.push(DEVELOPERS.find((d) => d !== author));
  } else {
    // Nishita, or anyone else: one of the developers reviews.
    oneOf.push([...DEVELOPERS]);
  }
  if (
    author !== NISHITA &&
    !isCodingOnlyWaiver(author, codingOnlyBy) &&
    productOwnerFiles(files).length > 0
  ) {
    everyone.push(NISHITA);
  }
  return { oneOf, everyone };
}

/**
 * The `coding-only` label waives Nishita for a pull request whose only product-owner file
 * changes are technical (for example the fix to a command quoted in a requirement).
 * It counts only when the OTHER developer put it on, so authors cannot waive themselves.
 */
export const CODING_ONLY_LABEL = "coding-only";
export const isCodingOnlyWaiver = (author, labeledBy) =>
  DEVELOPERS.includes(author) &&
  DEVELOPERS.includes(labeledBy) &&
  labeledBy !== author;

/**
 * @param {{ author: string, files: string[], reviews: object[], codingOnlyBy?: string | null }} pr
 *   `codingOnlyBy`: who put the `coding-only` label on, if it is on.
 * @returns {{ ok: boolean, problems: string[], toRequest: string[], waived: boolean }}
 *   `toRequest`: people who still need to be asked, in order, with no repeats.
 *   `waived`: Nishita is not needed because of the `coding-only` label.
 */
export function evaluate({ author, files, reviews, codingOnlyBy = null }) {
  const states = latestStates(reviews, author);
  const approved = (login) => states.get(login) === "APPROVED";
  const { oneOf, everyone } = requirements({ author, files, codingOnlyBy });
  const waived =
    isCodingOnlyWaiver(author, codingOnlyBy) &&
    productOwnerFiles(files).length > 0;
  const problems = [];
  const toRequest = [];
  const ask = (login) => {
    if (!toRequest.includes(login)) toRequest.push(login);
  };

  for (const login of everyone) {
    if (login === NISHITA) {
      const list = productOwnerFiles(files).slice(0, 3).join(", ");
      if (!approved(login)) {
        problems.push(
          `Waiting for an approval from ${login} (product-owner files: ${list})`,
        );
        ask(login);
      }
    } else if (!approved(login)) {
      problems.push(`Waiting for an approval from ${login}`);
      ask(login);
    }
  }
  for (const group of oneOf) {
    if (!group.some(approved)) {
      problems.push(
        `Waiting for an approval from one of: ${group.join(" or ")}`,
      );
      group.forEach(ask);
    }
  }
  for (const [login, state] of states) {
    if (state === "CHANGES_REQUESTED")
      problems.push(`${login} asked for changes`);
  }
  return { ok: problems.length === 0, problems, toRequest, waived };
}
