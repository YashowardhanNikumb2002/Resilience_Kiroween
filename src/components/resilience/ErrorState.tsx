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
      className="rounded-lg border border-border bg-surface p-4"
    >
      <h1 className="text-xl font-semibold">{UI_LABELS.errorHeading}</h1>
      <p className="mt-2 break-words">
        {UI_LABELS.errorReferencePrefix}{" "}
        <span className="font-mono font-semibold">{referenceId}</span>
      </p>
      <p className="mt-2">{UI_LABELS.errorNextStep}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 min-h-11 min-w-11 rounded-lg bg-primary px-4 font-medium text-onprimary"
        >
          {UI_LABELS.tryAgain}
        </button>
      ) : null}
    </section>
  );
}
