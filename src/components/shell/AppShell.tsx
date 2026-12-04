import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { CircleBadge } from "@/components/shell/CircleBadge";
import { HideOnSetupScreens } from "@/components/shell/HideOnSetupScreens";
import { BottomNav } from "@/components/shell/BottomNav";
import { IntakeNag } from "@/components/shell/IntakeNag";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { LogMomentButton } from "@/components/moments/LogMomentButton";
import { BRAND_WORDMARK, UI_LABELS } from "@/content/ui-labels";
import { HOME_PATH } from "@/lib/home";

/**
 * Page frame: skip link, demo banner, header, main area and bottom navigation.
 * It fetches no data itself, so the banner and navigation still show if the page inside fails.
 * The circle name in the header loads in its own Suspense boundary and shows nothing on any error.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:inline-flex focus:min-h-11 focus:items-center focus:left-2 focus:top-2 focus:z-20 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
      >
        {UI_LABELS.skipToContent}
      </a>
      <DemoBanner />
      <header className="px-4 pb-1 pt-4">
        <p className="text-center font-brand text-3xl font-semibold italic leading-tight text-primary">
          <Link
            href={HOME_PATH}
            aria-label={UI_LABELS.goToToday}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2"
          >
            <Image
              src="/thistled-hearth-logo.png"
              alt=""
              width={44}
              height={47}
              priority
              className="h-auto w-11"
            />
            {BRAND_WORDMARK}
          </Link>
        </p>
        <HideOnSetupScreens>
          <Suspense fallback={null}>
            <CircleBadge />
          </Suspense>
        </HideOnSetupScreens>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-md flex-1 px-4 pb-[calc(12rem+env(safe-area-inset-bottom))] pt-4 focus:outline-none"
      >
        <Suspense fallback={null}>
          <IntakeNag />
        </Suspense>
        {children}
      </main>
      <LogMomentButton />
      <BottomNav />
    </div>
  );
}
