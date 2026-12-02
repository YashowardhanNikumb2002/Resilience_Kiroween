"use client";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { NO_NAV_SCREENS } from "@/components/shell/BottomNav";
import { MOMENT_LABELS } from "@/content/moment-labels";
import { LogMomentSheet } from "./LogMomentSheet";
/**
 * The "Log a moment" button (R14.1, OD-44): text with no icon, at least 44 by 44 px, floating above
 * the navigation bar on every screen after sign-in. It opens the one Log a moment sheet.
 */
export function LogMomentButton() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  if (NO_NAV_SCREENS.some((re) => re.test(pathname))) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+6.5rem)] right-4 z-10 inline-flex min-h-12 items-center rounded-full border-2 border-primary bg-surface px-5 font-semibold text-primary shadow-md"
      >
        {MOMENT_LABELS.openButton}
      </button>
      {open && <LogMomentSheet onClose={() => setOpen(false)} />}
    </>
  );
}
