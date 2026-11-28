import { InfoPoint } from "@/components/help/InfoPoint";
import { CARE_CIRCLE_INFO } from "@/content/ui-labels";
import { loadCircleName } from "@/server/circle-name";
/**
 * The care circle's name in the header, with an info point that says what a care circle is
 * (decision record on #51, so judges see it in the demo). It loads in its own Suspense boundary in
 * AppShell, so a slow or failed lookup never holds up the page: it shows nothing instead.
 */
export async function CircleBadge() {
  const name = await loadCircleName();
  if (!name) return null;
  return (
    <div className="relative flex items-center justify-center gap-x-1 px-4">
      <p className="min-w-0 break-words text-center font-medium text-ink">
        {name}
      </p>
      <InfoPoint topic="careCircle" variant="quiet">
        <p className="text-base">{CARE_CIRCLE_INFO}</p>
      </InfoPoint>
    </div>
  );
}
