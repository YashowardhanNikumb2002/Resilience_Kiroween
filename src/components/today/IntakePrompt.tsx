import Link from "next/link";
import { INTAKE_LABELS as L } from "@/content/intake-labels";
/**
 * A quiet reminder on Today (R15.7). It links to the intake and never blocks a task, an ABC
 * entry or a handoff. It is not a score or a progress bar.
 */
export function IntakePrompt({ essentialsDone }: { essentialsDone: boolean }) {
  return (
    <section
      className="card-surface flex flex-col gap-2"
      aria-labelledby="intake-prompt-title"
    >
      <h2 id="intake-prompt-title" className="text-2xl font-bold">
        {L.todayPromptTitle}
      </h2>
      <p>{essentialsDone ? L.laterReminderBody : L.todayPromptBody}</p>
      <Link
        href="/more/intake"
        className="btn-primary inline-flex min-h-11 items-center justify-center self-start px-5"
      >
        {L.todayPromptAction}
      </Link>
    </section>
  );
}
