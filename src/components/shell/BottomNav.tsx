"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons";
import { NavPill } from "@/components/shell/NavPill";
import { NAV_ITEMS, UI_LABELS } from "@/content/ui-labels";

/**
 * Screens without the navigation: sign-in, sign-up and invite (not signed in yet) and onboarding
 * (not finished yet) and the intake (a focused setup flow with its own Back links). On these screens every item would only send the person back. The safety page
 * is open to everyone, signed in or not, and the navigation cannot tell which, so it has its own
 * Back link and no navigation.
 */
export const NO_NAV_SCREENS = [
  /^\/sign-in(\/|$)/,
  /^\/sign-up(\/|$)/,
  /^\/invite(\/|$)/,
  /^\/onboarding(\/|$)/,
  /^\/more\/intake(\/|$)/,
  // Availability is a setup step too: after onboarding it has "Skip for now", and from More it
  // has its own Back link (2026-11-29).
  /^\/more\/availability(\/|$)/,
  // Sign out has one job. With the navigation it became a way around the intake (2026-11-29).
  /^\/sign-out(\/|$)/,
  /^\/safety(\/|$)/,
];

/** Routes with no tab of their own, and the tab that shows as current on them. */
const PARENT_TAB: Record<string, string> = {
  // The shift start screen is part of Today; the end-of-shift handoff opens from there.
  "/shift": "/today",
};
/** Bottom navigation: five items, each at least 44 px tall, with a text label and an icon. */
export function BottomNav() {
  const pathname = usePathname();
  if (NO_NAV_SCREENS.some((re) => re.test(pathname))) return null;
  const under = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);
  const parent = Object.entries(PARENT_TAB).find(([route]) => under(route));
  const active = NAV_ITEMS.findIndex((item) =>
    parent ? item.href === parent[1] : under(item.href),
  );
  return (
    <nav
      aria-label={UI_LABELS.mainNavigation}
      className="glass-bar fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-10 mx-auto max-w-md rounded-[2rem] border-2 border-primary/60"
    >
      <NavPill index={active} count={NAV_ITEMS.length} />
      <ul className="relative flex p-1.5">
        {NAV_ITEMS.map((item, i) => {
          const current = i === active;
          return (
            <li key={item.href} className="relative min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-[4.5rem] min-w-11 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 text-xs transition-colors duration-300 ${
                  current
                    ? "font-bold text-onprimary underline"
                    : "text-ink hover:bg-primary/10"
                }`}
              >
                <Icon
                  name={item.icon}
                  filled={current}
                  strokeWidth={1.75}
                  className={`size-9 transition-transform duration-300 ${current ? "scale-110" : ""}`}
                />
                <span className="max-w-full text-center leading-tight">
                  {item.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
