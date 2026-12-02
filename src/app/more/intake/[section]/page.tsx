import { notFound, redirect } from "next/navigation";
import { IntakeSection } from "@/components/intake/IntakeSection";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { BackLink } from "@/components/shell/BackLink";
import {
  INTAKE_LABELS as L,
  INTAKE_SECTIONS,
  isIntakeSection,
} from "@/content/intake-labels";
import {
  laterSectionWaiting,
  stepOneSectionClosed,
} from "@/lib/intake-essentials";
import { loadIntakeForms } from "@/server/intake";
import { loadMyCircle } from "@/server/my-circle";
export const dynamic = "force-dynamic";
// One intake section (task 2.4, R15.1). A new circle's saved answers come from the database, so
// a person can leave and come back on any device.
export default async function IntakeSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ welcome?: string }>;
}) {
  const { section } = await params;
  const { welcome } = await searchParams;
  const back = welcome === "1" ? "/more/intake?welcome=1" : "/more/intake";
  if (!isIntakeSection(section)) notFound();
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  if (me.role !== "owner") return <OwnerNotice kind="not_owner" />;
  const loaded = await loadIntakeForms(me.supabase, me.circleId);
  if (loaded.status !== "ok") return <OwnerNotice kind="error" />;
  // Once step 1 is sent, its sections are closed here: the way on is step 2.
  if (stepOneSectionClosed(loaded.forms, section)) redirect(back);
  // Step 2 opens only after step 1 is sent (R15.11).
  if (laterSectionWaiting(loaded.forms, section)) redirect(back);
  const def = INTAKE_SECTIONS[section];
  const form = loaded.forms[section];
  return (
    <div className="flex flex-col gap-4">
      <BackLink href={back} label={L.back} />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {def.title}
      </h1>
      <p>{def.intro}</p>
      {/* A new key after each send, so the version and answers are the saved ones. */}
      <IntakeSection
        key={`${section}-${form.version ?? 0}-${form.status}`}
        circleId={me.circleId}
        def={def}
        initialAnswers={form.answers}
        initialVersion={form.version}
        backHref={back}
      />
    </div>
  );
}
