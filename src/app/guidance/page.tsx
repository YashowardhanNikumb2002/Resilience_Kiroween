import { redirect } from "next/navigation";
import { GuidanceFlow } from "@/components/guidance/GuidanceFlow";
import type { PickCard } from "@/components/guidance/types";
import { GUIDANCE_LABELS } from "@/content/guidance-labels";
import { loadMyCircle } from "@/server/my-circle";

// "What's happening?" (task 4.4, R7.1, J2). The cards to pick come from the approved library, read
// as the caregiver (row-level security returns approved cards only). The general safety card is
// never offered as a pick; the engine uses it only when nothing matches.
export const dynamic = "force-dynamic";
const PICKABLE = new Set(["outing_conflict", "declined_task"]);

export default async function GuidancePage() {
  const me = await loadMyCircle();
  if (me.status === "signed_out")
    redirect(`/sign-in?returnTo=${encodeURIComponent("/guidance")}`);
  if (me.status !== "ok")
    return (
      <section className="card-surface flex flex-col gap-2">
        <h1 className="text-[1.75rem] font-bold leading-tight text-primary">
          {GUIDANCE_LABELS.title}
        </h1>
        <p>
          {me.status === "not_member"
            ? GUIDANCE_LABELS.notMember
            : GUIDANCE_LABELS.unavailable}
        </p>
      </section>
    );
  const { data } = await me.supabase
    .from("scenario_cards")
    .select("scenario_key, title, priority, slug")
    .eq("status", "approved")
    .order("priority", { ascending: false })
    .order("slug");
  // A failed read leaves the picker empty; writing what is happening still works.
  const seen = new Set<string>();
  const cards: PickCard[] = [];
  for (const c of data ?? []) {
    const key = c.scenario_key as string;
    if (!PICKABLE.has(key) || seen.has(key)) continue;
    seen.add(key);
    cards.push({
      scenarioKey: key as PickCard["scenarioKey"],
      title: c.title as string,
    });
  }
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-2">
        <h1 className="text-[1.75rem] font-bold leading-tight text-primary">
          {GUIDANCE_LABELS.title}
        </h1>
        <p className="text-muted">{GUIDANCE_LABELS.intro}</p>
      </header>
      <GuidanceFlow circleId={me.circleId} cards={cards} />
    </div>
  );
}
