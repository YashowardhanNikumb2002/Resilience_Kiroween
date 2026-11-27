import Link from "next/link";
import { SignedInHeader } from "@/components/auth/SignedInHeader";
import { ONBOARDING_LABELS, ONBOARDING_PARTS } from "@/content/ui-labels";
import { serverClient } from "@/server/supabase";
import { Button } from "@/components/ui/button";

// The four parts in order (R1.2). Reachable before onboarding is finished. The page reads only the
// signed-in person's own progress (row-level security), and can be reopened any time (R1.6).
export default async function OnboardingPage() {
  const supabase = await serverClient();
  const { data } = await supabase
    .from("onboarding_progress")
    .select("part_key");
  const done = new Set((data ?? []).map((r) => r.part_key as string));
  const allDone = ONBOARDING_PARTS.every((p) => done.has(p.key));
  return (
    <>
      <SignedInHeader />
      <div className="flex flex-col gap-4">
        <h1 className="text-3xl font-extrabold tracking-tight text-primary">
          {ONBOARDING_LABELS.heading}
        </h1>
        <p>{ONBOARDING_LABELS.intro}</p>
        <ol className="flex flex-col gap-3">
          {ONBOARDING_PARTS.map((p, i) => (
            <li
              key={p.key}
              className="flex items-center justify-between gap-3 surface-tint rounded-2xl border border-primary/30 p-4 shadow-sm"
            >
              <span>
                <span className="font-medium">
                  {i + 1}. {p.title}
                </span>
                <br />
                <span className="text-sm text-muted">
                  {done.has(p.key)
                    ? ONBOARDING_LABELS.partDone
                    : ONBOARDING_LABELS.partNotDone}
                </span>
              </span>
              <Button asChild variant="outline" className="px-3">
                <Link href={`/onboarding/${p.slug}`}>
                  {ONBOARDING_LABELS.openPart}
                </Link>
              </Button>
            </li>
          ))}
        </ol>
        {allDone && (
          <Button asChild>
            <Link href="/">{ONBOARDING_LABELS.continueToApp}</Link>
          </Button>
        )}
      </div>
    </>
  );
}
