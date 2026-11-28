"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useOwnerPost } from "@/components/owner/useOwnerPost";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { fieldLabel, PROFILE_LABELS } from "@/content/profile-labels";

export type EarlierVersion = {
  version: number;
  value: string;
  by: string;
  on: string;
};
export type FieldView = {
  id: string;
  group:
    | "identity_connection"
    | "daily_support"
    | "known_context"
    | "strengths_goals";
  key: string;
  value: string;
  version: number;
  helperVisible: boolean;
  usableForGuidance: boolean;
  confirmed: boolean;
  recordedBy: string;
  recordedOn: string;
  earlier: EarlierVersion[] | null;
};

/**
 * One profile field. Everyone who can see it reads it. Owner and family caregiver can edit the
 * text and open the earlier versions. The owner also chooses who sees it and whether guidance may
 * use it. A helper gets only the text and who recorded it.
 */
export function FieldCard({
  circleId,
  field,
  canEdit,
  isOwner,
}: {
  circleId: string;
  field: FieldView;
  canEdit: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const text = useOwnerPost();
  const share = useOwnerPost();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(field.value);
  const [problem, setProblem] = useState<string | null>(null);
  const [helperVisible, setHelperVisible] = useState(field.helperVisible);
  const [usable, setUsable] = useState(field.usableForGuidance);
  const [note, setNote] = useState<string | null>(null);

  async function saveText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (value.trim() === "") {
      setProblem(PROFILE_LABELS.valueRequired);
      return;
    }
    setProblem(null);
    const data = await text.post("/api/profile/fields", {
      circleId,
      group: field.group,
      fieldKey: field.key,
      value,
      expectedVersion: field.version,
    });
    if (data) {
      setEditing(false);
      router.refresh();
    }
  }

  async function saveSharing() {
    setNote(null);
    const data = await share.post(`/api/profile/fields/${field.id}/sharing`, {
      helperVisible,
      usableForGuidance: usable,
      expectedVersion: field.version,
    });
    if (data) {
      setNote(PROFILE_LABELS.saved);
      router.refresh();
    }
  }

  const label = fieldLabel(field.key);
  const textId = `field-${field.id}`;

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3">
      <h3 className="font-semibold">{label}</h3>
      {editing ? (
        <form onSubmit={saveText} noValidate className="flex flex-col gap-2">
          <label htmlFor={textId} className="sr-only">
            {label}
          </label>
          <textarea
            id={textId}
            value={value}
            maxLength={2000}
            rows={4}
            aria-invalid={problem ? true : undefined}
            onChange={(e) => setValue(e.target.value)}
            className="min-h-24 w-full rounded-lg border border-border bg-surface p-3"
          />
          {problem && <p className="text-sm text-urgent">{problem}</p>}
          {text.error && (
            <p role="alert" className="text-urgent">
              {text.error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={text.busy}
              className="min-h-11 min-w-11 rounded-lg bg-primary px-4 font-medium text-onprimary disabled:opacity-60"
            >
              {text.busy ? PROFILE_LABELS.saving : PROFILE_LABELS.save}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setValue(field.value);
                setProblem(null);
              }}
              className="min-h-11 min-w-11 rounded-lg border border-border px-4 font-medium"
            >
              {PROFILE_LABELS.cancel}
            </button>
          </div>
        </form>
      ) : (
        <p className="whitespace-pre-wrap break-words">{field.value}</p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <InfoLabel kind="recorded" />
        <span>
          {PROFILE_LABELS.recordedBy} {field.recordedBy}, {field.recordedOn}
        </span>
      </div>
      {!field.confirmed && (
        <p className="text-sm">{PROFILE_LABELS.draftFromIntake}</p>
      )}

      {canEdit && !editing && (
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`${PROFILE_LABELS.edit} ${label}`}
          className="min-h-11 min-w-11 self-start rounded-lg border border-border px-4 font-medium"
        >
          {PROFILE_LABELS.edit}
        </button>
      )}

      {isOwner && (
        <fieldset className="flex flex-col gap-1 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-medium">
            {PROFILE_LABELS.sharingHeading}
          </legend>
          <label className="flex min-h-11 items-start gap-3 py-1">
            <input
              type="checkbox"
              className="mt-1 h-6 w-6 shrink-0"
              checked={helperVisible}
              onChange={(e) => setHelperVisible(e.target.checked)}
            />
            <span>{PROFILE_LABELS.helperVisible}</span>
          </label>
          <label className="flex min-h-11 items-start gap-3 py-1">
            <input
              type="checkbox"
              className="mt-1 h-6 w-6 shrink-0"
              checked={usable}
              aria-describedby={`${textId}-usable`}
              onChange={(e) => setUsable(e.target.checked)}
            />
            <span>
              {PROFILE_LABELS.usableForGuidance}
              <span
                id={`${textId}-usable`}
                className="block text-sm text-muted"
              >
                {PROFILE_LABELS.usableHelp}
              </span>
            </span>
          </label>
          <button
            type="button"
            onClick={saveSharing}
            disabled={
              share.busy ||
              (helperVisible === field.helperVisible &&
                usable === field.usableForGuidance)
            }
            className="mt-1 min-h-11 min-w-11 self-start rounded-lg border border-border px-4 font-medium disabled:opacity-60"
          >
            {share.busy ? PROFILE_LABELS.saving : PROFILE_LABELS.saveSharing}
          </button>
          <p role="status" className="text-sm">
            {note}
          </p>
          {share.error && (
            <p role="alert" className="text-urgent">
              {share.error}
            </p>
          )}
        </fieldset>
      )}

      {field.earlier !== null && (
        <details className="rounded-lg border border-border p-3">
          <summary className="min-h-11 cursor-pointer py-2 font-medium">
            {PROFILE_LABELS.earlierVersions}
          </summary>
          {field.earlier.length === 0 ? (
            <p className="text-sm">{PROFILE_LABELS.noEarlierVersions}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {field.earlier.map((v) => (
                <li key={v.version} className="text-sm">
                  <p className="whitespace-pre-wrap break-words">{v.value}</p>
                  <p className="text-muted">
                    {PROFILE_LABELS.earlierBy} {v.by}, {v.on}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </details>
      )}
    </li>
  );
}
