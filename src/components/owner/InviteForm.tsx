"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TextField } from "@/components/auth/TextField";
import { validateEmail } from "@/components/auth/validate";
import { INVITE_FORM_LABELS } from "@/content/owner-labels";
import { LABELS } from "@/content/standard-texts";
import { useOwnerPost } from "./useOwnerPost";

const ROLES = ["family_caregiver", "professional_helper", "owner"] as const;

/** Owner makes a one-time invite link for one email address (R2.4). The link is shown once. */
export function InviteForm({ circleId }: { circleId: string }) {
  const router = useRouter();
  const { post, busy, error } = useOwnerPost();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number]>("family_caregiver");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copyNote, setCopyNote] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validateEmail(email);
    setEmailError(problem);
    if (problem) return;
    const data = await post("/api/members/invitations", {
      circleId,
      role,
      email,
    });
    if (data && typeof data.code === "string") {
      setLink(`${window.location.origin}/invite/${data.code}`);
      setCopyNote(null);
      router.refresh();
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link ?? "");
      setCopyNote(INVITE_FORM_LABELS.copied);
    } catch {
      setCopyNote(INVITE_FORM_LABELS.copyFailed);
    }
  }

  if (link) {
    return (
      <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <h2 className="text-lg font-semibold">
          {INVITE_FORM_LABELS.linkHeading}
        </h2>
        <p>{INVITE_FORM_LABELS.linkNote}</p>
        <input
          readOnly
          aria-label={INVITE_FORM_LABELS.linkHeading}
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 font-mono text-sm"
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={copy}
            className="min-h-11 min-w-11 rounded-lg bg-primary px-4 font-medium text-onprimary"
          >
            {INVITE_FORM_LABELS.copy}
          </button>
          <span role="status" className="text-sm">
            {copyNote}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setLink(null);
            setEmail("");
            setCopyNote(null);
          }}
          className="min-h-11 min-w-11 self-start rounded-lg border border-border px-4 font-medium"
        >
          {INVITE_FORM_LABELS.another}
        </button>
      </section>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
    >
      <h2 className="text-lg font-semibold">{INVITE_FORM_LABELS.heading}</h2>
      <p>{INVITE_FORM_LABELS.intro}</p>
      <TextField
        id="invite-email"
        label={INVITE_FORM_LABELS.emailLabel}
        help={INVITE_FORM_LABELS.emailHelp}
        type="email"
        autoComplete="off"
        value={email}
        error={emailError}
        onChange={(e) => setEmail(e.target.value)}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor="invite-role" className="font-medium">
          {INVITE_FORM_LABELS.roleLabel}
        </label>
        <span id="invite-role-help" className="text-sm text-muted">
          {INVITE_FORM_LABELS.roleHelp}
        </span>
        <select
          id="invite-role"
          aria-describedby="invite-role-help"
          value={role}
          onChange={(e) => setRole(e.target.value as (typeof ROLES)[number])}
          className="min-h-11 rounded-lg border border-border bg-surface px-3"
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {LABELS.role[r]}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="min-h-11 rounded-lg bg-primary px-4 font-medium text-onprimary disabled:opacity-60"
      >
        {busy ? INVITE_FORM_LABELS.creating : INVITE_FORM_LABELS.createButton}
      </button>
    </form>
  );
}
