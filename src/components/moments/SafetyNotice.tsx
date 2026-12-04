import { Icon } from "@/components/icons";
import { STANDARD_TEXTS } from "@/content/standard-texts";
import { UI_LABELS } from "@/content/ui-labels";
/**
 * The safety notice at the top of Log a moment (R14.6, S-3, Property K). Both approved lines always
 * show. Cream (`--accent` on `--accentbg`) by default. On a red flag or a yes to "Is anyone in
 * danger?" it turns urgent orange (clay), adds "Urgent" with a warning icon (not color alone, R17.4), pulses
 * twice in about one second and stays orange. Reduced motion removes the pulse (globals.css). It takes
 * only plain props and fetches nothing, so it renders even when everything around it fails (E-7).
 */
export function SafetyNotice({ urgent }: { urgent: boolean }) {
  return (
    <section
      aria-label={UI_LABELS.escalationRegionName}
      data-safety-notice={urgent ? "urgent" : "calm"}
      // A new key when it turns red restarts the two pulses once; it never repeats on its own.
      key={urgent ? "urgent" : "calm"}
      className={
        urgent
          ? "notice-pulse flex gap-3 rounded-2xl border-2 border-urgent bg-urgentbg p-4 text-urgent shadow-md"
          : "flex gap-3 rounded-2xl border-2 border-accent/40 bg-accentbg p-4 text-accent"
      }
    >
      {urgent && <Icon name="warning" className="mt-0.5 shrink-0" />}
      <div className="min-w-0">
        {urgent && (
          <p role="alert" className="font-bold">
            {UI_LABELS.escalationHeading}
          </p>
        )}
        <p className="break-words font-semibold">
          {STANDARD_TEXTS.escalationEmergency.text}
        </p>
        <p className="break-words">{STANDARD_TEXTS.escalationUrgent.text}</p>
      </div>
    </section>
  );
}
