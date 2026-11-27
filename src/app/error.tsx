"use client";

import { Disclaimer } from "@/components/safety/Disclaimer";
import { EscalationNotice } from "@/components/safety/EscalationNotice";
import { ErrorState } from "@/components/resilience/ErrorState";
import { useReferenceId } from "@/components/resilience/useReferenceId";

// Route error boundary (E-7, E-8). Safety content shows next to the error.
export default function RouteError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const referenceId = useReferenceId(error);
  return (
    <div className="flex flex-col gap-4">
      <EscalationNotice />
      <ErrorState referenceId={referenceId} onRetry={retry} />
      <Disclaimer />
    </div>
  );
}
