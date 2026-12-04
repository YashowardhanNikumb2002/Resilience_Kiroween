"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SETUP_LABELS as L } from "@/content/setup-labels";
import { useOwnerPost } from "@/components/owner/useOwnerPost";

/** Finishes the owner's setup, then opens Today (task 1.13). Shows the error and keeps the page. */
export function FinishSetupButton({ circleId }: { circleId: string }) {
  const router = useRouter();
  const { post, busy, error } = useOwnerPost();
  async function finish() {
    const ok = await post("/api/setup/finish", { circleId });
    if (ok) router.replace("/today");
  }
  return (
    <div className="flex flex-col gap-2">
      <Button type="button" onClick={finish} disabled={busy}>
        {busy ? L.finishing : L.finish}
      </Button>
      {error ? (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      ) : null}
    </div>
  );
}
