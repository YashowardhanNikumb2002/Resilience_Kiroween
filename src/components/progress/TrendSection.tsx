import { EvidenceDrawer } from "@/components/progress/EvidenceDrawer";
import { NotEnoughEntries } from "@/components/progress/NotEnoughEntries";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import { STANDARD_TEXTS } from "@/content/standard-texts";
import type { EvidenceEntry } from "@/server/progress";
import type { SectionState, TrendSource } from "@/server/trends/sections";
/**
 * One section of the Trends screen. It is software-detected, so it is labeled Pattern noticed
 * (S-5). With fewer than the minimum entries it shows the R8.9 "not enough entries" text and
 * nothing else (R8.9). A section written by AI (task 5.3) also shows the "Written by AI" chip and
 * Nishita's label (R8.14); the fixed-sentence version shows neither (R8.19).
 */
export function TrendSection<T>({
  title,
  source,
  state,
  evidence,
  timeZone,
  evidenceLabel,
  children,
}: {
  title: string;
  source: TrendSource;
  state: SectionState<T>;
  evidence: Record<string, EvidenceEntry>;
  timeZone: string;
  /** The drawer link text; "See the entries" when not given. */
  evidenceLabel?: string;
  children: (ok: Extract<SectionState<T>, { status: "ok" }>) => React.ReactNode;
}) {
  const ok = state.status === "ok" ? state : null;
  const ai = source === "ai" && ok;
  return (
    <section className="card-surface flex flex-col gap-3" aria-label={title}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-bold text-primary">{title}</h2>
        <InfoLabel kind="pattern_noticed" />
        {ai && (
          <span className="inline-flex min-h-7 items-center rounded-full border border-primary/40 px-3 py-0.5 text-base font-medium text-ink">
            {L.aiChip}
          </span>
        )}
      </div>
      {ok ? (
        <>
          {children(ok as Extract<SectionState<T>, { status: "ok" }>)}
          {ai && (
            <p className="text-sm text-muted">
              {STANDARD_TEXTS.aiSuggestiveLabel.text}
            </p>
          )}
          {/* A section with nothing behind it (for example no item to change) has no drawer. */}
          {ok.entryIds.length > 0 && (
            <div className="mt-2">
              <EvidenceDrawer
                entryIds={ok.entryIds}
                evidence={evidence}
                timeZone={timeZone}
                label={evidenceLabel}
              />
            </div>
          )}
        </>
      ) : (
        <NotEnoughEntries />
      )}
    </section>
  );
}
