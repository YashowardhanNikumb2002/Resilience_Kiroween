"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons";
import { NAV_ITEMS, UI_LABELS } from "@/content/ui-labels";

/**
 * Screens without the navigation: sign-in and invite (not signed in yet) and onboarding
 * (not finished yet). On these screens every item would only send the person back.
 */
const NO_NAV_SCREENS = [
  /^\/sign-in(\/|$)/,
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
      className="surface-tint fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-10 mx-auto max-w-md rounded-3xl border border-primary/30 shadow-xl shadow-primary/30"
    >
      <ul className="flex p-1">
        {NAV_ITEMS.map((item) => {
          const current =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={`m-0.5 flex min-h-16 min-w-11 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-xs transition-colors duration-200 ${
                  current
                    ? "bg-primary font-bold text-onprimary underline shadow-md"
                    : "text-ink hover:bg-primary/10"
                }`}
              >
                <Icon name={item.icon} className="size-7" />
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
