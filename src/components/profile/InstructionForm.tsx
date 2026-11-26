"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TextField } from "@/components/auth/TextField";
import { RoleSelect } from "@/components/owner/RoleSelect";
import { useOwnerPost } from "@/components/owner/useOwnerPost";
import {
  INSTRUCTION_KIND_LABELS,
  INSTRUCTION_KINDS,
  INSTRUCTION_LABELS,
} from "@/content/profile-labels";

export type InstructionValues = {
  id: string;
  kind: string;
  title: string;
  details: string;
  recommendedBy: string;
  recommendedOn: string;
  version: number;
};

/**
 * Owner enters or edits one item in the clinician and care team section (R3.5, S-10). It needs
 * who recommended the item and when, and the app records who confirmed it. Nothing here suggests
 * text or fills anything in for the owner. Entered values stay on the page after an error.
 */
export function InstructionForm({
  circleId,
  initial,
  today,
}: {
  circleId: string;
  initial?: InstructionValues;
  today: string;
}) {
  const router = useRouter();
  const { post, busy, error } = useOwnerPost();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(initial?.kind ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [details, setDetails] = useState(initial?.details ?? "");
  const [by, setBy] = useState(initial?.recommendedBy ?? "");
  const [on, setOn] = useState(initial?.recommendedOn ?? "");
  const [problems, setProblems] = useState<Record<string, string>>({});

  const idBase = `instruction-${initial?.id ?? "new"}`;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!kind) next.kind = INSTRUCTION_LABELS.chooseKind;
    if (title.trim() === "") next.title = INSTRUCTION_LABELS.titleRequired;
    if (details.trim() === "")
      next.details = INSTRUCTION_LABELS.detailsRequired;
    if (by.trim() === "") next.by = INSTRUCTION_LABELS.recommendedByRequired;
    if (!on) next.on = INSTRUCTION_LABELS.recommendedOnRequired;
    setProblems(next);
    if (Object.keys(next).length > 0) return;
    const data = await post("/api/profile/instructions", {
      circleId,
      instructionId: initial?.id ?? null,
      kind,
      title,
      details,
      recommendedBy: by,
      recommendedOn: on,
      expectedVersion: initial?.version ?? null,
    });
    if (data) {
      setOpen(false);
      if (!initial) {
        setKind("");
        setTitle("");
        setDetails("");
        setBy("");
        setOn("");
      }
      router.refresh();
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 min-w-11 self-start rounded-lg border border-border px-4 font-medium"
      >
        {initial ? INSTRUCTION_LABELS.edit : INSTRUCTION_LABELS.addButton}
      </button>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3"
    >
      <h3 className="font-semibold">
        {initial
          ? INSTRUCTION_LABELS.editHeading
          : INSTRUCTION_LABELS.addHeading}
      </h3>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${idBase}-kind`} className="font-medium">
          {INSTRUCTION_LABELS.kindLabel}
        </label>
        <RoleSelect
          id={`${idBase}-kind`}
          value={kind}
          aria-invalid={problems.kind ? true : undefined}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="" disabled>
            {INSTRUCTION_LABELS.chooseKind}
          </option>
          {INSTRUCTION_KINDS.map((k) => (
            <option key={k} value={k}>
              {INSTRUCTION_KIND_LABELS[k]}
            </option>
          ))}
        </RoleSelect>
        {problems.kind && (
          <span className="text-sm text-urgent">{problems.kind}</span>
        )}
      </div>
      <TextField
        id={`${idBase}-title`}
        label={INSTRUCTION_LABELS.titleLabel}
        value={title}
        maxLength={120}
        error={problems.title}
        autoComplete="off"
        onChange={(e) => setTitle(e.target.value)}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${idBase}-details`} className="font-medium">
          {INSTRUCTION_LABELS.detailsLabel}
        </label>
        <span id={`${idBase}-details-help`} className="text-sm text-muted">
          {INSTRUCTION_LABELS.detailsHelp}
        </span>
        <textarea
          id={`${idBase}-details`}
          value={details}
          maxLength={2000}
          rows={4}
          aria-describedby={`${idBase}-details-help`}
          aria-invalid={problems.details ? true : undefined}
          onChange={(e) => setDetails(e.target.value)}
          className="min-h-24 w-full rounded-lg border border-border bg-surface p-3"
        />
        {problems.details && (
          <span className="text-sm text-urgent">{problems.details}</span>
        )}
      </div>
      <TextField
        id={`${idBase}-by`}
        label={INSTRUCTION_LABELS.recommendedByLabel}
        value={by}
        maxLength={120}
        error={problems.by}
        autoComplete="off"
        onChange={(e) => setBy(e.target.value)}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${idBase}-on`} className="font-medium">
          {INSTRUCTION_LABELS.recommendedOnLabel}
        </label>
        <input
          id={`${idBase}-on`}
          type="date"
          max={today}
          value={on}
          aria-invalid={problems.on ? true : undefined}
          onChange={(e) => setOn(e.target.value)}
          className="min-h-11 rounded-lg border border-border bg-surface px-3"
        />
        {problems.on && (
          <span className="text-sm text-urgent">{problems.on}</span>
        )}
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
          {busy ? INSTRUCTION_LABELS.saving : INSTRUCTION_LABELS.save}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-11 min-w-11 rounded-lg border border-border px-4 font-medium"
        >
          {INSTRUCTION_LABELS.cancel}
        </button>
      </div>
    </form>
  );
}
