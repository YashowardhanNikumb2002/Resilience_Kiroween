import { INVITE_LABELS } from "@/content/ui-labels";

/**
 * Turns a failed sign-up on the invite page into a specific message (task 1.5 review).
 * Pure, so it can be checked without a browser. `field` says which input to mark and focus.
 * Only the error code, status and reasons are read. The error's own text is never shown.
 *
 * "Invite code or email does not match" stays one message on purpose: the sign-up hook answers
 * every such case with the same 403, so the page cannot tell them apart, and it should not.
 */
export type SignUpFailure = {
  message: string;
  field?: "email" | "password";
  /** Switch to the sign in form, because an account already exists. */
  switchToSignIn?: boolean;
};

type AuthLike = {
  code?: string;
  status?: number;
  name?: string;
  reasons?: unknown;
};

export function describeSignUpError(error: AuthLike): SignUpFailure {
  const { code, status } = error;
  if (code === "user_already_exists" || code === "email_exists") {
    return { message: INVITE_LABELS.accountExists, switchToSignIn: true };
  }
  if (code === "weak_password") {
    const reasons = Array.isArray(error.reasons) ? error.reasons : [];
    const parts: string[] = [];
    if (reasons.includes("length"))
      parts.push(INVITE_LABELS.weakPasswordLength);
    if (reasons.includes("characters"))
      parts.push(INVITE_LABELS.weakPasswordCharacters);
    if (reasons.includes("pwned")) parts.push(INVITE_LABELS.weakPasswordPwned);
    return {
      message: `${INVITE_LABELS.weakPasswordLead} ${
        parts.length > 0 ? parts.join(" ") : INVITE_LABELS.weakPasswordGeneric
      }`,
      field: "password",
    };
  }
  if (code === "email_address_invalid" || code === "validation_failed") {
    return { message: INVITE_LABELS.signUpEmailInvalid, field: "email" };
  }
  if (status === 403) {
    // The sign-up hook refuses a missing, used, cancelled or expired code, or another email.
    return {
      message: `${INVITE_LABELS.linkNotWorking} ${INVITE_LABELS.wrongEmailHint}`,
    };
  }
  if (code === "signup_disabled")
    return { message: INVITE_LABELS.signUpClosed };
  if (
    status === 429 ||
    code === "over_request_rate_limit" ||
    code === "over_email_send_rate_limit"
  ) {
    return { message: INVITE_LABELS.signUpTooManyTries };
  }
  if (error.name === "AuthRetryableFetchError" || status === 0) {
    return { message: INVITE_LABELS.signUpNoConnection };
  }
  if (typeof status === "number" && status >= 500) {
    return { message: INVITE_LABELS.signUpServerDown };
  }
  return { message: INVITE_LABELS.signUpFailed };
}
