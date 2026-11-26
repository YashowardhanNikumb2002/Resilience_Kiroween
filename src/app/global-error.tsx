"use client";

import "./globals.css";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { Disclaimer } from "@/components/safety/Disclaimer";
import { EscalationNotice } from "@/components/safety/EscalationNotice";
import { ErrorState } from "@/components/resilience/ErrorState";
import { useReferenceId } from "@/components/resilience/useReferenceId";

// Replaces the root layout when it fails, so it has its own html and body (E-7, E-8).
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const referenceId = useReferenceId(error);
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        <DemoBanner />
        <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-4">
          <EscalationNotice />
          <ErrorState referenceId={referenceId} onRetry={retry} />
          <Disclaimer />
        </main>
      </body>
    </html>
  );
}
