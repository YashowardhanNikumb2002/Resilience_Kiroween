"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SIGN_OUT_LABELS } from "@/content/ui-labels";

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
              ? "text-sm text-urgent"
              : "rounded-lg bg-urgentbg p-3 text-urgent"
          }
        >
          {SIGN_OUT_LABELS.failed}
        </p>
      )}
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className={
          compact
            ? "min-h-11 min-w-11 rounded-lg border border-border bg-surface px-3 text-sm font-medium disabled:opacity-70"
            : "min-h-11 rounded-lg bg-primary px-4 font-medium text-onprimary disabled:opacity-70"
        }
      >
        {busy ? SIGN_OUT_LABELS.working : SIGN_OUT_LABELS.button}
      </button>
    </div>
  );
}
