"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SIGN_OUT_LABELS } from "@/content/ui-labels";

/** Signs the person out with a POST, then goes to the sign-in page. */
export function SignOutButton() {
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
    <div className="flex flex-col gap-3">
      {failed && (
        <p role="alert" className="rounded-lg bg-urgentbg p-3 text-urgent">
          {SIGN_OUT_LABELS.failed}
        </p>
      )}
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className="min-h-11 rounded-lg bg-primary px-4 font-medium text-onprimary disabled:opacity-70"
      >
        {busy ? SIGN_OUT_LABELS.working : SIGN_OUT_LABELS.button}
      </button>
    </div>
  );
}
