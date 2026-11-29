import { notFound } from "next/navigation";
import { AccessDenied } from "@/components/resilience/AccessDenied";
import { DraftSaveIndicator } from "@/components/resilience/DraftSaveIndicator";
import { ErrorState } from "@/components/resilience/ErrorState";
import { Disclaimer } from "@/components/safety/Disclaimer";
import { EscalationNotice } from "@/components/safety/EscalationNotice";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { InfoPoint } from "@/components/help/InfoPoint";
import { NavOptionsPreview } from "./NavOptionsPreview";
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
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold text-primary">Component preview</h1>
      <p>
        <a
          className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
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
        <InfoPoint topic="behaviorBar">
          Sample text for the preview. A short, plain explanation goes here.
        </InfoPoint>
      </div>
      <ErrorState referenceId="A1B2C3D4" />
      <AccessDenied />
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-bold text-primary">Checkboxes</h2>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" defaultChecked /> Checked
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" /> Not checked
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" disabled defaultChecked /> Disabled
        </label>
      </section>
      <NavOptionsPreview />
      {fail ? <ThrowOnRender /> : null}
    </div>
  );
}
