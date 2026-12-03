"use client";

import { useRef, useState, type FormEvent } from "react";
import { AUTH_LABELS } from "@/content/ui-labels";
import { browserClient } from "./browserClient";
import { EMAIL_MAX_LENGTH, validateEmail, validatePassword } from "./validate";
import { Button } from "@/components/ui/button";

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
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    // Both fields are required. Say what is wrong with each, and keep what was typed.
    const emailProblem = validateEmail(email);
    const passwordProblem = validatePassword(password);
    setEmailError(emailProblem);
    setPasswordError(passwordProblem);
    if (emailProblem || passwordProblem) {
      (emailProblem ? emailRef : passwordRef).current?.focus();
      return;
    }
    setShowPassword(false);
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
    // method="post": if the page's JavaScript has not loaded yet, a press still never puts the
    // email or password in the page address, browser history or request logs.
    <form
      method="post"
      onSubmit={onSubmit}
      className="flex flex-col gap-4"
      noValidate
    >
      {sessionExpired && (
        <p
          role="status"
          className="rounded-2xl border border-accent/30 bg-accentbg p-4 text-accent shadow-sm"
        >
          {AUTH_LABELS.sessionExpired}
        </p>
      )}
      <label className="flex flex-col gap-1 font-medium">
        <span>
          {AUTH_LABELS.emailLabel}{" "}
          <span className="text-base font-normal text-muted">
            ({AUTH_LABELS.requiredMark})
          </span>
        </span>
        <input
          type="email"
          name="email"
          ref={emailRef}
          autoComplete="email"
          required
          aria-required="true"
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? "email-error" : undefined}
          value={email}
          maxLength={EMAIL_MAX_LENGTH}
          onChange={(e) => setEmail(e.target.value)}
          className="min-h-11 surface-tint rounded-xl border-2 border-primary/30 shadow-sm focus-visible:border-primary px-3 font-normal"
        />
        {emailError && (
          <span id="email-error" className="text-base text-urgent">
            {emailError}
          </span>
        )}
      </label>
      <div className="flex flex-col gap-1">
        <label htmlFor="signin-password" className="font-medium">
          {AUTH_LABELS.passwordLabel}{" "}
          <span className="text-base font-normal text-muted">
            ({AUTH_LABELS.requiredMark})
          </span>
        </label>
        <div className="flex gap-2">
          <input
            id="signin-password"
            type={showPassword ? "text" : "password"}
            name="password"
            ref={passwordRef}
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            aria-required="true"
            aria-invalid={passwordError ? true : undefined}
            aria-describedby={passwordError ? "password-error" : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-11 min-w-0 flex-1 surface-tint rounded-xl border-2 border-primary/30 shadow-sm focus-visible:border-primary px-3"
          />
          {/* Button text says Show or Hide; aria-pressed tells screen readers the state. */}
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowPassword((v) => !v)}
            aria-pressed={showPassword}
            aria-controls="signin-password"
            aria-label={AUTH_LABELS.showPasswordName}
            className="min-w-16 px-3 text-base"
          >
            {showPassword ? AUTH_LABELS.hidePassword : AUTH_LABELS.showPassword}
          </Button>
        </div>
        {passwordError && (
          <span id="password-error" className="text-base text-urgent">
            {passwordError}
          </span>
        )}
      </div>
      {message && (
        <p
          role="alert"
          className="rounded-2xl border border-urgent/40 bg-urgentbg p-4 text-urgent shadow-sm"
        >
          {message}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        aria-busy={busy}
        className="btn-primary"
      >
        {busy && (
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            aria-hidden="true"
            className="animate-spin"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              opacity="0.3"
            />
            <path
              d="M21 12a9 9 0 00-9-9"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        )}
        {busy ? AUTH_LABELS.signingIn : AUTH_LABELS.signInButton}
      </button>
    </form>
  );
}
