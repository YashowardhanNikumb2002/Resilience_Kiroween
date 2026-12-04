import "server-only";
import type { BasicCondition, Claim, ClaimCondition } from "./claims";

/**
 * Where an AI pattern may show (task 5.3, design "Patterns and inferences", placement check,
 * R8.27, draft for Nishita). Pure: no network, no database, no logging.
 *
 * The model names the section of each inference. `checkPlacement` runs after `verifyClaim`, on
 * the claim's `where` conditions, and accepts the section only when the claim fits it:
 * - `went_well`: a top-level condition selects tasks that went ahead (`status` with only
 *   `completed` or `own_choice`), good moments (`moment_polarity` with only `good`) or calmer
 *   outcomes (`outcome` with only `more_comfortable`), and no condition anywhere in the claim
 *   (an `after` condition included) is about a task not done (`status` `not_done` or any
 *   `not_done_choice`);
 * - `needs_change`: a top-level condition selects only `status` `not_done`;
 * - `times_of_day`: a top-level `time_group` condition;
 * - `summary`: any verified claim.
 * A misfit is dropped with nothing in its place. At most INFERENCES_PER_SECTION_MAX are kept per
 * section, in the model's order, so a positive pattern cannot push out one about a real change.
 */
export const INFERENCE_SECTIONS = [
  "summary",
  "went_well",
  "needs_change",
  "times_of_day",
] as const;
export type InferenceSection = (typeof INFERENCE_SECTIONS)[number];
export const INFERENCES_PER_SECTION_MAX = 2;

export function isInferenceSection(v: unknown): v is InferenceSection {
  return (
    typeof v === "string" &&
    (INFERENCE_SECTIONS as readonly string[]).includes(v)
  );
}

const only = (c: BasicCondition, allowed: string[]) =>
  c.values.length > 0 && c.values.every((v) => allowed.includes(v));

function aboutNotDone(conditions: ClaimCondition[]): boolean {
  return conditions.some((c) =>
    c.field === "after"
      ? aboutNotDone(c.where)
      : c.field === "not_done_choice" ||
        (c.field === "status" && c.values.includes("not_done")),
  );
}

export function checkPlacement(
  claim: Claim,
  section: InferenceSection,
): boolean {
  const top = claim.where.filter(
    (c): c is BasicCondition => c.field !== "after",
  );
  switch (section) {
    case "summary":
      return true;
    case "went_well":
      return (
        !aboutNotDone(claim.where) &&
        top.some(
          (c) =>
            (c.field === "status" && only(c, ["completed", "own_choice"])) ||
            (c.field === "moment_polarity" && only(c, ["good"])) ||
            (c.field === "outcome" && only(c, ["more_comfortable"])),
        )
      );
    case "needs_change":
      return top.some((c) => c.field === "status" && only(c, ["not_done"]));
    case "times_of_day":
      return top.some((c) => c.field === "time_group");
  }
}
