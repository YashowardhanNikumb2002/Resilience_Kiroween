import { notFound } from "next/navigation";
import { AccessDenied } from "@/components/resilience/AccessDenied";
import { DraftSaveIndicator } from "@/components/resilience/DraftSaveIndicator";
import { ErrorState } from "@/components/resilience/ErrorState";
import { Disclaimer } from "@/components/safety/Disclaimer";
import { EscalationNotice } from "@/components/safety/EscalationNotice";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { InfoPoint } from "@/components/help/InfoPoint";
import { ThrowOnRender } from "./ThrowOnRender";

// Preview of the shell and safety components for task 0.6. Not available in production.
export default async function ComponentsPreview({
  searchParams,
}: {
  searchParams: Promise<{ fail?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { fail } = await searchParams;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Component preview</h1>
      <p>
        <a
          className="inline-flex min-h-11 items-center underline"
          href="?fail=1"
        >
          Make this page fail
        </a>
      </p>
      <EscalationNotice />
      <Disclaimer />
      <div className="flex flex-wrap gap-2">
        <InfoLabel kind="recorded" />
        <InfoLabel kind="pattern_noticed" />
        <InfoLabel kind="suggestion" />
      </div>
      <div className="flex flex-wrap gap-2">
        <DraftSaveIndicator status="saved" />
        <DraftSaveIndicator status="saving" />
        <DraftSaveIndicator status="not_saved" />
      </div>
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-semibold">Behavior bar</h2>
        <InfoPoint topic="the behavior bar">
          Sample text for the preview. A short, plain explanation goes here.
        </InfoPoint>
      </div>
      <ErrorState referenceId="A1B2C3D4" />
      <AccessDenied />
      {fail ? <ThrowOnRender /> : null}
    </div>
  );
}
