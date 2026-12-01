"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { TextField } from "@/components/auth/TextField";
import { RoleSelect } from "@/components/owner/RoleSelect";
import { useOwnerPost } from "@/components/owner/useOwnerPost";
import { Button } from "@/components/ui/button";
import {
  RECOMMENDATION_KINDS,
  RECOMMENDATION_LABELS as L,
} from "@/content/recommendation-labels";
import {
  EMPTY_SCHEDULE,
  ScheduleFields,
  scheduleBody,
  scheduleProblems,
  type ScheduleValues,
  focusFirstProblem,
  scheduleFieldIds,
} from "./ScheduleFields";

/**
 * An owner or family caregiver adds one item the care team recommended (R13.1). A family
 * caregiver's item is saved as proposed and waits for the owner. The owner also picks when it
 * happens, and the item goes straight into the plan (2026-11-29). Nothing here suggests text or fills anything in. What was
 * typed stays on the page after an error. One clientId per item, reused on a retry of the same
 * item (E-4); a changed form is a new item, so a retry never saves the old text (review on #114).
 */
export function RecommendationForm({
  circleId,
  today,
  isOwner,
}: {
  circleId: string;
  today: string;
  isOwner: boolean;
}) {
  const router = useRouter();
  const { post, busy, error } = useOwnerPost();
  const clientId = useRef<string | null>(null);
  // What the last attempt sent, without its clientId, to tell a retry from a changed item.
  const lastSent = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [by, setBy] = useState("");
  const [on, setOn] = useState("");
  const [schedule, setSchedule] = useState<ScheduleValues>(EMPTY_SCHEDULE);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  // The owner's item was saved but the confirm step failed, so it waits for a decision.
  const [notInPlan, setNotInPlan] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!kind) next.kind = L.kindRequired;
    if (title.trim() === "") next.title = L.titleRequired;
    if (by.trim() === "") next.by = L.byRequired;
    if (!on) next.on = L.onRequired;
    if (isOwner) Object.assign(next, scheduleProblems(schedule));
    setProblems(next);
    if (Object.keys(next).length > 0) {
      focusFirstProblem(next, [
        { key: "kind", id: "rec-kind" },
        { key: "title", id: "rec-title" },
        { key: "by", id: "rec-by" },
        { key: "on", id: "rec-on" },
        ...scheduleFieldIds("rec-new"),
      ]);
      return;
    }
    const item = {
      circleId,
      kind,
      title,
      details,
      clinicianName: by,
      recommendedOn: on,
      ...(isOwner ? scheduleBody(schedule) : {}),
    };
    const sending = JSON.stringify(item);
    if (sending !== lastSent.current) {
      clientId.current = crypto.randomUUID();
      lastSent.current = sending;
    }
    const data = await post("/api/recommendations", {
      ...item,
      clientId: clientId.current,
    });
    if (data) {
      clientId.current = null;
      lastSent.current = null;
      setNotInPlan(isOwner && data.confirmed === false);
      setKind("");
      setTitle("");
      setDetails("");
      setBy("");
      setOn("");
      setSchedule(EMPTY_SCHEDULE);
      setOpen(false);
      setSaved(true);
      router.refresh();
    }
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-2">
        {saved && (
          <p role="status" className="font-semibold">
            {notInPlan
              ? L.ownerSavedNotInPlan
              : isOwner
                ? L.ownerSaved
                : L.saved}
          </p>
        )}
        <Button
          variant="outline"
          type="button"
          className="self-start"
          onClick={() => {
            setSaved(false);
            setOpen(true);
          }}
        >
          {L.addButton}
        </Button>
      </div>
    );
  }
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-3 card-surface"
    >
      <h2 className="text-lg font-bold">{L.addHeading}</h2>
      <p className="text-base text-muted">{L.notForMedication}</p>
      <div className="flex flex-col gap-1">
        <label htmlFor="rec-kind" className="font-medium">
          {L.kindLabel}
        </label>
        <RoleSelect
          id="rec-kind"
          value={kind}
          aria-invalid={problems.kind ? true : undefined}
          aria-describedby={problems.kind ? "rec-kind-error" : undefined}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="" disabled>
            {L.chooseKind}
          </option>
          {RECOMMENDATION_KINDS.map((k) => (
            <option key={k} value={k}>
              {L.kinds[k]}
            </option>
          ))}
        </RoleSelect>
        {problems.kind && (
          <span id="rec-kind-error" className="text-base text-urgent">
            {problems.kind}
          </span>
        )}
      </div>
      <TextField
        id="rec-title"
        label={L.titleLabel}
        value={title}
        maxLength={120}
        error={problems.title}
        autoComplete="off"
        onChange={(e) => setTitle(e.target.value)}
      />
      <span className="-mt-2 text-base text-muted">{L.titleHelp}</span>
      <div className="flex flex-col gap-1">
        <label htmlFor="rec-details" className="font-medium">
          {L.detailsLabel}
        </label>
        <span id="rec-details-help" className="text-base text-muted">
          {L.detailsHelp}
        </span>
        <textarea
          id="rec-details"
          value={details}
          maxLength={2000}
          rows={4}
          aria-describedby="rec-details-help"
          onChange={(e) => setDetails(e.target.value)}
          className="min-h-24 w-full surface-tint rounded-xl border-2 border-primary/30 shadow-sm focus-visible:border-primary p-3"
        />
      </div>
      <TextField
        id="rec-by"
        label={L.byLabel}
        value={by}
        maxLength={120}
        error={problems.by}
        autoComplete="off"
        onChange={(e) => setBy(e.target.value)}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor="rec-on" className="font-medium">
          {L.onLabel}
        </label>
        <input
          id="rec-on"
          type="date"
          max={today}
          value={on}
          aria-invalid={problems.on ? true : undefined}
          aria-describedby={problems.on ? "rec-on-error" : undefined}
          onChange={(e) => setOn(e.target.value)}
          className="min-h-11 surface-tint rounded-xl border-2 border-primary/30 shadow-sm focus-visible:border-primary px-3"
        />
        {problems.on && (
          <span id="rec-on-error" className="text-base text-urgent">
            {problems.on}
          </span>
        )}
      </div>
      {isOwner && (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-lg font-bold">
            {L.ownerScheduleHeading}
          </legend>
          <p className="text-base text-muted">{L.ownerScheduleIntro}</p>
          <ScheduleFields
            idBase="rec-new"
            value={schedule}
            onChange={setSchedule}
            problems={problems}
            today={today}
          />
        </fieldset>
      )}
      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? L.saving : isOwner ? L.ownerSave : L.save}
        </Button>
        <Button variant="outline" type="button" onClick={() => setOpen(false)}>
          {L.cancel}
        </Button>
      </div>
    </form>
  );
}
