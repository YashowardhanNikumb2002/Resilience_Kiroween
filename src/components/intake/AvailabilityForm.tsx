"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { INTAKE_LABELS as L } from "@/content/intake-labels";
import { ownerErrorText } from "@/content/owner-labels";
import type { AvailabilitySlot } from "@/lib/intake-types";
const inputClass =
  "min-h-11 w-full surface-tint rounded-xl border-2 border-primary/30 px-3 py-2 shadow-sm focus-visible:border-primary";
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
type Slot = AvailabilitySlot & { key: string };
/** Each member's own days, hours and limits (R15.1). Saved with an explicit button. */
export function AvailabilityForm({
  circleId,
  initialSlots,
  initialLimits,
  initialVersion,
}: {
  circleId: string;
  initialSlots: AvailabilitySlot[];
  initialLimits: string;
  initialVersion: number | null;
}) {
  const [slots, setSlots] = useState<Slot[]>(() =>
    initialSlots.map((s) => ({ ...s, key: crypto.randomUUID() })),
  );
  const [limits, setLimits] = useState(initialLimits);
  const [version, setVersion] = useState(initialVersion);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const update = (key: string, patch: Partial<AvailabilitySlot>) => {
    setSaved(false);
    setSlots((l) => l.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  };
  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (slots.some((s) => s.days.length === 0 || !s.from || !s.to)) {
      setSaved(false);
      return setMessage(L.availabilityFix);
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/availability", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          circleId,
          daysAndHours: slots.map((s) => ({
            days: s.days,
            from: s.from,
            to: s.to,
          })),
          limits,
          expectedVersion: version,
        }),
      });
      const data = (await res.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      if (res.ok && data?.status === "ok") {
        setVersion(data.version as number);
        setSaved(true);
      } else {
        setSaved(false);
        setMessage(ownerErrorText(data?.code));
      }
    } catch {
      setMessage(ownerErrorText("SAVE_FAILED"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {slots.map((s, i) => (
        <div
          key={s.key}
          role="group"
          aria-labelledby={`${s.key}-h`}
          className="card-surface flex flex-col gap-3"
        >
          <h2 id={`${s.key}-h`} className="text-lg font-bold">
            {L.availabilitySlot(i + 1)}
          </h2>
          <fieldset className="flex flex-wrap gap-x-4">
            <legend className="mb-1 font-medium">{L.availabilityDays}</legend>
            {DAYS.map((d) => (
              <label key={d} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={s.days.includes(d)}
                  onChange={(e) =>
                    update(s.key, {
                      days: e.target.checked
                        ? [...s.days, d]
                        : s.days.filter((x) => x !== d),
                    })
                  }
                  className="size-5 shrink-0"
                />
                <span className="font-medium">{L.days[d]}</span>
              </label>
            ))}
          </fieldset>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${s.key}-from`} className="font-medium">
              {L.availabilityFrom}
            </label>
            <input
              id={`${s.key}-from`}
              type="time"
              value={s.from}
              onChange={(e) => update(s.key, { from: e.target.value })}
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${s.key}-to`} className="font-medium">
              {L.availabilityTo}
            </label>
            <input
              id={`${s.key}-to`}
              type="time"
              value={s.to}
              onChange={(e) => update(s.key, { to: e.target.value })}
              className={inputClass}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            className="self-start"
            onClick={() => {
              setSaved(false);
              setSlots((l) => l.filter((x) => x.key !== s.key));
            }}
          >
            {L.availabilityRemove}
          </Button>
        </div>
      ))}
      {slots.length < 14 ? (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() => {
            setSaved(false);
            setSlots((l) => [
              ...l,
              { key: crypto.randomUUID(), days: [], from: "", to: "" },
            ]);
          }}
        >
          {L.availabilityAdd}
        </Button>
      ) : null}
      <div className="flex flex-col gap-1">
        <label htmlFor="limits" className="font-bold">
          {L.limitsLabel}
        </label>
        <p id="limits-help" className="text-muted">
          {L.limitsHelp}
        </p>
        <textarea
          id="limits"
          rows={3}
          maxLength={500}
          value={limits}
          aria-describedby="limits-help"
          onChange={(e) => {
            setSaved(false);
            setLimits(e.target.value);
          }}
          className={inputClass}
        />
      </div>
      {message ? (
        <p role="alert" className="font-semibold text-urgent">
          {message}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="card-surface font-semibold">
          {L.availabilitySaved}{" "}
          <Link
            href="/today"
            className="inline-flex min-h-11 items-center text-primary underline"
          >
            {L.availabilityDone}
          </Link>
        </p>
      ) : null}
      <Button type="submit" disabled={busy} className="btn-primary self-start">
        {busy ? L.availabilitySaving : L.availabilitySave}
      </Button>
    </form>
  );
}
