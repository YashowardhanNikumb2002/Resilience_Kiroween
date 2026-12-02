import Link from "next/link";
import { INTAKE_LABELS as L } from "@/content/intake-labels";
/** A quiet reminder to save your own availability (R15.1). It never blocks anything. */
export function AvailabilityPrompt() {
  return (
    <section
      className="card-surface flex flex-col gap-2"
      aria-labelledby="availability-prompt-title"
    >
      <h2 id="availability-prompt-title" className="text-2xl font-bold">
        {L.availabilityPromptTitle}
      </h2>
      <p>{L.availabilityPromptBody}</p>
      <Link
        href="/more/availability"
        className="btn-primary inline-flex min-h-11 items-center justify-center self-start px-5"
      >
        {L.availabilityPromptAction}
      </Link>
    </section>
  );
}
