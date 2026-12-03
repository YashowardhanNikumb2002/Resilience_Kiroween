import "server-only";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import { BEHAVIOR_TAGS, LABELS } from "@/content/standard-texts";
import type { BasicCondition, Claim, ClaimField } from "./claims";
/**
 * Plain words for the checked claim behind an AI pattern (task 5.3, R8.22 to R8.26): what the
 * pattern is based on, shown under the AI's sentence. Built by code from the claim the server
 * verified, never written by the model, so the details are exact. Pure; task names and the person
 * stay placeholders (`{task:<key>}`, `{person}`) that `fillTrendSections` fills, so nothing here
 * needs a name.
 */
const label = (map: Record<string, string>, key: string) => map[key] ?? key;
function valueWords(field: ClaimField, value: string): string {
  const W = L.patternValues;
  switch (field) {
    case "task":
      return `{task:${value}}`;
    case "time_group":
      return label(L.bands, value);
    case "status":
      return label(W.status, value);
    case "not_done_choice":
      return label(LABELS.notDoneChoice as Record<string, string>, value);
    case "moment_polarity":
      return label(W.momentPolarity, value);
    case "moment_tag":
      return (
        (BEHAVIOR_TAGS as Record<string, { label: string } | undefined>)[value]
          ?.label ?? value
      );
    case "outcome":
      return label(LABELS.abcOutcome as Record<string, string>, value);
    case "tip_tried":
      return label(W.tipTried, value);
    case "weekday":
      return value.charAt(0).toUpperCase() + value.slice(1);
  }
}
const conditionWords = (c: BasicCondition) =>
  L.patternCondition(
    L.patternFields[c.field],
    c.values.map((v) => valueWords(c.field, v)),
  );
/** One line per part of the claim: the count, each condition, what came earlier, the comparison. */
export function describeClaim(claim: Claim): string[] {
  const lines = [L.patternCount(claim.subject, claim.count)];
  for (const c of claim.where) {
    if (c.field === "after")
      lines.push(
        L.patternAfter(c.subject, c.where.map(conditionWords).join("; ")),
      );
    else lines.push(conditionWords(c));
  }
  if (claim.compare)
    lines.push(
      L.patternCompare(
        L.patternCompareOther[claim.compare.field],
        claim.subject,
        claim.compare.count,
      ),
    );
  return lines;
}
