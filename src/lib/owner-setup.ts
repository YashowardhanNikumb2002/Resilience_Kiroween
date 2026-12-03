/**
 * The owner's first-time setup (task 1.13, R15.8): the order of the steps and where each one
 * opens. The database decides which steps are done (owner_setup_progress()); this file only puts
 * them in order and picks where to go. No wording lives here: the screen's labels go in
 * src/content once Nishita approves them.
 */
export const OWNER_SETUP_STEPS = [
  "circle",
  "profile",
  "caregivers",
  "schedule",
  "access",
] as const;
export type OwnerSetupStepKey = (typeof OWNER_SETUP_STEPS)[number];
/**
 * Where each step opens. The setup links the existing screens in order (task 1.13). `/schedule`
 * is the Schedule tab from task 3.11; the access settings open from each member's row on
 * `/more/members` (task 1.14).
 */
export const OWNER_SETUP_HREF: Record<OwnerSetupStepKey, string> = {
  circle: "/sign-up",
  profile: "/more/intake",
  caregivers: "/more/members",
  schedule: "/schedule",
  access: "/more/members",
};
export type OwnerSetupStep = {
  key: OwnerSetupStepKey;
  done: boolean;
  optional: boolean;
};
export type OwnerSetupProgress = {
  /** False for the seeded demo circle and once the owner has finished the setup. */
  required: boolean;
  demo: boolean;
  finishedAt: string | null;
  steps: OwnerSetupStep[];
  /** The first step that is not done, required or optional, or null when all are done. */
  next: OwnerSetupStepKey | null;
  /** True when every required step is done, so the owner may finish. */
  canFinish: boolean;
};
const isStepKey = (v: unknown): v is OwnerSetupStepKey =>
  typeof v === "string" && (OWNER_SETUP_STEPS as readonly string[]).includes(v);
/**
 * Turns the database answer into the typed progress, in the fixed order. Anything unexpected
 * (a missing step, a wrong type) returns null, so the caller shows an error instead of guessing.
 */
export function parseOwnerSetupProgress(
  raw: unknown,
): OwnerSetupProgress | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.required !== "boolean" || typeof r.demo !== "boolean")
    return null;
  if (!Array.isArray(r.steps)) return null;
  const byKey = new Map<OwnerSetupStepKey, OwnerSetupStep>();
  for (const s of r.steps) {
    if (!s || typeof s !== "object") return null;
    const { key, done, optional } = s as Record<string, unknown>;
    if (
      !isStepKey(key) ||
      typeof done !== "boolean" ||
      typeof optional !== "boolean"
    )
      return null;
    byKey.set(key, { key, done, optional });
  }
  const steps: OwnerSetupStep[] = [];
  for (const key of OWNER_SETUP_STEPS) {
    const step = byKey.get(key);
    if (!step) return null;
    steps.push(step);
  }
  const next = steps.find((s) => !s.done)?.key ?? null;
  return {
    required: r.required,
    demo: r.demo,
    finishedAt: typeof r.finished_at === "string" ? r.finished_at : null,
    steps,
    next,
    canFinish: steps.every((s) => s.optional || s.done),
  };
}
/**
 * Where the owner goes when they open the setup: the first open step, or null when the setup is
 * not needed (demo circle or finished) or every step is done (the screen offers "finish").
 */
export function ownerSetupResumeHref(p: OwnerSetupProgress): string | null {
  if (!p.required || p.next === null) return null;
  return OWNER_SETUP_HREF[p.next];
}
