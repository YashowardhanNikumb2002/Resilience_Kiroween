import Link from "next/link";
import { notFound } from "next/navigation";
import { SignedInHeader } from "@/components/auth/SignedInHeader";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { CompletePartButton } from "@/components/onboarding/CompletePartButton";
import { ONBOARDING_LABELS, ONBOARDING_PARTS } from "@/content/ui-labels";
import { serverClient } from "@/server/supabase";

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
      <DemoBanner />
      <SignedInHeader />
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-4">
        <p className="text-sm text-muted">
          {index + 1} / {ONBOARDING_PARTS.length}
        </p>
        <h1 className="text-2xl font-semibold">{current.title}</h1>
        <p>{ONBOARDING_LABELS.placeholder}</p>
        <CompletePartButton
          slug={current.slug}
          nextHref={next ? `/onboarding/${next.slug}` : "/onboarding"}
          alreadyDone={alreadyDone}
        />
        <Link href="/onboarding" className="min-h-11 py-2 text-sm underline">
          {ONBOARDING_LABELS.backToList}
        </Link>
      </main>
    </>
  );
}
