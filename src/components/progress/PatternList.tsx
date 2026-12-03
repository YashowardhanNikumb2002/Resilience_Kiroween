import { EvidenceDrawer } from "@/components/progress/EvidenceDrawer";
import { formatDay } from "@/components/progress/format";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import type { EvidenceEntry } from "@/server/progress";
import type { TrendInference } from "@/server/trends/sections";
/**
 * The patterns the AI found and the server checked against the entries (R8.22 to R8.27), under
 * the AI text of the section they belong to. They sit inside that AI section, so its Pattern
 * noticed label, the AI chip and the AI label cover them. Each has its own "See the entries" for
 * the entries behind it. An inference never carries a Suggestion (R8.26).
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
    // Each pattern is a block aligned with the section text, marked by a thin bar on the left:
    // the AI's sentence, then what it is based on (words built by code from the checked claim),
    // the days and who recorded the entries, then the entries themselves.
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
            className="flex flex-col gap-2 rounded-r-2xl border-l-4 border-primary/40 bg-primary/5 py-2 pr-3 pl-3"
          >
            {/* Every pattern is found and worded by the AI (only the AI version has patterns), so
                each carries the chip. "What it is based on" below is built by code. */}
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-primary">
                {L.patternHeading}
              </p>
              <span className="inline-flex min-h-7 items-center rounded-full border border-primary/40 bg-surface px-3 py-0.5 text-sm font-medium text-ink">
                {L.aiChip}
              </span>
            </div>
            <p>{i.text}</p>
            <div className="flex flex-col gap-0.5 text-sm text-muted">
              <p className="font-semibold">{L.patternBasedOn}</p>
              <ul className="flex flex-col gap-0.5">
                {i.basis.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              {days.length > 0 && <p>{L.patternDays(days.map(formatDay))}</p>}
              {names.length > 0 && <p>{L.patternRecordedBy(names)}</p>}
            </div>
            <EvidenceDrawer
              entryIds={i.entryIds}
              evidence={evidence}
              timeZone={timeZone}
            />
          </li>
        );
      })}
    </ul>
  );
}
