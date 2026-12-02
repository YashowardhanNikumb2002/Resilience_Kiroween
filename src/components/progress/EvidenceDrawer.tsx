import { formatWhen } from "@/components/progress/format";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import type { EvidenceEntry } from "@/server/progress";
/**
 * The entries behind a section, with who recorded each and when (R8.2, R8.7). A native details
 * element: it opens with the keyboard (Enter or Space), needs no script, and the summary is a
 * 44 px target. Newest first; an entry behind two figures is listed once.
 */
export function EvidenceDrawer({
  entryIds,
  evidence,
  timeZone,
}: {
  entryIds: string[];
  evidence: Record<string, EvidenceEntry>;
  timeZone: string;
}) {
  const entries = [...new Set(entryIds)]
    .flatMap((id) => evidence[id] ?? [])
    .sort((a, b) => b.at.localeCompare(a.at));
  return (
    <details className="rounded-2xl border border-border p-3">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-primary underline">
        {L.evidenceSummary} ({entries.length})
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        <h4 className="text-sm font-semibold uppercase tracking-wide text-muted">
          {L.evidenceHeading}
        </h4>
        {entries.length === 0 ? (
          <p>{L.evidenceNone}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {entries.map((e) => (
              <li key={e.id} className="rounded-2xl border border-border p-3">
                <p className="font-semibold">{e.title}</p>
                {e.lines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                <p className="text-sm text-muted">
                  {L.recordedByOne(e.recordedBy, formatWhen(e.at, timeZone))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
