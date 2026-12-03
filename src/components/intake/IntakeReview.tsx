"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { INTAKE_LABELS as L } from "@/content/intake-labels";
import { ownerErrorText } from "@/content/owner-labels";
import {
  PROFILE_GROUPS,
  PROFILE_GROUP_LABELS,
  fieldLabel,
  type ProfileGroup,
} from "@/content/profile-labels";
import { ROUTINE_LABELS } from "@/content/routine-labels";
import { HOME_PATH } from "@/lib/home";
import type { DraftField, DraftRoutine } from "@/lib/intake-types";
async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  return { ok: res.ok && data?.status === "ok", data };
}
/**
 * The owner's review (R15.2, S-6). Draft details are ticked by default and confirmed together.
 * The owner reads each one first. Unticked details stay drafts and are used for nothing.
 * The routine is turned on in a separate step, because turning it on changes what every
 * caregiver sees.
 */
export function IntakeReview({
  circleId,
  drafts,
  routine,
  replacesActive,
  reviewPath = "/more/intake/review",
  afterPath = HOME_PATH,
}: {
  circleId: string;
  drafts: DraftField[];
  routine: DraftRoutine | null;
  replacesActive: boolean;
  /** This page's address, so the routine editor's Back can come back to it. */
  reviewPath?: string;
  /** Where the owner goes after confirming or turning the routine on: Today once step 1 is sent,
   *  the intake before that, because Today sends the owner there anyway (review on #113). */
  afterPath?: string;
}) {
  const router = useRouter();
  const [ticked, setTicked] = useState<Set<string>>(
    () => new Set(drafts.map((d) => d.id)),
  );
  const [busy, setBusy] = useState<"confirm" | "activate" | null>(null);
  const [fieldMessage, setFieldMessage] = useState<string | null>(null);
  const [fieldResult, setFieldResult] = useState<string | null>(null);
  const [routineMessage, setRoutineMessage] = useState<string | null>(null);
  const [routineResult, setRoutineResult] = useState<string | null>(null);
  async function confirm() {
    if (busy) return;
    if (ticked.size === 0) return setFieldMessage(L.nothingTicked);
    setBusy("confirm");
    setFieldMessage(null);
    try {
      const { ok, data } = await post("/api/intake/confirm", {
        circleId,
        fieldIds: [...ticked],
      });
      if (ok) {
        setFieldResult(
          `${L.confirmedDetail(Number(data?.confirmed ?? 0))} ${L.draftsLeft(Number(data?.draftsLeft ?? 0))}`,
        );
        // For now the owner lands on Today once the details are confirmed. The routine is turned
        // on from this screen later ("Review the drafts"), so it is not part of this step.
        router.push(afterPath);
      } else setFieldMessage(ownerErrorText(data?.code));
    } catch {
      setFieldMessage(ownerErrorText("SAVE_FAILED"));
    } finally {
      setBusy(null);
    }
  }
  async function activate() {
    if (busy || !routine) return;
    setBusy("activate");
    setRoutineMessage(null);
    try {
      const { ok, data } = await post("/api/intake/activate", {
        circleId,
        templateId: routine.templateId,
        expectedVersion: routine.version,
      });
      if (ok) {
        // Turning the routine on is the last setup step, so the owner goes on to Today, where the
        // tasks now show (2026-11-29). Draft details left, if any, stay under More.
        setRoutineResult(L.routineActivated);
        router.push(afterPath);
      } else setRoutineMessage(ownerErrorText(data?.code));
    } catch {
      setRoutineMessage(ownerErrorText("SAVE_FAILED"));
    } finally {
      setBusy(null);
    }
  }
  const groups = PROFILE_GROUPS.map((g) => ({
    group: g,
    items: drafts.filter((d) => d.group === g),
  })).filter((g) => g.items.length > 0);
  // A routine that is already on is not a draft any more. It stays visible only right after the
  // owner turned it on here, so the "turned on" message can show.
  const showRoutine =
    routine !== null && (!routine.isActive || routineResult !== null);
  return (
    <div className="flex flex-col gap-6">
      {/* Each part shows only when it has something to review. The owner's own answers are
          confirmed by the save, so "Profile details" is usually empty for the owner; it fills when
          a family caregiver sent answers or the owner's confirm did not run. */}
      {drafts.length === 0 && !showRoutine ? (
        <p className="card-surface">{L.reviewNone}</p>
      ) : null}
      {drafts.length > 0 || fieldResult ? (
        <section className="flex flex-col gap-3" aria-labelledby="fields-h">
          <h2 id="fields-h" className="text-2xl font-bold text-primary">
            {L.fieldsHeading}
          </h2>
          {fieldResult ? (
            <p role="status" className="card-surface font-semibold">
              {fieldResult}
            </p>
          ) : null}
          {groups.map(({ group, items }) => (
            <div
              key={group}
              role="group"
              aria-labelledby={`group-${group}`}
              className="card-surface flex flex-col gap-2"
            >
              <h3 id={`group-${group}`} className="text-lg font-bold">
                {PROFILE_GROUP_LABELS[group as ProfileGroup].title}
              </h3>
              {items.map((d) => (
                <label
                  key={d.id}
                  className="flex min-h-11 items-start gap-3 py-1"
                >
                  <input
                    type="checkbox"
                    checked={ticked.has(d.id)}
                    onChange={(e) =>
                      setTicked((s) => {
                        const next = new Set(s);
                        if (e.target.checked) next.add(d.id);
                        else next.delete(d.id);
                        return next;
                      })
                    }
                    className="mt-1 size-5 shrink-0"
                  />
                  <span className="flex flex-col">
                    <span className="font-semibold">
                      {fieldLabel(d.fieldKey)}
                    </span>
                    <span className="whitespace-pre-wrap">{d.value}</span>
                  </span>
                </label>
              ))}
            </div>
          ))}
          {fieldMessage ? (
            <p role="alert" className="font-semibold text-urgent">
              {fieldMessage}
            </p>
          ) : null}
          {drafts.length > 0 ? (
            <Button
              type="button"
              onClick={confirm}
              disabled={busy !== null}
              className="btn-primary self-start"
            >
              {busy === "confirm" ? L.confirming : L.confirmSelected}
            </Button>
          ) : null}
        </section>
      ) : null}
      {showRoutine && routine ? (
        <section className="flex flex-col gap-3" aria-labelledby="routine-h">
          <h2 id="routine-h" className="text-2xl font-bold text-primary">
            {L.routineReviewHeading}
          </h2>
          {routine ? (
            <div className="card-surface flex flex-col gap-3">
              <p className="font-bold">{routine.name}</p>
              {routine.tasks.length === 0 ? (
                <p>{ROUTINE_LABELS.empty}</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {routine.tasks.map((t) => (
                    <li key={t.id}>
                      <span className="font-semibold">{t.name}</span>
                      <span className="text-muted">
                        {" "}
                        · {ROUTINE_LABELS.groups[t.timeGroup]}
                        {t.dueTime ? ` · ${t.dueTime}` : ""}
                        {t.isMedicationRelated
                          ? ` · ${L.medicationReminderTag}`
                          : ""}
                      </span>
                      {t.details ? (
                        <span className="block whitespace-pre-wrap text-muted">
                          {t.details}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {routine.isActive ? (
                <p role="status" className="font-semibold">
                  {routineResult ?? L.routineAlreadyOn}
                </p>
              ) : (
                <>
                  <p>{L.routineReviewInactive}</p>
                  {replacesActive ? <p>{L.routineReviewReplaces}</p> : null}
                  {routineMessage ? (
                    <p role="alert" className="font-semibold text-urgent">
                      {routineMessage}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline">
                      <Link
                        href={`/more/intake/routine${reviewPath.slice("/more/intake/review".length)}`}
                      >
                        {L.routineEdit}
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      onClick={activate}
                      disabled={busy !== null || routine.tasks.length === 0}
                      className="btn-primary"
                    >
                      {busy === "activate"
                        ? L.routineActivating
                        : L.routineActivate}
                    </Button>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
