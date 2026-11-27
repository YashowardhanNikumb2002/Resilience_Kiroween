import { STANDARD_TEXTS } from "@/content/standard-texts";
import { UI_LABELS } from "@/content/ui-labels";

/** Static guidance disclaimer (R7.10, E-7). No props, no data fetch. */
export function Disclaimer() {
  return (
    <aside
      aria-label={UI_LABELS.disclaimerRegionName}
      className="rounded-lg border border-border bg-surface p-3 text-sm text-muted"
    >
      <p className="break-words">{STANDARD_TEXTS.guidanceDisclaimer.text}</p>
    </aside>
  );
}
