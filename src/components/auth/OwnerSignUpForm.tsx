"use client";
import { useRef, useState, type FormEvent } from "react";
import { HOME_PATH } from "@/lib/home";
import { AUTH_LABELS, OWNER_SIGNUP_LABELS } from "@/content/ui-labels";
import { browserClient } from "./browserClient";
import { TextField } from "./TextField";
import {
  EMAIL_MAX_LENGTH,
  validateEmail,
  validateNewPassword,
} from "./validate";
import { Button } from "@/components/ui/button";

type Errors = {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  password?: string | null;
  confirm?: string | null;
};

/**
 * Owner sign-up (task 1.4b, OD-40, P1, proposed). Creates the account with `signup_kind: "owner"`
 * (the database hook lets that through), then calls create_circle() so the new owner has a care
 * circle, then asks /api/auth/after-sign-in where to go (onboarding first).
 * Typed text stays on errors. The password and names are never logged.
 */
export function OwnerSignUpForm() {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const firstNameRef = useRef<HTMLInputElement>(null);
  const lastNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const next: Errors = {
      firstName:
        firstName.trim() === "" ? OWNER_SIGNUP_LABELS.firstNameRequired : null,
      lastName:
        lastName.trim() === "" ? OWNER_SIGNUP_LABELS.lastNameRequired : null,
      email: validateEmail(email),
      password: validateNewPassword(password),
      confirm:
        confirm === ""
          ? OWNER_SIGNUP_LABELS.confirmPasswordRequired
          : confirm !== password
            ? OWNER_SIGNUP_LABELS.passwordsDoNotMatch
            : null,
    };
    setErrors(next);
    const first = next.firstName
      ? firstNameRef
      : next.lastName
        ? lastNameRef
        : next.email
          ? emailRef
          : next.password
            ? passwordRef
            : next.confirm
              ? confirmRef
              : null;
    if (first) {
      first.current?.focus();
      return;
    }
    const supabase = browserClient();
    if (!supabase) {
      setMessage(AUTH_LABELS.signInUnavailable);
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            signup_kind: "owner",
            display_name: `${firstName.trim()} ${lastName.trim()}`,
          },
        },
      });
      if (error) {
        setMessage(
          error.code === "user_already_exists"
            ? OWNER_SIGNUP_LABELS.emailTaken
            : OWNER_SIGNUP_LABELS.signUpFailed,
        );
        return;
      }
      if (!data.session) {
        setMessage(OWNER_SIGNUP_LABELS.needsEmailConfirmation);
        return;
      }
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      let made = await supabase.rpc("create_circle", {
        p_name: OWNER_SIGNUP_LABELS.defaultCircleName,
        p_time_zone: zone,
      });
      if (made.error?.hint === "time_zone_invalid") {
        made = await supabase.rpc("create_circle", {
          p_name: OWNER_SIGNUP_LABELS.defaultCircleName,
          p_time_zone: "UTC",
        });
      }
      if (made.error) {
        // The database hints are fixed words, never shown. Anything else gets the general message.
        setMessage(
          made.error.hint === "circle_limit"
            ? OWNER_SIGNUP_LABELS.circleAlreadyExists
            : made.error.hint === "owner_signup_off"
              ? OWNER_SIGNUP_LABELS.signUpNotOpen
              : OWNER_SIGNUP_LABELS.circleNotCreated,
        );
        return;
      }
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

  return (
    // method="post": if the page's JavaScript has not loaded yet, a press still never puts the
    // email or password in the page address, browser history or request logs.
    <form
      method="post"
      onSubmit={onSubmit}
      className="flex flex-col gap-4"
      noValidate
    >
      <TextField
        id="first-name"
        label={OWNER_SIGNUP_LABELS.firstNameLabel}
        help={OWNER_SIGNUP_LABELS.firstNameHelp}
        inputRef={firstNameRef}
        autoComplete="given-name"
        maxLength={40}
        value={firstName}
        onChange={(e) => setFirstName(e.target.value)}
        error={errors.firstName}
      />
      <TextField
        id="last-name"
        label={OWNER_SIGNUP_LABELS.lastNameLabel}
        inputRef={lastNameRef}
        autoComplete="family-name"
        maxLength={40}
        value={lastName}
        onChange={(e) => setLastName(e.target.value)}
        error={errors.lastName}
      />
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
        help={AUTH_LABELS.newPasswordRules}
        inputRef={passwordRef}
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
      />
      <TextField
        id="confirm-password"
        type="password"
        revealName={AUTH_LABELS.showConfirmPasswordName}
        label={OWNER_SIGNUP_LABELS.confirmPasswordLabel}
        inputRef={confirmRef}
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirm}
      />
      {message && (
        <p
          role="alert"
          className="rounded-2xl border border-urgent/40 bg-urgentbg p-4 text-urgent shadow-sm"
        >
          {message}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? OWNER_SIGNUP_LABELS.working : OWNER_SIGNUP_LABELS.createButton}
      </Button>
    </form>
  );
}
