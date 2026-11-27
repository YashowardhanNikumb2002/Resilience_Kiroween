import { Button } from "@/components/ui/button";
import { UI_LABELS } from "@/content/ui-labels";

/**
 * Error message with a reference ID (E-1, E-8). It shows no stack trace and no error text,
 * only the ID. Pass `onRetry` to show a "Try again" button.
 */
export function ErrorState({
  referenceId,
  onRetry,
}: {
  referenceId: string;
  onRetry?: () => void;
}) {
  return (
    <section
      role="alert"
      className="surface-tint rounded-2xl border border-primary/30 p-5 shadow-sm"
    >
      <h1 className="text-xl font-semibold text-primary">
        {UI_LABELS.errorHeading}
      </h1>
      <p className="mt-2 break-words">
        {UI_LABELS.errorReferencePrefix}{" "}
        <span className="font-mono font-semibold">{referenceId}</span>
      </p>
      <p className="mt-2">{UI_LABELS.errorNextStep}</p>
      {onRetry ? (
        <Button type="button" onClick={onRetry} className="mt-4">
          {UI_LABELS.tryAgain}
        </Button>
      ) : null}
    </section>
  );
}
