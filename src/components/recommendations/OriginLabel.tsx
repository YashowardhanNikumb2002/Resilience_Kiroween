import { RECOMMENDATION_LABELS as L } from "@/content/recommendation-labels";

/**
 * Text label for a task or item that came from the care team (R13.6). Words with a border, never
 * color alone. A caregiver-made task shows no label, so the two cannot be mistaken for each other.
 */
export function OriginLabel({ by, date }: { by: string; date: string }) {
  return (
    <span className="inline-block self-start rounded-lg border-2 border-primary/40 px-2 py-0.5 text-base font-semibold">
      {L.planLabel(by, date)}
    </span>
  );
}
