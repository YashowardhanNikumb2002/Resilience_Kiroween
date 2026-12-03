"use client";

import { useState } from "react";
import { ONBOARDING_LABELS } from "@/content/ui-labels";
import { HOME_PATH } from "@/lib/home";
import { Button } from "@/components/ui/button";

/**
 * Marks every part of one onboarding step done (each step holds two of the four saved parts), then
 * goes to the next step. Only the last step goes on to the home screen, and only when all four
 * parts are then done. Someone reopening the orientation still steps through in order.
 */
export function CompleteStageButton({
  partSlugs,
  nextHref,
  last,
  label,
}: {
  /** The parts this step marks done, in order. */
  partSlugs: readonly string[];
  /** Where to go after saving, unless this is the last step and all four parts are then done. */
  nextHref: string;
  /** True for the last step. */
  last: boolean;
  label: string;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function onClick() {
    setBusy(true);
    setFailed(false);
    try {
      let complete = false;
      // One request per part. Saving a part twice keeps its first time, so a retry is safe.
      for (const slug of partSlugs) {
        const res = await fetch(`/api/onboarding/${slug}`, { method: "POST" });
        if (!res.ok) throw new Error("save failed");
        const body = (await res.json()) as { onboardingComplete?: boolean };
        complete = body.onboardingComplete === true;
      }
      // Full load so the proxy sees the new onboarding state.
      // The last step goes to Today with a flag. Today sends the owner and family caregivers on to
      // the intake when step 1 is not sent yet (R15.7).
      window.location.assign(
        last && complete ? `${HOME_PATH}?welcome=1` : nextHref,
      );
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {failed && (
        <p
          role="alert"
          className="rounded-2xl border border-urgent/40 bg-urgentbg p-4 text-urgent shadow-sm"
        >
          {ONBOARDING_LABELS.saveFailed}
        </p>
      )}
      <Button type="button" onClick={onClick} disabled={busy} aria-busy={busy}>
        {busy ? ONBOARDING_LABELS.saving : label}
      </Button>
    </div>
  );
}
