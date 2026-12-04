import Link from "next/link";
import { redirect } from "next/navigation";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { FinishSetupButton } from "@/components/setup/FinishSetupButton";
import { Button } from "@/components/ui/button";
import { SETUP_LABELS as L, SETUP_STEP_LABELS } from "@/content/setup-labels";
import { OWNER_SETUP_HREF } from "@/lib/owner-setup";
import { loadOwnerSetup } from "@/server/owner-setup";

export const dynamic = "force-dynamic";

// The owner's first-time setup (task 1.13, R15.8). This page only lists the steps in order and
// links the screens that already exist. The database decides what is done (owner_setup_progress).
// The seeded demo owner and an owner who has finished never see it.
export default async function SetupPage() {
  const loaded = await loadOwnerSetup();
  if (loaded.status === "not_owner") return <OwnerNotice kind="not_owner" />;
  if (loaded.status !== "ok") return <OwnerNotice kind="error" />;
  const { circleId, progress } = loaded;
  if (!progress.required) redirect("/today");
  const required = progress.steps.filter((s) => !s.optional);
  const doneCount = required.filter((s) => s.done).length;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {L.heading}
      </h1>
      <p>{L.intro}</p>
      <p className="font-semibold" aria-live="polite">
        {L.progress(doneCount, required.length)}
      </p>
      <ol className="flex flex-col gap-3">
        {progress.steps.map((step, i) => {
          const text = SETUP_STEP_LABELS[step.key];
          const isNext = progress.next === step.key;
          const status = step.done
            ? L.statusDone
            : isNext
              ? L.statusNext
              : step.optional
                ? L.statusOptional
                : L.statusToDo;
          // The circle step is finished by being here; nothing to open.
          const canOpen = step.key !== "circle";
          return (
            <li
              key={step.key}
              className={`card-surface flex flex-col gap-2 ${isNext ? "border-primary ring-2 ring-primary/40" : ""}`}
              aria-current={isNext ? "step" : undefined}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold">
                  {i + 1}. {text.title}
                </h2>
                {/* The status is words, so it never depends on color (WCAG 1.4.1). */}
                <span className="shrink-0 rounded-full border border-primary/50 px-3 py-1 text-sm font-semibold">
                  {step.done ? "✓ " : ""}
                  {status}
                </span>
              </div>
              <p className="text-muted">{text.help}</p>
              {canOpen ? (
                <Button
                  asChild
                  variant={isNext ? "default" : "outline"}
                  className="self-start"
                >
                  <Link href={OWNER_SETUP_HREF[step.key]}>
                    {step.done ? L.review : isNext ? L.continue : L.open}
                  </Link>
                </Button>
              ) : null}
            </li>
          );
        })}
      </ol>
      {progress.canFinish ? (
        <section className="card-surface flex flex-col gap-2">
          <h2 className="text-lg font-bold">{L.finishHeading}</h2>
          <p>{L.finishBody}</p>
          <FinishSetupButton circleId={circleId} />
        </section>
      ) : (
        <p className="text-muted">{L.stillOpen}</p>
      )}
    </div>
  );
}
