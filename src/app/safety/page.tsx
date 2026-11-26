import Link from "next/link";
import { Disclaimer } from "@/components/safety/Disclaimer";
import { EscalationNotice } from "@/components/safety/EscalationNotice";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { SAFETY_LABELS } from "@/content/ui-labels";

// Safety information (task 1.4, R1.1). Public, and open before onboarding is finished (route-guard),
// so it can always be reached. It shows only the shared standard texts, fetches no data and needs no
// sign-in, so it still works when the rest of the app does not (E-7).
export default function SafetyPage() {
  return (
    <>
      <DemoBanner />
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-4">
        <h1 className="text-2xl font-semibold">{SAFETY_LABELS.heading}</h1>
        <EscalationNotice />
        <Disclaimer />
        <Link href="/onboarding" className="min-h-11 py-2 text-sm underline">
          {SAFETY_LABELS.back}
        </Link>
      </main>
    </>
  );
}
