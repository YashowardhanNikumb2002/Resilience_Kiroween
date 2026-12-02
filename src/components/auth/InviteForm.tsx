"use client";

import { useRef, useState, type FormEvent } from "react";
import { HOME_PATH } from "@/lib/home";
import { AUTH_LABELS, INVITE_LABELS } from "@/content/ui-labels";
import { browserClient } from "./browserClient";
import { describeSignUpError } from "./signUpError";
import { TextField } from "./TextField";
import {
  EMAIL_MAX_LENGTH,
  validateEmail,
  validateNewPassword,
  validatePassword,
} from "./validate";
import { Button } from "@/components/ui/button";

type Mode = "create" | "signIn";
type Errors = {
  name?: string | null;
  email?: string | null;
  password?: string | null;
  confirm?: string | null;
};

/**
 * Join a care circle with an invite code (task 1.4, OD-39, R2.4).
 * "Create account" signs up with the code in the sign-up metadata. The database hook refuses the
 * sign-up unless the code is valid, so no account exists without an invite. "Sign in" is for
 * people who already have an account. Both then call accept_invitation(), refresh the session so
 * the access token no longer carries the code, and ask /api/auth/after-sign-in where to go.
 * Typed text stays on errors. The code is never shown in messages.
 */
export function InviteForm({ code }: { code: string }) {
  const [mode, setMode] = useState<Mode>("create");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  function check(): boolean {
    const next: Errors = {
      name:
        mode === "create" && name.trim() === ""
          ? INVITE_LABELS.displayNameRequired
          : null,
      email: validateEmail(email),
      // A new password must meet the rule. An existing account only needs a password typed.
      password:
        mode === "create"
          ? validateNewPassword(password)
          : validatePassword(password),
      // Only when creating an account: the same password typed twice.
      confirm:
        mode !== "create"
          ? null
          : confirm === ""
            ? INVITE_LABELS.confirmPasswordRequired
            : confirm !== password
              ? INVITE_LABELS.passwordsDoNotMatch
              : null,
    };
    setErrors(next);
    const first = next.name
      ? nameRef
      : next.email
        ? emailRef
        : next.password
          ? passwordRef
          : next.confirm
            ? confirmRef
            : null;
    first?.current?.focus();
    return first === null;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    if (!check()) return;
    const supabase = browserClient();
    if (!supabase) {
      setMessage(AUTH_LABELS.signInUnavailable);
      return;
    }
    setBusy(true);
    try {
      if (mode === "create") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { invite_code: code, display_name: name.trim() } },
        });
        if (error) {
          const failure = describeSignUpError(error);
          if (failure.switchToSignIn) setMode("signIn");
          if (failure.field === "password") {
            setErrors({ password: failure.message });
            passwordRef.current?.focus();
          } else if (failure.field === "email") {
            setErrors({ email: failure.message });
            emailRef.current?.focus();
          } else {
            setMessage(failure.message);
          }
          return;
        }
        if (!data.session) {
          // Account made but no session (email confirmation on). Try signing in once. If that
          // fails, send the person back to this link, because the sign-in page does not join.
          const { error: signInError } = await supabase.auth.signInWithPassword(
            {
              email: email.trim(),
              password,
            },
          );
          if (signInError) {
            setMode("signIn");
            setMessage(INVITE_LABELS.needsEmailConfirmation);
            return;
          }
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setMessage(AUTH_LABELS.signInFailed);
          return;
        }
      }
      const { error: joinError } = await supabase.rpc("accept_invitation", {
        p_code: code,
      });
      if (joinError) {
        setMessage(
          joinError.hint === "already_member"
            ? INVITE_LABELS.alreadyMember
            : joinError.hint === "invite_other_email"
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
      window.location.assign(body.next ?? HOME_PATH);
    } catch {
      setMessage(AUTH_LABELS.signInUnavailable);
    } finally {
      setBusy(false);
    }
  }

  // One form at a time. The other choice is a plain link below the submit button, so the same
  // words never appear on a switch and on the button that does the work.
  const switchTo = (m: Mode) => {
    setMode(m);
    setErrors({});
    setMessage(null);
  };
  return (
    // method="post": if the page's JavaScript has not loaded yet, a press still never puts the
    // email or password in the page address, browser history or request logs.
    <form
      method="post"
      onSubmit={onSubmit}
      className="flex flex-col gap-4"
      noValidate
    >
      {mode === "create" && (
        <TextField
          id="display-name"
          label={INVITE_LABELS.displayNameLabel}
          help={INVITE_LABELS.displayNameHelp}
          inputRef={nameRef}
          autoComplete="name"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />
      )}
      <TextField
        id="email"
        type="email"
        label={AUTH_LABELS.emailLabel}
        inputRef={emailRef}
        autoComplete="email"
        maxLength={EMAIL_MAX_LENGTH}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={errors.email}
      />
      <TextField
        id="password"
        type="password"
        revealName={AUTH_LABELS.showPasswordName}
        label={AUTH_LABELS.passwordLabel}
        help={mode === "create" ? AUTH_LABELS.newPasswordRules : undefined}
        inputRef={passwordRef}
        autoComplete={mode === "create" ? "new-password" : "current-password"}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
      />
      {mode === "create" && (
        <TextField
          id="confirm-password"
          type="password"
          revealName={AUTH_LABELS.showConfirmPasswordName}
          label={INVITE_LABELS.confirmPasswordLabel}
          inputRef={confirmRef}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirm}
        />
      )}
      {message && (
        <p
          role="alert"
          className="rounded-2xl border border-urgent/40 bg-urgentbg p-4 text-urgent shadow-sm"
        >
          {message}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy
          ? INVITE_LABELS.working
          : mode === "create"
            ? INVITE_LABELS.createButton
            : INVITE_LABELS.signInButton}
      </Button>
      <Button
        type="button"
        variant="link"
        onClick={() => switchTo(mode === "create" ? "signIn" : "create")}
        className="self-center px-3 underline"
      >
        {mode === "create"
          ? INVITE_LABELS.switchToSignIn
          : INVITE_LABELS.switchToCreate}
      </Button>
    </form>
  );
}
