import type { ReactNode } from "react";
import { BottomNav } from "@/components/shell/BottomNav";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { APP_NAME, UI_LABELS } from "@/content/ui-labels";

/**
 * Page frame: skip link, demo banner, header, main area and bottom navigation.
 * It fetches no data, so the banner and navigation still show if the page inside fails.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-linear-to-b from-primary/15 to-primary/5">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:inline-flex focus:min-h-11 focus:items-center focus:left-2 focus:top-2 focus:z-20 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
      >
        {UI_LABELS.skipToContent}
      </a>
      <DemoBanner />
      <header className="border-b border-primary/20 bg-primary/10 px-4 py-3 shadow-sm">
        <p className="text-center text-lg font-bold tracking-tight text-primary">
          {APP_NAME}
        </p>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-md flex-1 px-4 pb-32 pt-4 focus:outline-none"
      >
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
