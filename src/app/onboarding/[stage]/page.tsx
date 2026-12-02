import { notFound, redirect } from "next/navigation";
import { SignedInHeader } from "@/components/auth/SignedInHeader";
import { Icon } from "@/components/icons";
import { CompleteStageButton } from "@/components/onboarding/CompleteStageButton";
import { Disclaimer } from "@/components/safety/Disclaimer";
import { EscalationNotice } from "@/components/safety/EscalationNotice";
import { BackLink } from "@/components/shell/BackLink";
import {
  ONBOARDING_SECTION_PLACEHOLDER,
  ONBOARDING_SECTION_TEXT,
  ONBOARDING_STAGES,
  ONBOARDING_TOUR,
  STAGE_ONE_INTRO,
} from "@/content/onboarding";
import {
  NAV_ITEMS,
  ONBOARDING_LABELS,
  ONBOARDING_PARTS,
} from "@/content/ui-labels";
import { serverClient } from "@/server/supabase";

// One onboarding step (task 1.7, decision record on #51). Step 1 "Your role" holds Understand
// change and Support a choice; step 2 "How to use Resilience" holds Notice context, Coordinate care
// and the tour. Reachable before onboarding is finished (route guard). The texts are Nishita's.
// A section whose text is not approved yet shows a placeholder.
export default async function OnboardingStagePage({
  params,
}: PageProps<"/onboarding/[stage]">) {
  const { stage: slug } = await params;
  const index = ONBOARDING_STAGES.findIndex((s) => s.slug === slug);
  // Only the two steps exist. Old links to a single part (for example /onboarding/notice-context)
  // get "Page not found" like any other unknown address.
  if (index === -1) notFound();
  const stage = ONBOARDING_STAGES[index];
  const next = ONBOARDING_STAGES[index + 1];
  const parts = stage.parts.map((key) =>
    ONBOARDING_PARTS.find((p) => p.key === key)!,
  );

  const supabase = await serverClient();
  const { data } = await supabase
    .from("onboarding_progress")
    .select("part_key");
  const done = new Set((data ?? []).map((r) => r.part_key as string));
  // The steps go in order: a step opens only when every step before it is finished. Someone who
  // has finished them all can reopen any step. An early step the person has not finished sends
  // them back to it.
  const unfinished = ONBOARDING_STAGES.slice(0, index).find(
    (s) => !s.parts.every((key) => done.has(key)),
  );
  if (unfinished) redirect(`/onboarding/${unfinished.slug}`);
  const alreadyDone = stage.parts.every((key) => done.has(key));

  const buttonLabel = next
    ? alreadyDone
      ? ONBOARDING_LABELS.nextStep
      : ONBOARDING_LABELS.continueToStep2
    : ONBOARDING_LABELS.finish;

  return (
    <>
      <SignedInHeader />
      <div className="flex flex-col gap-4">
        <BackLink href="/onboarding" label={ONBOARDING_LABELS.backToList} />
        <div className="flex flex-col gap-1">
          <p className="text-base text-muted">
            {ONBOARDING_LABELS.stepOf(stage.step, ONBOARDING_STAGES.length)}
          </p>
          <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
            {stage.title}
          </h1>
        </div>

        {stage.step === 1 && (
          <section className="card-surface">
            <p>{STAGE_ONE_INTRO}</p>
          </section>
        )}

        {parts.map((p) => {
          const text = ONBOARDING_SECTION_TEXT[p.key];
          return (
            <section
              key={p.key}
              aria-labelledby={`section-${p.slug}`}
              className="card-surface flex flex-col gap-3"
            >
              <h2
                id={`section-${p.slug}`}
                className="text-2xl font-bold text-primary"
              >
                {p.title}
              </h2>
              {text ? (
                text.map((para, i) => <p key={i}>{para}</p>)
              ) : (
                <p className="text-muted">{ONBOARDING_SECTION_PLACEHOLDER}</p>
              )}
            </section>
          );
        })}

        {stage.step === 2 && (
          <section
            aria-labelledby="tour-heading"
            className="flex flex-col gap-3"
          >
            <h2 id="tour-heading" className="text-2xl font-bold text-primary">
              {ONBOARDING_TOUR.heading}
            </h2>
            <p>{ONBOARDING_TOUR.intro}</p>
            {/* A picture of the bar, not the bar: no links, so the tour cannot be skipped. */}
            <ol className="flex flex-col gap-3">
              {NAV_ITEMS.map((item) => {
                const card = ONBOARDING_TOUR.items[item.href];
                return (
                  <li key={item.href} className="card-surface flex gap-4">
                    <span
                      aria-hidden="true"
                      className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"
                    >
                      <Icon name={item.icon} className="size-7" />
                    </span>
                    <div className="flex min-w-0 flex-col gap-1">
                      <h3 className="text-lg font-bold">{card.title}</h3>
                      <p>{card.text}</p>
                    </div>
                  </li>
                );
              })}
              <li className="card-surface flex gap-4">
                <span
                  aria-hidden="true"
                  className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"
                >
                  <Icon name="suggestion" className="size-7" />
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                  <h3 className="text-lg font-bold">
                    {ONBOARDING_TOUR.logAMoment.title}
                  </h3>
                  <p>{ONBOARDING_TOUR.logAMoment.text}</p>
                </div>
              </li>
            </ol>
          </section>
        )}

        <Disclaimer />
        {/* The safety information shows right after the general information card, so it is read
            before the button (it is the same notice as on the safety page). */}
        <EscalationNotice />

        <CompleteStageButton
          partSlugs={parts.map((p) => p.slug)}
          nextHref={next ? `/onboarding/${next.slug}` : "/onboarding"}
          last={!next}
          label={buttonLabel}
        />
      </div>
    </>
  );
}
