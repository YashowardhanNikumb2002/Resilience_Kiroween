"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AUTH_LABELS, INVITE_LABELS } from "@/content/ui-labels";
import { HOME_PATH } from "@/lib/home";
import { browserClient } from "./browserClient";
/**
 * Invite page for someone who is already signed in (task 1.4). One tap joins the circle with the
 * account they are using. The database still checks that the account email matches the invite
 * (accept_invitation). After joining, /api/auth/after-sign-in says where to go: onboarding if it
 * is not finished, otherwise Today.
 */
export function JoinSignedIn({ code, email }: { code: string; email: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  async function join() {
    setBusy(true);
    setMessage(null);
    try {
      const supabase = browserClient();
      if (!supabase) {
        setMessage(AUTH_LABELS.signInUnavailable);
        return;
      }
      const { error } = await supabase.rpc("accept_invitation", {
        p_code: code,
      });
      if (error) {
        setMessage(
          error.hint === "already_member"
            ? INVITE_LABELS.alreadyMember
            : error.hint === "invite_other_email"
              ? `${INVITE_LABELS.linkNotWorking} ${INVITE_LABELS.wrongEmailHint}`
              : INVITE_LABELS.linkNotWorking,
        );
        return;
      }
      // The old access token still holds the code until it refreshes.
      await supabase.auth.refreshSession();
      const res = await fetch("/api/auth/after-sign-in", { method: "POST" });
      const body = res.ok
        ? ((await res.json()) as { next?: string })
        : { next: HOME_PATH };
      // Full page load so the proxy and server components see the new cookies.
      window.location.assign(body.next ?? HOME_PATH);
    } catch {
      setMessage(AUTH_LABELS.signInUnavailable);
    } finally {
      setBusy(false);
    }
  }
  async function useOtherAccount() {
    setBusy(true);
    try {
      await browserClient()?.auth.signOut();
    } finally {
      // The page now shows the normal create or sign in form.
      window.location.reload();
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <p>
        {INVITE_LABELS.signedInIntro}{" "}
        <span className="break-words font-semibold">{email}</span>.
      </p>
      <p>{INVITE_LABELS.signedInQuestion}</p>
      <p className="text-base text-muted">{INVITE_LABELS.signedInWrongEmail}</p>
      {message && (
        <p
          role="alert"
          className="rounded-2xl border border-urgent/40 bg-urgentbg p-4 text-urgent shadow-sm"
        >
          {message}
        </p>
      )}
      <Button type="button" onClick={join} disabled={busy} aria-busy={busy}>
        {busy ? INVITE_LABELS.working : INVITE_LABELS.joinButton}
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={useOtherAccount}
        disabled={busy}
      >
        {INVITE_LABELS.useOtherAccount}
      </Button>
    </div>
  );
}
