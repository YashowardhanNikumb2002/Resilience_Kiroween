import { STANDARD_TEXTS } from "@/content/standard-texts";

/** Persistent fictional-data banner (R12.4, R3.6). AppShell renders it on every screen. */
export function DemoBanner() {
  return (
    <div className="border-b border-border bg-accentbg px-4 py-2 text-center text-sm font-medium text-accent">
      {STANDARD_TEXTS.demoBanner.text}
    </div>
  );
}
