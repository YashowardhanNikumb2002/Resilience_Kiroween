"use client";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { Disclaimer } from "@/components/safety/Disclaimer";
import { ContextUsedList } from "@/components/guidance/ContextUsedList";
import { SourceCitation } from "@/components/guidance/SourceCitation";
import type { GuidanceAnswer, GuidanceItem } from "@/components/guidance/types";
import { GUIDANCE_LABELS } from "@/content/guidance-labels";
import { MOMENT_LABELS } from "@/content/moment-labels";
import { LABELS, STANDARD_TEXTS } from "@/content/standard-texts";
/**
 * Up to three approved tips beside the moment (R14.5, R14.7, R7.2). The safety notice is not drawn
 * here: it is always at the top of the sheet, above every tip (Property K). Each tip shows its
 * source and review date, the card's uncertainty line and when to get help, then the line "Not
 * every idea works..." and the disclaimer. `tipTriedButton` links the tip; `didItHelp` sets the
 * outcome. The two sit side by side, never as cause and result (R7.11, R14.8).
 */
type Option = Extract<GuidanceItem, { kind: "option" }>;
const OUTCOMES = [
  "more_comfortable",
  "about_the_same",
  "more_upset",
  "not_sure",
] as const;
export function TipsPanel({
  answer,
  triedOptionId,
  outcome,
  busy,
  onTry,
  onClearTry,
  onOutcome,
}: {
  answer: GuidanceAnswer;
  triedOptionId: string | null;
  outcome: string | null;
  busy: boolean;
  onTry: (optionId: string) => void;
  onClearTry: () => void;
  onOutcome: (outcome: string) => void;
}) {
  const options = answer.items.filter((i): i is Option => i.kind === "option");
  const tried = options.find((o) => o.optionId === triedOptionId) ?? null;
  return (
    <section aria-labelledby="tips-h" className="flex flex-col gap-3">
      <h3 id="tips-h" className="text-lg font-bold text-primary">
        {MOMENT_LABELS.tipsHeading}
      </h3>
      {answer.items.map((item, i) => {
        switch (item.kind) {
          case "title":
            return (
              <p key={i} className="font-semibold">
                {item.text}
              </p>
            );
          case "explanation":
          case "no_match":
          case "general_only":
            return <p key={i}>{item.text}</p>;
          default:
            return null;
        }
      })}
      {options.length > 0 && (
        <ul className="flex flex-col gap-3">
          {options.map((o) => (
            <li key={o.optionId} className="card-surface flex flex-col gap-2">
              <InfoLabel kind="suggestion" />
              <p className="text-lg">{o.text}</p>
              {o.personal && (
                <div className="flex flex-col gap-1 rounded-2xl border border-border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <InfoLabel kind="recorded" />
                    <span className="text-sm text-muted">
                      {GUIDANCE_LABELS.forPerson}
                    </span>
                  </div>
                  <p>{o.personal.text}</p>
                </div>
              )}
              <SourceCitation source={o.source} />
              {triedOptionId === o.optionId ? null : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onTry(o.optionId)}
                  className="inline-flex min-h-11 items-center justify-center self-start rounded-2xl border-2 border-primary px-4 font-semibold text-primary disabled:opacity-70"
                >
                  {STANDARD_TEXTS.tipTriedButton.text}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {tried && (
        <div className="flex flex-col gap-2 rounded-2xl border-2 border-primary/40 p-4">
          <p>
            <span className="font-semibold">
              {STANDARD_TEXTS.tipTriedLine.text}
            </span>{" "}
            {tried.text}
          </p>
          <fieldset className="flex flex-col gap-1" disabled={busy}>
            <legend className="font-semibold">
              {STANDARD_TEXTS.didItHelp.text}
            </legend>
            {OUTCOMES.map((k) => (
              <label
                key={k}
                className="flex min-h-11 cursor-pointer items-center gap-3"
              >
                <input
                  type="radio"
                  name="moment-outcome"
                  checked={outcome === k}
                  onChange={() => onOutcome(k)}
                  className="size-5 shrink-0"
                />
                <span>{LABELS.abcOutcome[k]}</span>
              </label>
            ))}
          </fieldset>
          <button
            type="button"
            disabled={busy}
            onClick={onClearTry}
            className="inline-flex min-h-11 items-center self-start rounded-2xl px-2 font-semibold text-primary underline disabled:opacity-70"
          >
            {MOMENT_LABELS.clearTip}
          </button>
        </div>
      )}
      {answer.items.map((item, i) =>
        item.kind === "uncertainty" ? (
          <div key={i}>
            <h4 className="font-semibold">{GUIDANCE_LABELS.howSure}</h4>
            <p>{item.text}</p>
          </div>
        ) : item.kind === "seek_help" ? (
          <div key={i}>
            <h4 className="font-semibold">{GUIDANCE_LABELS.whenToGetHelp}</h4>
            <p>{item.text}</p>
          </div>
        ) : null,
      )}
      <p className="text-sm">{STANDARD_TEXTS.notEveryIdeaWorks.text}</p>
      <ContextUsedList refs={answer.contextRefs ?? []} />
      <Disclaimer />
    </section>
  );
}
