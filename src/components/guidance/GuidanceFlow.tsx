"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  readDraft,
  removeDraft,
  writeDraft,
} from "@/components/resilience/draftStore";
import { Disclaimer } from "@/components/safety/Disclaimer";
import { EscalationNotice } from "@/components/safety/EscalationNotice";
import { GUIDANCE_LABELS } from "@/content/guidance-labels";
import { GuidanceResponse } from "./GuidanceResponse";
import type { GuidanceAnswer, PickCard } from "./types";

/**
 * The "What's happening?" flow (task 4.4, R7.1, R7.2, R7.4, R7.10, R7.13, E-6).
 *
 * - Pick a reviewed situation (the second tap from any screen), or write what is happening.
 * - The answer comes from POST /api/guidance and is drawn in the engine's order.
 * - When guidance is unavailable, the route still sends the safety response, and the screen says
 *   live guidance is unavailable. When the app cannot be reached at all, the screen draws the
 *   static urgent notice and the disclaimer itself.
 * - Typed words are kept on this device until an answer comes back (design "Drafts"). They are
 *   never logged; the route stores them only in the guidance log under row-level security.
 */
const DRAFT_KEY = "guidance:question";
const MAX_TEXT = 2000;
type Shown =
  | { state: "answer"; answer: GuidanceAnswer; note: string | null }
  | { state: "offline" }
  | { state: "not_member" };

export function GuidanceFlow({
  circleId,
  cards,
}: {
  circleId: string;
  cards: PickCard[];
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void readDraft<string>(DRAFT_KEY).then((saved) => {
      if (saved) setText((current) => current || saved);
    });
  }, []);
  // The answer replaces the form, so focus moves to it (WCAG 2.4.3).
  useEffect(() => {
    if (shown) resultRef.current?.focus();
  }, [shown]);

  async function ask(body: Record<string, unknown>) {
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch("/api/guidance", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ circleId, ...body }),
      });
      if (res.status === 401) {
        router.push(`/sign-in?returnTo=${encodeURIComponent("/guidance")}`);
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        status?: string;
        code?: string;
        response?: GuidanceAnswer;
      } | null;
      if (res.status === 404) setShown({ state: "not_member" });
      else if (res.status === 422) setProblem(GUIDANCE_LABELS.textTooLong);
      else if (data?.response && Array.isArray(data.response.items)) {
        setShown({
          state: "answer",
          answer: data.response,
          note: res.ok ? null : GUIDANCE_LABELS.unavailable,
        });
        await removeDraft(DRAFT_KEY);
      } else setShown({ state: "offline" });
    } catch {
      setShown({ state: "offline" });
    } finally {
      setBusy(false);
    }
  }

  function onWrite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const words = text.trim();
    if (!words) {
      setProblem(GUIDANCE_LABELS.textRequired);
      return;
    }
    if (words.length > MAX_TEXT) {
      setProblem(GUIDANCE_LABELS.textTooLong);
      return;
    }
    void ask({ mode: "free_text", text: words });
  }

  function startOver() {
    setShown(null);
    setText("");
  }

  if (shown)
    return (
      <div
        ref={resultRef}
        tabIndex={-1}
        className="flex flex-col gap-4 focus:outline-none"
      >
        {shown.state === "answer" && (
          <>
            {shown.note && (
              <p role="status" className="font-semibold">
                {shown.note}
              </p>
            )}
            <GuidanceResponse answer={shown.answer} />
          </>
        )}
        {shown.state === "offline" && (
          <>
            <EscalationNotice />
            <p role="alert">{GUIDANCE_LABELS.offline}</p>
            <Disclaimer />
          </>
        )}
        {shown.state === "not_member" && <p>{GUIDANCE_LABELS.notMember}</p>}
        <button
          type="button"
          onClick={startOver}
          className="inline-flex min-h-11 items-center justify-center self-start rounded-2xl border-2 border-primary px-4 font-semibold text-primary"
        >
          {GUIDANCE_LABELS.startOver}
        </button>
      </div>
    );

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="guidance-pick" className="flex flex-col gap-3">
        <h2 id="guidance-pick" className="text-xl font-bold text-primary">
          {GUIDANCE_LABELS.pickHeading}
        </h2>
        {cards.length === 0 ? (
          <p className="text-muted">{GUIDANCE_LABELS.noCards}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {cards.map((c) => (
              <li key={c.scenarioKey}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void ask({
                      mode: "scenario_card",
                      scenarioKey: c.scenarioKey,
                    })
                  }
                  className="card-surface flex min-h-14 w-full items-center text-left text-lg font-semibold text-primary disabled:opacity-70"
                >
                  {c.title}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form onSubmit={onWrite} noValidate className="flex flex-col gap-2">
        <h2 className="text-xl font-bold text-primary">
          {GUIDANCE_LABELS.writeHeading}
        </h2>
        <label htmlFor="guidance-text" className="font-medium">
          {GUIDANCE_LABELS.writeLabel}
        </label>
        <p id="guidance-text-help" className="text-sm text-muted">
          {GUIDANCE_LABELS.writeHelp}
        </p>
        <textarea
          id="guidance-text"
          value={text}
          maxLength={MAX_TEXT}
          rows={4}
          aria-describedby="guidance-text-help"
          aria-invalid={problem ? true : undefined}
          onChange={(e) => {
            setText(e.target.value);
            void writeDraft(DRAFT_KEY, e.target.value);
          }}
          className="min-h-24 w-full rounded-lg border border-border bg-surface p-3"
        />
        {problem && (
          <p role="alert" className="text-urgent">
            {problem}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="btn-primary"
        >
          {busy ? GUIDANCE_LABELS.asking : GUIDANCE_LABELS.writeButton}
        </button>
      </form>
    </div>
  );
}
