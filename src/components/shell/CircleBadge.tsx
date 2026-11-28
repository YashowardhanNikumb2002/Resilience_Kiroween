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
    <div
      className={[
        "relative flex items-center justify-center gap-x-1 px-4",
        // The explanation opens as a popover under the name, so the name and the button stay in one row.
        "[&_div[id]]:absolute [&_div[id]]:left-1/2 [&_div[id]]:top-full [&_div[id]]:z-20",
        "[&_div[id]]:mt-1 [&_div[id]]:w-[min(22rem,calc(100vw-2rem))] [&_div[id]]:-translate-x-1/2 [&_div[id]]:shadow-card",
        // A quiet "i": no fill or outer ring, just a small outlined circle in the muted color.
        // The button itself stays 44 by 44 px, so the tap target does not shrink.
        "[&_button[aria-controls]]:border-0 [&_button[aria-controls]]:bg-transparent",
        "[&_button[aria-controls]>span]:inline-flex [&_button[aria-controls]>span]:size-6 [&_button[aria-controls]>span]:items-center [&_button[aria-controls]>span]:justify-center",
        "[&_button[aria-controls]>span]:rounded-full [&_button[aria-controls]>span]:border [&_button[aria-controls]>span]:border-border",
        "[&_button[aria-controls]>span]:text-sm [&_button[aria-controls]>span]:font-semibold [&_button[aria-controls]>span]:text-muted",
      ].join(" ")}
    >
      <p className="min-w-0 break-words text-center font-medium text-ink">
        {name}
      </p>
      <InfoPoint topic="careCircle">
        <p className="text-base">{CARE_CIRCLE_INFO}</p>
      </InfoPoint>
    </div>
  );
}
