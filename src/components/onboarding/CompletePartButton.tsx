"use client";

import { useState } from "react";
import { ONBOARDING_LABELS } from "@/content/ui-labels";

/** Marks one onboarding part done, then goes to the next part, or on when all four are done. */
export function CompletePartButton({
  slug,
  nextHref,
  alreadyDone,
}: {
  slug: string;
  /** Where to go after saving, unless all four parts are then done. */
  nextHref: string;
  alreadyDone: boolean;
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
      window.location.assign(body.onboardingComplete ? "/" : nextHref);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {failed && (
        <p role="alert" className="rounded-lg bg-urgentbg p-3 text-urgent">
          {ONBOARDING_LABELS.saveFailed}
        </p>
      )}
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className="min-h-11 rounded-lg bg-primary px-4 font-medium text-onprimary disabled:opacity-70"
      >
        {busy
          ? ONBOARDING_LABELS.saving
          : alreadyDone
            ? ONBOARDING_LABELS.nextPart
            : ONBOARDING_LABELS.markDone}
      </button>
    </div>
  );
}
