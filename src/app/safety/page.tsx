import { BackLink } from "@/components/shell/BackLink";
import { Disclaimer } from "@/components/safety/Disclaimer";
import { EscalationNotice } from "@/components/safety/EscalationNotice";
import { SAFETY_LABELS } from "@/content/ui-labels";
import { HOME_PATH } from "@/lib/home";

// Safety information (task 1.4, R1.1). Public, and open before onboarding is finished (route-guard),
// so it can always be reached. It shows only the shared standard texts, fetches no data and needs no
// sign-in, so it still works when the rest of the app does not (E-7).
// The urgent notice and the disclaimer keep their own colors and are not put inside a card, so the
// urgent notice never looks like an ordinary card.
export default function SafetyPage() {
  return (
    <div className="flex flex-col gap-4">
      <BackLink href={HOME_PATH} label={SAFETY_LABELS.back} toPreviousPage />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {SAFETY_LABELS.heading}
      </h1>
      <EscalationNotice />
      <Disclaimer />
    </div>
  );
}
