import { ClearRegenerateParam } from "@/components/progress/ClearRegenerateParam";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
/**
 * Test-only: "Write the AI summary again" (AI_TRENDS_REGENERATE). A plain GET form, so it is never
 * prefetched and runs only when tapped. It reloads the screen with `regenerate=1`, which skips the
 * saved summary and makes a new model call; the server checks the flag again. The new answer is
 * saved as usual, so the next visit reuses it.
 */
export function RegenerateSummary({ days }: { days: number }) {
  return (
    <form
      action="/progress"
      method="get"
      className="flex flex-col gap-2 rounded-2xl border border-dashed border-primary/40 p-3"
    >
      <ClearRegenerateParam />
      <input type="hidden" name="days" value={days} />
      <input type="hidden" name="regenerate" value="1" />
      <button
        type="submit"
        className="inline-flex min-h-11 items-center justify-center self-start rounded-2xl border-2 border-primary px-4 font-semibold text-primary"
      >
        {L.regenerateButton}
      </button>
      <p className="text-sm text-muted">{L.regenerateNote}</p>
    </form>
  );
}
