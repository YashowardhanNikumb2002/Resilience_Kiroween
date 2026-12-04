import {
  DRAWER_SUMMARY_CLASS,
  EvidenceList,
} from "@/components/progress/EvidenceDrawer";
import { formatDay } from "@/components/progress/format";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import type { EvidenceEntry } from "@/server/progress";
import type { TrendInference } from "@/server/trends/sections";
/**
 * The patterns the AI found and the server checked against the entries (R8.22 to R8.27), under
 * the AI text of the section they belong to. They sit inside that AI section, so its Pattern
 * noticed label, the "Written by AI" chip and the AI label cover them; the chip is not repeated
 * on each pattern (2026-12-03, Nishita's review: the screen read like a technical report). An
 * inference never carries a Suggestion (R8.26).
 *
 * Shown at once: the AI's sentence and who recorded the entries behind it (R8.7, so one
 * caregiver's view does not read as everyone's). One tap away, under "See what this is based
 * on": what the claim matched (words built by code from the checked claim), the days, and the
 * entries themselves (R8.2). One link per pattern, where there used to be the details and a
 * second "See the entries" link.
 */
export function PatternList({
  items,
  evidence,
  timeZone,
}: {
  items: TrendInference[] | undefined;
  evidence: Record<string, EvidenceEntry>;
  timeZone: string;
}) {
  if (!items || items.length === 0) return null;
  return (
    // No bullets: a bullet hung outside the text and did not line up with the card (2026-12-02).
    // Each pattern is a block aligned with the section text, marked by a thin bar on the left.
    <ul className="flex flex-col gap-3">
      {items.map((i) => {
        const entries = [...new Set(i.entryIds)].flatMap(
          (id) => evidence[id] ?? [],
        );
        const days = [...new Set(entries.map((e) => e.day))].sort();
        const names = [...new Set(entries.map((e) => e.recordedBy))].sort();
        return (
          <li
            key={i.text}
            className="flex flex-col gap-1 rounded-r-2xl border-l-4 border-primary/40 bg-primary/5 py-2 pr-3 pl-3"
          >
            <p className="text-sm font-semibold text-primary">
              {L.patternHeading}
            </p>
            <p>{i.text}</p>
            {names.length > 0 && (
              <p className="text-sm text-muted">{L.patternRecordedBy(names)}</p>
            )}
            <details>
              <summary className={DRAWER_SUMMARY_CLASS}>
                {L.evidenceSummaryBasedOn}
              </summary>
              <div className="mt-1 flex flex-col gap-3 border-t border-primary/20 pt-3">
                <div className="flex flex-col gap-0.5 text-sm text-muted">
                  <ul className="flex flex-col gap-0.5">
                    {i.basis.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  {days.length > 0 && (
                    <p>{L.patternDays(days.map(formatDay))}</p>
                  )}
                </div>
                <EvidenceList
                  entryIds={i.entryIds}
                  evidence={evidence}
                  timeZone={timeZone}
                />
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
