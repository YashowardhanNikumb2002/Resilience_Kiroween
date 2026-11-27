"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { RoleSelect } from "@/components/owner/RoleSelect";
import { useOwnerPost } from "@/components/owner/useOwnerPost";
import { PROFILE_LABELS, type ProfileGroup } from "@/content/profile-labels";

/** Adds one field to a group. The choices are the fixed list for the group, minus what exists. */
export function AddField({
  circleId,
  group,
  choices,
}: {
  circleId: string;
  group: ProfileGroup;
  choices: { key: string; label: string }[];
}) {
  const router = useRouter();
  const { post, busy, error } = useOwnerPost();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(choices[0]?.key ?? "");
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  if (choices.length === 0) return null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (value.trim() === "") {
      setProblem(PROFILE_LABELS.valueRequired);
      return;
    }
    setProblem(null);
    const data = await post("/api/profile/fields", {
      circleId,
      group,
      fieldKey: key,
      value,
      expectedVersion: null,
    });
    if (data) {
      setOpen(false);
      setValue("");
      router.refresh();
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setKey(choices[0].key);
          setOpen(true);
        }}
        className="min-h-11 min-w-11 self-start rounded-lg border border-border px-4 font-medium"
      >
        {PROFILE_LABELS.add}
      </button>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3"
    >
      <h3 className="font-semibold">{PROFILE_LABELS.addFieldHeading}</h3>
      <div className="flex flex-col gap-1">
        <label htmlFor={`add-key-${group}`} className="font-medium">
          {PROFILE_LABELS.addFieldChoose}
        </label>
        <RoleSelect
          id={`add-key-${group}`}
          value={key}
          onChange={(e) => setKey(e.target.value)}
        >
          {choices.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </RoleSelect>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`add-value-${group}`} className="font-medium">
          {PROFILE_LABELS.valueLabel}
        </label>
        <textarea
          id={`add-value-${group}`}
          value={value}
          maxLength={2000}
          rows={4}
          aria-invalid={problem ? true : undefined}
          onChange={(e) => setValue(e.target.value)}
          className="min-h-24 w-full rounded-lg border border-border bg-surface p-3"
        />
        {problem && <p className="text-sm text-urgent">{problem}</p>}
      </div>
      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="min-h-11 min-w-11 rounded-lg bg-primary px-4 font-medium text-onprimary disabled:opacity-60"
        >
          {busy ? PROFILE_LABELS.saving : PROFILE_LABELS.save}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-11 min-w-11 rounded-lg border border-border px-4 font-medium"
        >
          {PROFILE_LABELS.cancel}
        </button>
      </div>
    </form>
  );
}
