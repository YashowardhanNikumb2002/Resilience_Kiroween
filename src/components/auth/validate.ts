import { AUTH_LABELS } from "@/content/ui-labels";

/** Longest password Supabase accepts (bcrypt uses the first 72 bytes). Longer input cannot be right. */
export const PASSWORD_MAX_LENGTH = 72;
/** Longest valid email address (RFC 5321). */
export const EMAIL_MAX_LENGTH = 254;

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Returns a message, or null when the email looks like an address. Supabase makes the final check. */
export function validateEmail(value: string): string | null {
  const email = value.trim();
  if (email === "") return AUTH_LABELS.emailRequired;
  if (email.length > EMAIL_MAX_LENGTH || !EMAIL_SHAPE.test(email))
    return AUTH_LABELS.emailInvalid;
  return null;
}

/**
 * Sign-in only checks that a password was typed and is not impossibly long. It does not enforce
 * strength rules here: those belong to account creation, and showing them at sign-in would
 * reveal the password policy and lock out accounts made under an older rule.
 */
export function validatePassword(value: string): string | null {
  if (value === "") return AUTH_LABELS.passwordRequired;
  if (value.length > PASSWORD_MAX_LENGTH) return AUTH_LABELS.passwordTooLong;
  return null;
}

/** Shortest password for a new account (task 1.4, sign-up). Also set in supabase/config.toml. */
export const PASSWORD_MIN_LENGTH = 12;

/**
 * Rule for choosing a new password: at least 12 characters, with no character-type rules (NIST
 * SP 800-63B advises against them). Used on account creation only. Sign-in does not apply it, so
 * accounts made earlier (such as the seeded demo accounts) can still sign in. Supabase enforces
 * the same rule on the server, so this check only gives the person a quicker message.
 */
export function validateNewPassword(value: string): string | null {
  if (value === "") return AUTH_LABELS.passwordRequired;
  if (value.length > PASSWORD_MAX_LENGTH) return AUTH_LABELS.passwordTooLong;
  return value.length >= PASSWORD_MIN_LENGTH
    ? null
    : AUTH_LABELS.newPasswordRules;
}
