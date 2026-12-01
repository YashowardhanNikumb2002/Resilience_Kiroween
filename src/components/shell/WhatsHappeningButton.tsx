"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons";
import { NO_NAV_SCREENS } from "@/components/shell/BottomNav";
import { GUIDANCE_LABELS } from "@/content/guidance-labels";
/**
 * The "What's happening?" button on every signed-in screen (R7.1, design Navigation): one tap opens
 * the flow, and picking a situation there is the second. It sits just above the bottom navigation
 * and hides where the navigation hides, and on the flow itself. The intake and availability setup
 * screens have no navigation but keep the button, lower down, so the urgent notice in the flow
 * never depends on setup being done (R15.7, review on #113).
 */
const SETUP_SCREENS = [/^\/more\/intake(\/|$)/, /^\/more\/availability(\/|$)/];
export function WhatsHappeningButton() {
  const pathname = usePathname();
  const onSetup = SETUP_SCREENS.some((re) => re.test(pathname));
  if (
    pathname === "/guidance" ||
    (!onSetup && NO_NAV_SCREENS.some((re) => re.test(pathname)))
  )
    return null;
  return (
    <Link
      href="/guidance"
      className={`fixed ${onSetup ? "bottom-[max(0.75rem,env(safe-area-inset-bottom))]" : "bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+6.5rem)]"} right-4 z-10 inline-flex min-h-12 items-center gap-2 rounded-full border-2 border-primary bg-surface px-4 font-semibold text-primary shadow-md`}
    >
      <Icon name="suggestion" className="shrink-0" />
      {GUIDANCE_LABELS.openButton}
    </Link>
  );
}
