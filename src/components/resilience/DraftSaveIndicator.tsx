import { Icon } from "@/components/icons";
import { STANDARD_TEXTS } from "@/content/standard-texts";
import { UI_LABELS } from "@/content/ui-labels";

export type DraftSaveStatus = "saved" | "saving" | "not_saved";

/** Save status for forms (E-4). A polite live region, so screen readers hear changes. */
export function DraftSaveIndicator({ status }: { status: DraftSaveStatus }) {
  const text =
    status === "saved"
      ? UI_LABELS.saved
      : status === "saving"
        ? UI_LABELS.saving
        : STANDARD_TEXTS.notSavedYet.text;
  const style =
    status === "not_saved"
      ? "border-border bg-accentbg text-accent"
      : "border-border bg-surface text-muted";
  return (
    <p
      role="status"
      className={`inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-sm ${style}`}
    >
      <Icon
        name={
          status === "saved" ? "check" : status === "saving" ? "shift" : "alert"
        }
        className="shrink-0"
      />
      {text}
    </p>
  );
}
