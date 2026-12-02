"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useOwnerPost } from "@/components/owner/useOwnerPost";
import { Button } from "@/components/ui/button";
import {
  EMPTY_SCHEDULE,
  ScheduleFields,
  scheduleBody,
  scheduleProblems,
  type ScheduleValues,
  focusFirstProblem,
  scheduleFieldIds,
} from "./ScheduleFields";
import {
  RECOMMENDATION_KINDS,
  RECOMMENDATION_LABELS as L,
  type RecommendationKind,
} from "@/content/recommendation-labels";

export type RecommendationView = {
  id: string;
  kind: string;
  title: string;
  details: string | null;
  clinicianName: string;
  recommendedOnText: string;
  status: "proposed" | "confirmed" | "declined";
  /** Lines such as "Entered by Sam, Nov 28, 2026", built on the server. */
  lines: string[];
  version: number;
};

/**
 * One item from the care team. A proposed item is confirmed or declined by the owner only
 * (2026-11-29); a family caregiver sees that it waits for the owner. Confirming asks for the time of day first (R13.4, G22) and then makes
 * a plan task. A declined item stays in the list with who declined it and when (R13.8).
 * Status is written as words, never color alone (R13.6).
 */
export function RecommendationCard({
  item,
  canDecide,
  today,
}: {
  item: RecommendationView;
  canDecide: boolean;
  today: string;
}) {
  const router = useRouter();
  const { post, busy, error, setError } = useOwnerPost();
  const [mode, setMode] = useState<"idle" | "confirm" | "decline">("idle");
  const [schedule, setSchedule] = useState<ScheduleValues>(EMPTY_SCHEDULE);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const kindLabel = (RECOMMENDATION_KINDS as readonly string[]).includes(
    item.kind,
  )
    ? L.kinds[item.kind as RecommendationKind]
    : item.kind;

  async function decide(body: Record<string, unknown>) {
    const data = await post(`/api/recommendations/${item.id}/decide`, {
      ...body,
      expectedVersion: item.version,
    });
    if (data) {
      setMode("idle");
      router.refresh();
    }
  }

  function onConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = scheduleProblems(schedule);
    setProblems(next);
    if (Object.keys(next).length > 0) {
      focusFirstProblem(next, scheduleFieldIds(id));
      return;
    }
    void decide({ decision: "confirm", ...scheduleBody(schedule) });
  }

  const statusText =
    item.status === "confirmed"
      ? L.inPlan
      : item.status === "declined"
        ? L.declinedNote
        : L.notInPlanYet;
  const id = `rec-${item.id}`;
  return (
    <article className="card-surface flex flex-col gap-2" aria-labelledby={id}>
      <span className="text-base font-semibold text-muted">{kindLabel}</span>
      <h3 id={id} className="text-lg font-bold">
        {item.title}
      </h3>
      <p className="font-semibold">
        {L.recommendedLine(item.clinicianName, item.recommendedOnText)}
      </p>
      {item.details && <p className="whitespace-pre-wrap">{item.details}</p>}
      {item.lines.map((line) => (
        <p key={line} className="text-base text-muted">
          {line}
        </p>
      ))}
      <p className="text-base font-semibold">{statusText}</p>
      {!canDecide && item.status === "proposed" ? (
        <p className="text-base">{L.waitingForOwner}</p>
      ) : null}

      {canDecide && item.status === "proposed" && mode === "idle" && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => {
              setError(null);
              setMode("confirm");
            }}
          >
            {L.confirmButton}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setError(null);
              setMode("decline");
            }}
          >
            {L.declineButton}
          </Button>
        </div>
      )}

      {mode === "decline" && (
        <div
          className="flex flex-col gap-2"
          role="group"
          aria-label={L.declineAsk}
        >
          <p className="font-semibold">{L.declineAsk}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={busy}
              onClick={() => void decide({ decision: "decline" })}
            >
              {busy ? L.declining : L.declineYes}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setMode("idle")}
            >
              {L.declineNo}
            </Button>
          </div>
        </div>
      )}

      {mode === "confirm" && (
        <form onSubmit={onConfirm} noValidate className="flex flex-col gap-3">
          <h4 className="text-lg font-bold">{L.confirmHeading}</h4>
          <p className="text-base text-muted">{L.confirmIntro}</p>
          <ScheduleFields
            idBase={id}
            value={schedule}
            onChange={setSchedule}
            problems={problems}
            today={today}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? L.confirmSaving : L.confirmSave}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setMode("idle")}
            >
              {L.cancel}
            </Button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
    </article>
  );
}
