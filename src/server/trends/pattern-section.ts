import "server-only";
import { capPerSection, type ChangePoint } from "./change-point";
import type { GroupDifference } from "./detect";
import type { UnusualDay } from "./unusual-day";

/**
 * Which section a code-found pattern belongs to, and the merge of both detectors' results (draft
 * R8.34 and R8.39, `docs/decisions/trends-baseline-and-detectors-draft.md`). Proposal for Yash and
 * Nishita: none of this is approved, and it holds no wording.
 *
 * Which patterns survive the cap: the ones with the strongest evidence (smallest p-value), then the
 * largest difference. A single day has few task rows, so its difference in points is large by
 * chance alone; ranking by points let two unusual days push out a broad pattern in a live check
 * (2026-12-03).
 *
 * Section rule (R8.27: a pattern shows only where it fits, so a positive pattern cannot push out
 * one about a real change):
 * - more tasks not done than before ("rise")  -> "What might need a change" (`needsChange`)
 * - fewer tasks not done than before ("fall") -> "What went well" (`wentWell`)
 * "Times of day" keeps its own counts (R8.17). A pattern is placed in one section only, so it is
 * never shown twice. Each section keeps at most 2 (R8.27), the largest differences first.
 */

export type CodeFoundPattern =
  | ({ kind: "groupDifference" } & GroupDifference)
  | ({ kind: "changePoint" } & ChangePoint)
  | ({ kind: "unusualDay" } & UnusualDay);

export type PatternSection = "needsChange" | "wentWell";

export function sectionOfPattern(pattern: {
  pointsDifference: number;
}): PatternSection {
  return pattern.pointsDifference > 0 ? "needsChange" : "wentWell";
}

/**
 * Two results that say the same thing are shown once. The same part of the day and the same
 * direction from the period-against-earlier-days comparison and from the change-point detector
 * count as the same thing, and the larger difference is kept. "A hard moment earlier" is its own
 * claim and is never merged with them.
 */
function sameThingKey(p: CodeFoundPattern): string {
  const direction = p.pointsDifference > 0 ? "rise" : "fall";
  if (p.kind === "unusualDay") return `day:${p.day}:${direction}`;
  if (p.kind === "changePoint") return `band:${p.group}:${direction}`;
  return p.dimension === "timeGroup"
    ? `band:${p.group}:${direction}`
    : `hard:${p.group}:${direction}`;
}

export function mergeCodeFoundPatterns(
  differences: GroupDifference[],
  changePoints: ChangePoint[],
  perSection = 2,
  unusualDays: UnusualDay[] = [],
): { section: PatternSection; pattern: CodeFoundPattern }[] {
  const all: CodeFoundPattern[] = [
    ...differences.map((d) => ({ kind: "groupDifference" as const, ...d })),
    ...changePoints.map((c) => ({ kind: "changePoint" as const, ...c })),
    ...unusualDays.map((u) => ({ kind: "unusualDay" as const, ...u })),
  ];
  const best = new Map<string, CodeFoundPattern>();
  for (const p of all) {
    const key = sameThingKey(p);
    const seen = best.get(key);
    if (!seen || Math.abs(p.pointsDifference) > Math.abs(seen.pointsDifference))
      best.set(key, p);
  }
  return capPerSection(
    [...best.values()],
    sectionOfPattern,
    perSection,
    (a, b) =>
      a.pValue - b.pValue ||
      Math.abs(b.pointsDifference) - Math.abs(a.pointsDifference),
  ).map((pattern) => ({ section: sectionOfPattern(pattern), pattern }));
}
