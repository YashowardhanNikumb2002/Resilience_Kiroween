"use client";
import { useRef, useState, type FormEvent } from "react";
import { AUTH_LABELS, OWNER_SIGNUP_LABELS } from "@/content/ui-labels";
import { TextField } from "./TextField";
import {
  EMAIL_MAX_LENGTH,
  validateEmail,
  validateNewPassword,
} from "./validate";

type Errors = {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  password?: string | null;
  confirm?: string | null;
};

/**
 * Owner sign-up form (task 1.4b, OD-40, P1, proposed).
 * Screen only: it checks the fields and keeps what was typed, but does not create an account or a
 * care circle. Wiring comes with create_circle() and Nishita's confirmation of OD-40. Nothing
 * typed is sent anywhere or logged.
 */
export function OwnerSignUpForm() {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const firstNameRef = useRef<HTMLInputElement>(null);
  const lastNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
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
    setMessage(OWNER_SIGNUP_LABELS.notOpenYet);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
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
        label={OWNER_SIGNUP_LABELS.confirmPasswordLabel}
        inputRef={confirmRef}
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirm}
      />
      {message && (
        <p role="status" className="rounded-lg bg-accentbg p-3 text-accent">
          {message}
        </p>
      )}
      <button
        type="submit"
        className="min-h-11 rounded-lg bg-primary px-4 font-medium text-onprimary"
      >
        {OWNER_SIGNUP_LABELS.createButton}
      </button>
    </form>
  );
}
