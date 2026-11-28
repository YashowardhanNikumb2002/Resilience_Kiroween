"use client";

import { useState } from "react";
import { ONBOARDING_LABELS } from "@/content/ui-labels";
import { HOME_PATH } from "@/lib/home";
import { Button } from "@/components/ui/button";

/**
 * Marks one onboarding part done, then goes to the next part. Only the last part goes on to the
 * home screen, and only when all four parts are then done. Someone reopening the orientation, who
 * has every part done already, still steps through the parts in order.
 */
export function CompletePartButton({
  slug,
  nextHref,
  alreadyDone,
  last,
}: {
  slug: string;
  /** Where to go after saving, unless this is the last part and all four are then done. */
  nextHref: string;
  alreadyDone: boolean;
  /** True for the last part in the order. */
  last: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function onClick() {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch(`/api/onboarding/${slug}`, { method: "POST" });
      if (!res.ok) throw new Error("save failed");
      const body = (await res.json()) as { onboardingComplete?: boolean };
      // Full load so the proxy sees the new onboarding state.
      window.location.assign(
        last && body.onboardingComplete ? HOME_PATH : nextHref,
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
      <Button type="button" onClick={onClick} disabled={busy}>
        {busy
          ? ONBOARDING_LABELS.saving
          : alreadyDone
            ? ONBOARDING_LABELS.nextPart
            : ONBOARDING_LABELS.markDone}
      </Button>
    </div>
  );
}
