"use client";
import { useEffect, useState } from "react";
import { NEXT_LABELS as L } from "@/content/next-labels";
import { STANDARD_TEXTS } from "@/content/standard-texts";
import {
  comingDay,
  inLeadWindow,
  LEAD_MINUTES_DEFAULT,
  minutesLeftInShift,
  prepReminderVisible,
  type ShiftPrepStatus,
} from "@/lib/shift-prep";
import type { Prep, ShiftNext } from "@/server/shift-next";
/**
 * The shift screen's time-left line, the "Prepare for the next caregiver" task and the "Who is
 * with me next" card (task 3.12, R16.2 to R16.7, Property Z).
 *
 * - While the shift is on, one line says how much time is left in this shift and who is next
 *   (S-13: time left in this shift only). From the lead time it is highlighted.
 * - The preparation task, when the owner added it, is highlighted in its window and can be marked
 *   done or "not needed today". The reminder works only while the app is open (no notifications).
 * - The card shows the next caregiver's preferred name, relationship and a friendly line the
 *   caregiver can edit, with the "idea we are testing" line (R16.6). No email, no picture yet.
 */
const LEADS = [5, 10, 15, 20, 30, 45, 60];
export function ShiftNextPanel({
  data,
  startsAt,
  timeZone,
}: {
  data: ShiftNext;
  startsAt: string;
  timeZone: string;
}) {
  // Start from the server's clock, so the first client render matches it (no hydration mismatch).
  const [now, setNow] = useState(data.loadedAt);
  const [prep, setPrep] = useState<Prep | null>(data.prep);
  const [line, setLine] = useState(data.prep?.friendlyLine ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-US", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
    });
  const started = Date.parse(startsAt) <= now;
  // No time without its day: an unknown day shows no "coming" line at all (review on #140).
  const coming = data.next?.startsAt
    ? comingDay(now, Date.parse(data.next.startsAt), timeZone)
    : null;
  const left = started
    ? minutesLeftInShift(now, Date.parse(data.endsAt))
    : null;
  const lead = prep?.leadMinutes ?? LEAD_MINUTES_DEFAULT;
  const highlight =
    left !== null && inLeadWindow(now, Date.parse(data.endsAt), lead);
  const remind =
    prep !== null &&
    prepReminderVisible({
      now,
      endsAt: Date.parse(data.endsAt),
      leadMinutes: prep.leadMinutes,
      status: prep.status,
    });

  async function save(next: {
    status?: ShiftPrepStatus;
    friendlyLine?: string | null;
    leadMinutes?: number;
  }) {
    if (!prep) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/shift-prep", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          circleId: data.circleId,
          shiftId: data.shiftId,
          expectedVersion: prep.version,
          status: next.status ?? prep.status,
          friendlyLine:
            next.friendlyLine !== undefined
              ? next.friendlyLine
              : (prep.friendlyLine ?? null),
          leadMinutes: next.leadMinutes ?? prep.leadMinutes,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        status?: string;
        prep?: { version?: number };
      } | null;
      const version = body?.prep?.version;
      if (res.ok && body?.status === "ok" && version) {
        setPrep({
          version,
          status: next.status ?? prep.status,
          friendlyLine:
            next.friendlyLine !== undefined
              ? next.friendlyLine
              : prep.friendlyLine,
          leadMinutes: next.leadMinutes ?? prep.leadMinutes,
        });
        setMessage(L.saved);
      } else setMessage(res.status === 409 ? L.conflict : L.saveError);
    } catch {
      setMessage(L.saveError);
    } finally {
      setBusy(false);
    }
  }

  const nextName = data.next?.preferredName ?? null;
  return (
    <div className="flex flex-col gap-3">
      {left !== null && (
        <p
          className={
            highlight
              ? "rounded-2xl border-2 border-accent bg-accentbg p-3 font-semibold text-accent"
              : "font-semibold"
          }
        >
          {nextName
            ? L.timeLeft(L.duration(left), nextName)
            : `${L.timeLeftNoOne(L.duration(left))} ${L.noOneNext}`}
        </p>
      )}
      {left === null && !nextName && (
        <p className="text-muted">{L.noOneNext}</p>
      )}

      {prep && (
        <section
          aria-labelledby="prep-h"
          className={`card-surface flex flex-col gap-2 ${remind ? "border-2 border-accent" : ""}`}
        >
          <h2 id="prep-h" className="text-xl font-bold text-primary">
            {L.prepTitle}
          </h2>
          {remind && (
            <p role="status" className="font-semibold text-accent">
              {L.prepNow}
            </p>
          )}
          <p className="text-sm text-muted">{L.prepOnlyInApp}</p>
          {data.next && (
            <div className="flex flex-col gap-1 rounded-2xl border border-border p-3">
              <h3 className="font-bold">{L.cardTitle}</h3>
              <p className="text-lg">
                {L.cardIntro(data.next.preferredName, data.next.relationship)}
                {coming &&
                  data.next.startsAt &&
                  ` ${L.cardComing(data.next.preferredName, time(data.next.startsAt), coming)}`}
              </p>
              {prep.friendlyLine && (
                <p className="text-lg">{prep.friendlyLine}</p>
              )}
            </div>
          )}
          <p className="text-sm">{STANDARD_TEXTS.prepHypothesis.text}</p>
          {prep.status !== "pending" ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">
                {prep.status === "done"
                  ? L.prepStatusDone
                  : L.prepStatusNotNeeded}
              </p>
              {data.canUpdatePrep && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void save({ status: "pending" })}
                  className="inline-flex min-h-11 items-center rounded-2xl px-2 font-semibold text-primary underline"
                >
                  {L.prepUndo}
                </button>
              )}
            </div>
          ) : (
            <p className="text-muted">{L.prepPending}</p>
          )}
          {data.canUpdatePrep && (
            <>
              {prep.status === "pending" && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void save({ status: "done" })}
                    className="btn-primary"
                  >
                    {L.prepDone}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void save({ status: "not_needed" })}
                    className="inline-flex min-h-12 items-center rounded-2xl border-2 border-primary px-4 font-semibold text-primary"
                  >
                    {L.prepNotNeeded}
                  </button>
                </div>
              )}
              <label className="flex flex-col gap-1">
                <span className="font-medium">{L.lineLabel}</span>
                <input
                  type="text"
                  maxLength={200}
                  value={line}
                  onChange={(e) => setLine(e.target.value)}
                  className="min-h-11 rounded-lg border border-border bg-surface px-3"
                />
              </label>
              <button
                type="button"
                disabled={busy || line.trim() === (prep.friendlyLine ?? "")}
                onClick={() => void save({ friendlyLine: line.trim() || null })}
                className="inline-flex min-h-11 items-center justify-center self-start rounded-2xl border-2 border-primary px-4 font-semibold text-primary disabled:opacity-60"
              >
                {busy ? L.saving : L.lineSave}
              </button>
              <label className="flex flex-col gap-1">
                <span className="font-medium">{L.leadLabel}</span>
                <select
                  value={prep.leadMinutes}
                  disabled={busy}
                  onChange={(e) =>
                    void save({ leadMinutes: Number(e.target.value) })
                  }
                  className="min-h-11 rounded-lg border border-border bg-surface px-3"
                >
                  {[...new Set([...LEADS, prep.leadMinutes])]
                    .sort((a, b) => a - b)
                    .map((m) => (
                      <option key={m} value={m}>
                        {L.leadOption(m)}
                      </option>
                    ))}
                </select>
              </label>
            </>
          )}
          {message && (
            <p role="status" className="text-sm font-semibold">
              {message}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
