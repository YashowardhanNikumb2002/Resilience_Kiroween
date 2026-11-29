import { UI_LABELS } from "@/content/ui-labels";
// Placeholder so sign-in has somewhere to land. Task 2.3 replaces it with the Today screen.
export default function TodayPage() {
  return (
    <section className="card-surface flex flex-col gap-2">
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {UI_LABELS.todayTitle}
      </h1>
      <p className="text-muted">{UI_LABELS.todayPlaceholder}</p>
    </section>
  );
}
