import { formatWhen } from "@/components/progress/format";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import type { EvidenceEntry } from "@/server/progress";

/** The underlined link that opens a drawer: a native summary, a 44 px target. */
export const DRAWER_SUMMARY_CLASS =
  "inline-flex min-h-11 cursor-pointer list-none items-center font-semibold text-primary underline underline-offset-2 [&::-webkit-details-marker]:hidden";

/**
 * The entries behind a figure, newest first, with who recorded each and when (R8.2, R8.7). An
 * entry behind two figures is listed once. Used inside a drawer: EvidenceDrawer below, and the
 * "See what this is based on" drawer of an AI pattern (PatternList).
 */
export function EvidenceList({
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
    <div className="flex flex-col gap-2">
      <h4 className="text-sm font-semibold uppercase tracking-wide text-muted">
        {L.evidenceHeading} ({entries.length})
      </h4>
      {entries.length === 0 ? (
        <p>{L.evidenceNone}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-primary/20">
          {entries.map((e) => (
            <li
              key={e.id}
              className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0"
            >
              <p className="font-semibold">{e.title}</p>
              {e.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
              {e.note && <p>{L.noteLine(e.note)}</p>}
              <p className="text-sm text-muted">
                {L.recordedByOne(e.recordedBy, formatWhen(e.at, timeZone))}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The entries behind a section (R8.2, R8.7). As in the mockup, the closed drawer is a plain
 * underlined link at the foot of the card ("See the entries", or "See what this is based on"
 * under the week summary). It is a native details element: it opens with the keyboard (Enter or
 * Space), needs no script, screen readers announce it as expanded or collapsed, and the summary
 * is a 44 px target. Open, the entries are a list split by thin dividers like the cards' items.
 */
export function EvidenceDrawer({
  entryIds,
  evidence,
  timeZone,
  label = L.evidenceSummary,
}: {
  entryIds: string[];
  evidence: Record<string, EvidenceEntry>;
  timeZone: string;
  label?: string;
}) {
  return (
    <details>
      <summary className={DRAWER_SUMMARY_CLASS}>{label}</summary>
      <div className="mt-1 border-t border-primary/20 pt-3">
        <EvidenceList
          entryIds={entryIds}
          evidence={evidence}
          timeZone={timeZone}
        />
      </div>
    </details>
  );
}
