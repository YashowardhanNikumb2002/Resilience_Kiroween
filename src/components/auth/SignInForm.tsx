"use client";

import { useState, type FormEvent } from "react";
import { AUTH_LABELS } from "@/content/ui-labels";
import { browserClient } from "./browserClient";

type Props = {
  /** Already checked by the page: a same-site path, or "/". */
  returnTo: string;
  /** True when the person was sent here because the session ended (E-9). */
  sessionExpired: boolean;
};

/**
 * Email and password sign-in (task 1.4, R2.1). After a successful sign-in it asks
 * POST /api/auth/after-sign-in where to go: onboarding first, or the page the person wanted.
 * Entered text stays on errors (forgiving forms). Errors never say which part was wrong.
 */
export function SignInForm({ returnTo, sessionExpired }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const supabase = browserClient();
    if (!supabase) {
      setMessage(AUTH_LABELS.signInUnavailable);
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setMessage(AUTH_LABELS.signInFailed);
        return;
      }
      const res = await fetch("/api/auth/after-sign-in", { method: "POST" });
      if (!res.ok) {
        setMessage(AUTH_LABELS.signInUnavailable);
        return;
      }
      const body = (await res.json()) as {
        onboardingComplete?: boolean;
        next?: string;
      };
      // Full page load so the proxy and server components see the new cookies.
      window.location.assign(
        body.onboardingComplete ? returnTo : "/onboarding",
      );
    } catch {
      setMessage(AUTH_LABELS.signInUnavailable);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {sessionExpired && (
        <p role="status" className="rounded-lg bg-accentbg p-3 text-accent">
          {AUTH_LABELS.sessionExpired}
        </p>
      )}
      <label className="flex flex-col gap-1 font-medium">
        {AUTH_LABELS.emailLabel}
        <input
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="min-h-11 rounded-lg border border-border bg-surface px-3 font-normal"
        />
      </label>
      <label className="flex flex-col gap-1 font-medium">
        {AUTH_LABELS.passwordLabel}
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="min-h-11 rounded-lg border border-border bg-surface px-3 font-normal"
        />
      </label>
      {message && (
        <p role="alert" className="rounded-lg bg-urgentbg p-3 text-urgent">
          {message}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="min-h-11 rounded-lg bg-primary px-4 font-medium text-onprimary disabled:opacity-70"
      >
        {busy ? AUTH_LABELS.signingIn : AUTH_LABELS.signInButton}
      </button>
    </form>
  );
}
