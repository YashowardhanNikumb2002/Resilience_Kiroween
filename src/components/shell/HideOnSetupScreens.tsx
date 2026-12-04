"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
/** Screens where the care circle name is not shown in the header: onboarding and the intake. */
const SETUP_SCREENS = [
  /^\/onboarding(\/|$)/,
  /^\/setup(\/|$)/,
  /^\/more\/intake(\/|$)/,
];
/**
 * Hides what it wraps on the onboarding and intake screens. The header's circle name goes inside
 * it, so the name (and its info point) does not show while someone is being set up. Everywhere
 * else the children show as before.
 */
export function HideOnSetupScreens({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (SETUP_SCREENS.some((re) => re.test(pathname))) return null;
  return <>{children}</>;
}
