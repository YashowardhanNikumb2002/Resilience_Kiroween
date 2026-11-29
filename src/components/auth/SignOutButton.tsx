"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { clearAllDrafts } from "@/components/resilience/draftStore";
import { SIGN_OUT_LABELS } from "@/content/ui-labels";
import { Button } from "@/components/ui/button";

/**
 * Signs the person out with a POST, then goes to the sign-in page.
 * `compact` is the small header version (still a 44 px target); the default fills the width.
 */
export function SignOutButton({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function onClick() {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/auth/sign-out", { method: "POST" });
      if (!res.ok) throw new Error("sign-out failed");
      // Unsaved handoff text stays on this device only for the person who typed it.
      await clearAllDrafts();
      router.replace("/sign-in");
      router.refresh(); // drop pages cached while signed in
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div
      className={
        compact ? "flex flex-col items-end gap-1" : "flex flex-col gap-3"
      }
    >
      {failed && (
        <p
          role="alert"
          className={
            compact
              ? "text-base text-urgent"
              : "rounded-2xl border border-urgent/40 bg-urgentbg p-4 text-urgent shadow-sm"
          }
        >
          {SIGN_OUT_LABELS.failed}
        </p>
      )}
      <Button
        type="button"
        onClick={onClick}
        disabled={busy}
        variant={compact ? "outline" : "default"}
        className={compact ? "px-3 text-base" : undefined}
      >
        {busy ? SIGN_OUT_LABELS.working : SIGN_OUT_LABELS.button}
      </Button>
    </div>
  );
}
