"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CONSENT_LABELS } from "@/content/owner-labels";
import { useOwnerPost } from "./useOwnerPost";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icons";

type DecisionMaker = keyof typeof CONSENT_LABELS.decisionMaker;
type Assent = keyof typeof CONSENT_LABELS.assent;

export type ConsentValues = {
  decisionMaker: DecisionMaker | null;
  assent: Assent | null;
  purposeCare: boolean;
  purposeGuidance: boolean;
  allowAi: boolean;
  allowTrends: boolean;
  consentDate: string;
};

/**
 * The owner records consent (R2.6, OD-29). AI assistance and trends start off. `version` is the
 * version of the current record the owner is looking at, or null when none exists, so a second
 * owner's save in between is caught (E-5). Entered values stay on the page after an error.
 */
export function ConsentForm({
  circleId,
  version,
  initial,
  today,
}: {
  circleId: string;
  version: number | null;
  initial: ConsentValues;
  today: string;
}) {
  const router = useRouter();
  const { post, busy, error } = useOwnerPost();
  const [v, setV] = useState(initial);
  const [problems, setProblems] = useState<{
    decisionMaker?: string;
    assent?: string;
    date?: string;
  }>({});
  const [saved, setSaved] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    const next = {
      decisionMaker: v.decisionMaker ? undefined : CONSENT_LABELS.chooseOne,
      assent: v.assent ? undefined : CONSENT_LABELS.chooseOne,
      date: v.consentDate ? undefined : CONSENT_LABELS.dateRequired,
    };
    setProblems(next);
    if (next.decisionMaker || next.assent || next.date) return;
    const data = await post("/api/consent", {
      circleId,
      expectedVersion: version,
      decisionMaker: v.decisionMaker,
      assent: v.assent,
      purposeCare: v.purposeCare,
      purposeGuidance: v.purposeGuidance,
      allowAi: v.allowAi,
      allowTrends: v.allowTrends,
      consentDate: v.consentDate,
    });
    if (data) {
      setSaved(true);
      router.refresh();
    }
  }

  const box = "flex min-h-11 items-start gap-3 py-1";
  const check = "mt-0.5 h-6 w-6 shrink-0";
  // A tappable card per optional choice. The ring turns purple when the box inside is checked.
  const optionCard =
    "flex cursor-pointer items-start gap-3 rounded-3xl border-2 border-primary/20 bg-surface p-4 shadow-card transition duration-200 hover:border-primary/40 has-[:checked]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary";

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-1">
        <legend className="text-2xl font-bold text-primary">
          {CONSENT_LABELS.decisionMakerLegend}
        </legend>
        {(Object.keys(CONSENT_LABELS.decisionMaker) as DecisionMaker[]).map(
          (k) => (
            <label key={k} className={box}>
              <input
                type="radio"
                name="decisionMaker"
                className={check}
                checked={v.decisionMaker === k}
                onChange={() => setV({ ...v, decisionMaker: k })}
              />
              <span>{CONSENT_LABELS.decisionMaker[k]}</span>
            </label>
          ),
        )}
        {problems.decisionMaker && (
          <p className="text-base text-urgent">{problems.decisionMaker}</p>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className="text-2xl font-bold text-primary">
          {CONSENT_LABELS.assentLegend}
        </legend>
        <p className="text-base text-muted">{CONSENT_LABELS.assentHelp}</p>
        {(Object.keys(CONSENT_LABELS.assent) as Assent[]).map((k) => (
          <label key={k} className={box}>
            <input
              type="radio"
              name="assent"
              className={check}
              checked={v.assent === k}
              onChange={() => setV({ ...v, assent: k })}
            />
            <span>{CONSENT_LABELS.assent[k]}</span>
          </label>
        ))}
        {problems.assent && (
          <p className="text-base text-urgent">{problems.assent}</p>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className="text-2xl font-bold text-primary">
          {CONSENT_LABELS.purposesLegend}
        </legend>
        <label className={box}>
          <input
            type="checkbox"
            className={check}
            checked={v.purposeCare}
            onChange={(e) => setV({ ...v, purposeCare: e.target.checked })}
          />
          <span>{CONSENT_LABELS.purposeCare}</span>
        </label>
        <label className={box}>
          <input
            type="checkbox"
            className={check}
            checked={v.purposeGuidance}
            onChange={(e) => setV({ ...v, purposeGuidance: e.target.checked })}
          />
          <span>{CONSENT_LABELS.purposeGuidance}</span>
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-2xl font-bold text-primary">
          {CONSENT_LABELS.optionalLegend}
        </legend>
        <label className={optionCard}>
          <input
            type="checkbox"
            className={check}
            checked={v.allowAi}
            aria-describedby="consent-ai-help consent-ai-note"
            onChange={(e) => setV({ ...v, allowAi: e.target.checked })}
          />
          <span className="flex min-w-0 flex-col gap-1">
            <span className="font-semibold">{CONSENT_LABELS.aiAssistance}</span>
            <span id="consent-ai-help" className="text-base text-muted">
              {CONSENT_LABELS.aiAssistanceHelp}
            </span>
            <span
              id="consent-ai-note"
              className="mt-2 flex gap-2 rounded-xl border border-primary/20 bg-primary/10 p-3 text-base text-ink"
            >
              <Icon
                name="info"
                className="mt-0.5 size-4 shrink-0 text-primary"
              />
              <span>{CONSENT_LABELS.aiAssistanceChoiceNote}</span>
            </span>
          </span>
        </label>
        <label className={optionCard}>
          <input
            type="checkbox"
            className={check}
            checked={v.allowTrends}
            aria-describedby="consent-trends-help"
            onChange={(e) => setV({ ...v, allowTrends: e.target.checked })}
          />
          <span className="flex min-w-0 flex-col gap-1">
            <span className="font-semibold">{CONSENT_LABELS.trends}</span>
            <span id="consent-trends-help" className="text-base text-muted">
              {CONSENT_LABELS.trendsHelp}
            </span>
          </span>
        </label>
      </fieldset>

      <div className="flex flex-col gap-1">
        <label htmlFor="consent-date" className="font-medium">
          {CONSENT_LABELS.dateLabel}
        </label>
        <input
          id="consent-date"
          type="date"
          max={today}
          value={v.consentDate}
          aria-invalid={problems.date ? true : undefined}
          onChange={(e) => setV({ ...v, consentDate: e.target.value })}
          className="min-h-11 surface-tint rounded-xl border-2 border-primary/30 shadow-sm focus-visible:border-primary px-3"
        />
        {problems.date && (
          <p className="text-base text-urgent">{problems.date}</p>
        )}
      </div>

      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
      <p role="status">{saved ? CONSENT_LABELS.saved : null}</p>
      <Button type="submit" disabled={busy}>
        {busy ? CONSENT_LABELS.saving : CONSENT_LABELS.save}
      </Button>
    </form>
  );
}
