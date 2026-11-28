import { notFound } from "next/navigation";
import { SignedInHeader } from "@/components/auth/SignedInHeader";
import { CompletePartButton } from "@/components/onboarding/CompletePartButton";
import { ONBOARDING_LABELS, ONBOARDING_PARTS } from "@/content/ui-labels";
import { serverClient } from "@/server/supabase";
import { BackLink } from "@/components/shell/BackLink";

// One onboarding part. The real text is task 1.7 (Nishita writes it), so this shows a placeholder
// and the button that records the part as done.
export default async function OnboardingPartPage({
  params,
}: PageProps<"/onboarding/[part]">) {
  const { part } = await params;
  const index = ONBOARDING_PARTS.findIndex((p) => p.slug === part);
  if (index === -1) notFound();
  const current = ONBOARDING_PARTS[index];
  const next = ONBOARDING_PARTS[index + 1];
  const supabase = await serverClient();
  const { data } = await supabase
    .from("onboarding_progress")
    .select("part_key")
    .eq("part_key", current.key);
  const alreadyDone = (data ?? []).length > 0;
  return (
    <>
      <SignedInHeader />
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-base text-muted">
            {index + 1} / {ONBOARDING_PARTS.length}
          </p>
          <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
            {current.title}
          </h1>
        </div>
        <section className="card-surface flex flex-col gap-4">
          <p>{ONBOARDING_LABELS.placeholder}</p>
          <CompletePartButton
            slug={current.slug}
            nextHref={next ? `/onboarding/${next.slug}` : "/onboarding"}
            alreadyDone={alreadyDone}
            last={!next}
          />
        </section>
        <BackLink href="/onboarding" label={ONBOARDING_LABELS.backToList} />
      </div>
    </>
  );
}
