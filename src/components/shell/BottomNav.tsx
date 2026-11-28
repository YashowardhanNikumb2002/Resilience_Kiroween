"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons";
import { NAV_ITEMS, UI_LABELS } from "@/content/ui-labels";

/**
 * Screens without the navigation: sign-in, sign-up and invite (not signed in yet) and onboarding
 * (not finished yet). On these screens every item would only send the person back.
 */
const NO_NAV_SCREENS = [
  /^\/sign-in(\/|$)/,
  /^\/sign-up(\/|$)/,
  /^\/invite(\/|$)/,
  /^\/onboarding(\/|$)/,
];

/** Bottom navigation: five items, each at least 44 px tall, with a text label and an icon. */
export function BottomNav() {
  const pathname = usePathname();
  if (NO_NAV_SCREENS.some((re) => re.test(pathname))) return null;
  return (
    <nav
      aria-label={UI_LABELS.mainNavigation}
      className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface"
    >
      <ul className="mx-auto flex max-w-md">
        {NAV_ITEMS.map((item) => {
          const current =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-14 min-w-11 flex-col items-center justify-center gap-0.5 px-1 text-xs ${
                  current ? "font-bold text-primary underline" : "text-ink"
                }`}
              >
                <Icon name={item.icon} />
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
