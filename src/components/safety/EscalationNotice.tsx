import { Icon } from "@/components/icons";
import { STANDARD_TEXTS } from "@/content/standard-texts";
import { UI_LABELS } from "@/content/ui-labels";

/**
 * Static safety notice (S-3, E-7). It takes no props and fetches nothing, so it renders
 * even when the data around it fails. The word "Urgent" and the icon mean it does not
 * rely on color alone (A-3). Both approved lines show together until the red-flag rules
 * (OI-1) say which line a rule shows.
 * TODO(OI-1): show one line per matched rule, so a medication worry does not also show
 * "Call 911 now" (review on #44).
 */
export function EscalationNotice() {
  return (
    <section
      aria-label={UI_LABELS.escalationRegionName}
      className="flex gap-3 rounded-2xl border-2 border-urgent bg-urgentbg p-5 text-urgent shadow-md"
    >
      <Icon name="warning" className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="font-semibold">{UI_LABELS.escalationHeading}</p>
        <p className="break-words font-semibold">
          {STANDARD_TEXTS.escalationEmergency.text}
        </p>
        <p className="break-words">{STANDARD_TEXTS.escalationUrgent.text}</p>
      </div>
    </section>
  );
}
