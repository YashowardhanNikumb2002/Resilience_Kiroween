// Dependency license scan logic (task 0.9). Reads package-lock.json, which lists a
// license for every package on every platform, so the result does not depend on
// which computer runs it.
//
// Classes: "allowed" passes. "review" passes but is listed so a person looks at it.
// "blocked" fails: unknown, missing, or a license not in the policy (for example
// GPL, AGPL, SSPL or "UNLICENSED"). Policy lives in scripts/license-policy.json.

const RANK = { allowed: 0, review: 1, blocked: 2 };

/** @param {string} id @param {{ allowed: string[], review: Record<string,string> }} policy */
export function classifyId(id, policy) {
  const clean = id.trim().replace(/\+$/, "");
  if (policy.allowed.includes(clean)) return "allowed";
  if (Object.hasOwn(policy.review, clean)) return "review";
  return "blocked";
}

/**
 * Evaluate an SPDX expression. "A AND B" needs both, so the stricter class wins.
 * "A OR B" lets the user pick, so the looser class wins. "X WITH exception" counts as X.
 * @param {string | undefined | null} expression
 */
export function classifyExpression(expression, policy) {
  if (!expression || typeof expression !== "string") return "blocked";
  const tokens = expression
    .replace(/\(/g, " ( ")
    .replace(/\)/g, " ) ")
    .split(/\s+/)
    .filter(Boolean);
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function parseOr() {
    let result = parseAnd();
    while (peek() === "OR") {
      next();
      const rhs = parseAnd();
      result = RANK[rhs] < RANK[result] ? rhs : result;
    }
    return result;
  }
  function parseAnd() {
    let result = parseTerm();
    while (peek() === "AND") {
      next();
      const rhs = parseTerm();
      result = RANK[rhs] > RANK[result] ? rhs : result;
    }
    return result;
  }
  function parseTerm() {
    const t = next();
    if (t === undefined) return "blocked";
    if (t === "(") {
      const inner = parseOr();
      if (peek() === ")") next();
      return inner;
    }
    let cls = classifyId(t, policy);
    if (peek() === "WITH") {
      next();
      next(); // the exception name
    }
    return cls;
  }
  const result = parseOr();
  return pos < tokens.length ? "blocked" : result; // leftover tokens: not a valid expression
}

/** Name of a lockfile entry such as "node_modules/@scope/pkg". */
export function nameOf(path) {
  const i = path.lastIndexOf("node_modules/");
  return i === -1 ? path : path.slice(i + "node_modules/".length);
}

/**
 * @param {{ packages: Record<string, any> }} lock
 * @param {{ allowed: string[], review: Record<string,string> }} policy
 */
export function scanLock(lock, policy) {
  const result = {
    total: 0,
    byClass: { allowed: 0, review: 0, blocked: 0 },
    review: new Map(),
    blocked: [],
    blockedDev: [],
  };
  for (const [path, pkg] of Object.entries(lock.packages ?? {})) {
    if (path === "") continue; // the project itself
    result.total += 1;
    const license = typeof pkg.license === "string" ? pkg.license : undefined;
    const cls = classifyExpression(license, policy);
    result.byClass[cls] += 1;
    if (cls === "review") {
      const list = result.review.get(license) ?? [];
      list.push(nameOf(path));
      result.review.set(license, list);
    } else if (cls === "blocked") {
      const entry = {
        name: nameOf(path),
        license: license ?? "(none)",
        dev: Boolean(pkg.dev),
      };
      // A build tool that is never shipped does not decide our own license, so dev-only
      // problems are listed but do not fail the check.
      (pkg.dev ? result.blockedDev : result.blocked).push(entry);
    }
  }
  return result;
}
