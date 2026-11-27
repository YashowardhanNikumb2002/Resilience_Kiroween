"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TextField } from "@/components/auth/TextField";
import { useOwnerPost } from "@/components/owner/useOwnerPost";
import { PROFILE_LABELS } from "@/content/profile-labels";
import { Button } from "@/components/ui/button";

/**
 * The preferred name, shown first on the profile (R3.2). The owner starts the profile. An owner or
 * family caregiver can change the name. `version` is the version the person saw, or null before
 * the profile exists, so a second editor's save in between is caught (E-5).
 */
export function PreferredName({
  circleId,
  name,
  version,
  canCreate,
  canEdit,
}: {
  circleId: string;
  name: string | null;
  version: number | null;
  canCreate: boolean;
  canEdit: boolean;
}) {
  const router = useRouter();
  const { post, busy, error } = useOwnerPost();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name ?? "");
  const [problem, setProblem] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (value.trim() === "") {
      setProblem(PROFILE_LABELS.preferredNameRequired);
      return;
    }
    setProblem(null);
    const data = await post("/api/profile/person", {
      circleId,
      preferredName: value,
      expectedVersion: version,
    });
    if (data) {
      setEditing(false);
      router.refresh();
    }
  }

  const form = (label: string) => (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <TextField
        id="preferred-name"
        label={PROFILE_LABELS.preferredNameLabel}
        help={PROFILE_LABELS.preferredNameHelp}
        value={value}
        maxLength={60}
        error={problem}
        autoComplete="off"
        onChange={(e) => setValue(e.target.value)}
      />
      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? PROFILE_LABELS.saving : label}
        </Button>
        {name !== null && (
          <Button
            variant="outline"
            type="button"
            onClick={() => {
              setEditing(false);
              setValue(name);
              setProblem(null);
            }}
          >
            {PROFILE_LABELS.cancel}
          </Button>
        )}
      </div>
    </form>
  );

  if (name === null) {
    return canCreate ? (
      <section className="flex flex-col gap-3 surface-tint rounded-2xl border border-primary/30 p-5 shadow-sm">
        <p>{PROFILE_LABELS.noProfileOwner}</p>
        {form(PROFILE_LABELS.createProfile)}
      </section>
    ) : (
      <p>{PROFILE_LABELS.noProfileOther}</p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted">{PROFILE_LABELS.introFor}</p>
      <h1 className="text-3xl font-bold text-primary">{name}</h1>
      {canEdit &&
        (editing ? (
          form(PROFILE_LABELS.saveName)
        ) : (
          <Button
            variant="outline"
            type="button"
            onClick={() => setEditing(true)}
            className="self-start"
          >
            {PROFILE_LABELS.editName}
          </Button>
        ))}
    </div>
  );
}
