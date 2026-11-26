import Link from "next/link";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { ONBOARDING_LABELS, ONBOARDING_PARTS } from "@/content/ui-labels";
import { serverClient } from "@/server/supabase";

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
      <DemoBanner />
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-4">
        <h1 className="text-2xl font-semibold">{ONBOARDING_LABELS.heading}</h1>
        <p>{ONBOARDING_LABELS.intro}</p>
        <ol className="flex flex-col gap-3">
          {ONBOARDING_PARTS.map((p, i) => (
            <li
              key={p.key}
              className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3"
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
              <Link
                href={`/onboarding/${p.slug}`}
                className="inline-flex min-h-11 min-w-11 items-center rounded-lg border border-border px-3 font-medium"
              >
                {ONBOARDING_LABELS.openPart}
              </Link>
            </li>
          ))}
        </ol>
        {allDone && (
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 font-medium text-onprimary"
          >
            {ONBOARDING_LABELS.continueToApp}
          </Link>
        )}
        <Link href="/sign-out" className="min-h-11 py-2 text-sm underline">
          {ONBOARDING_LABELS.signOut}
        </Link>
      </main>
    </>
  );
}
