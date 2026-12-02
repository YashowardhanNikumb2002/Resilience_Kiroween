"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { RoleSelect } from "@/components/owner/RoleSelect";
import {
  PROFILE_GROUP_LABELS,
  type ProfileGroup,
} from "@/content/profile-labels";
import { HANDOFF_LABELS, shiftErrorText } from "@/content/shift-labels";
import { usePostShift } from "./postShift";
/**
 * "Add to profile" from a submitted handoff (task 3.7, R5.14). An owner's or family caregiver's
 * note is saved to the profile; a professional helper's waits for an owner or family caregiver to
 * confirm it. The database refuses medication words (S-6), and the text stays in the box if so.
 */
export function AddToProfileForm({
  handoffId,
  isHelper,
}: {
  handoffId: string;
  /** A professional helper's note waits for approval, so the help text says so (Nishita, 2026-12-02). */
  isHelper: boolean;
}) {
  const router = useRouter();
  const postShift = usePostShift();
  const groups = Object.keys(PROFILE_GROUP_LABELS) as ProfileGroup[];
  const [group, setGroup] = useState<ProfileGroup>("daily_support");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (text.trim() === "") {
      setError(shiftErrorText("TEXT_REQUIRED"));
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(null);
    const result = await postShift(`/api/handoffs/${handoffId}/profile-notes`, {
      group,
      text,
    });
    if (result.ok) {
      setText("");
      setSaved(
        result.data.noteStatus === "proposed"
          ? HANDOFF_LABELS.profileProposed
          : HANDOFF_LABELS.profileSaved,
      );
      router.refresh();
    } else if (result.code !== "SIGNED_OUT")
      setError(shiftErrorText(result.code));
    setBusy(false);
  }
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-2">
      <h2 className="text-xl font-bold text-primary">
        {HANDOFF_LABELS.profileHeading}
      </h2>
      <p className="text-muted">
        {isHelper
          ? HANDOFF_LABELS.profileHelpHelper
          : HANDOFF_LABELS.profileHelpMember}
      </p>
      <label htmlFor={`profile-group-${handoffId}`} className="font-medium">
        {HANDOFF_LABELS.profileGroup}
      </label>
      <RoleSelect
        id={`profile-group-${handoffId}`}
        value={group}
        onChange={(e) => setGroup(e.target.value as ProfileGroup)}
      >
        {groups.map((g) => (
          <option key={g} value={g}>
            {PROFILE_GROUP_LABELS[g].title}
          </option>
        ))}
      </RoleSelect>
      <label htmlFor={`profile-text-${handoffId}`} className="font-medium">
        {HANDOFF_LABELS.profileText}
      </label>
      <textarea
        id={`profile-text-${handoffId}`}
        value={text}
        maxLength={2000}
        rows={3}
        aria-invalid={error ? true : undefined}
        onChange={(e) => setText(e.target.value)}
        className="min-h-20 w-full rounded-lg border border-border bg-surface p-3"
      />
      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
      {saved && <p role="status">{saved}</p>}
      <button
        type="submit"
        disabled={busy}
        aria-busy={busy}
        className="btn-primary"
      >
        {busy ? HANDOFF_LABELS.saving : HANDOFF_LABELS.profileButton}
      </button>
    </form>
  );
}
