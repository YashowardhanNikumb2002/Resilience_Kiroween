import Link from "next/link";
import { HOME_PATH } from "@/lib/home";
import { SignedInHeader } from "@/components/auth/SignedInHeader";
import { ONBOARDING_STAGES } from "@/content/onboarding";
import { ONBOARDING_LABELS } from "@/content/ui-labels";
import { serverClient } from "@/server/supabase";
import { Button } from "@/components/ui/button";

// The two onboarding steps in order (task 1.7). Reachable before onboarding is finished. The page
// reads only the signed-in person's own progress (row-level security), and can be reopened any time
// (R1.6). A step counts as done when both of its parts are done.
export default async function OnboardingPage() {
  const supabase = await serverClient();
  const { data } = await supabase
    .from("onboarding_progress")
    .select("part_key");
  const done = new Set((data ?? []).map((r) => r.part_key as string));
  const stageDone = (parts: readonly string[]) =>
    parts.every((key) => done.has(key));
  const allDone = ONBOARDING_STAGES.every((s) => stageDone(s.parts));
  return (
    <>
      <SignedInHeader />
      <div className="flex flex-col gap-4">
        <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
          {ONBOARDING_LABELS.heading}
        </h1>
        <p>{ONBOARDING_LABELS.intro}</p>
        <ol className="flex flex-col gap-3">
          {ONBOARDING_STAGES.map((s, i) => {
            // A step is locked until every step before it is finished.
            const locked = ONBOARDING_STAGES.slice(0, i).some(
              (earlier) => !stageDone(earlier.parts),
            );
            return (
              <li
                key={s.slug}
                className="flex items-center justify-between gap-3 card-surface"
              >
                <span>
                  <span className="text-base text-muted">
                    {ONBOARDING_LABELS.stepOf(s.step, ONBOARDING_STAGES.length)}
                  </span>
                  <br />
                  <span className="font-medium">{s.title}</span>
                  <br />
                  <span className="text-base text-muted">
                    {stageDone(s.parts)
                      ? ONBOARDING_LABELS.partDone
                      : ONBOARDING_LABELS.partNotDone}
                  </span>
                </span>
                {locked ? (
                  <span className="max-w-[9rem] text-right text-base text-muted">
                    {ONBOARDING_LABELS.lockedStep}
                  </span>
                ) : (
                  <Button asChild variant="outline" className="px-3">
                    <Link href={`/onboarding/${s.slug}`}>
                      {ONBOARDING_LABELS.openPart}
                    </Link>
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
        {allDone && (
          <Button asChild>
            <Link href={HOME_PATH}>{ONBOARDING_LABELS.continueToApp}</Link>
          </Button>
        )}
      </div>
    </>
  );
}
