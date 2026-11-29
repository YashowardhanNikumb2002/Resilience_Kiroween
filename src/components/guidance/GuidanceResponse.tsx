import { Disclaimer } from "@/components/safety/Disclaimer";
import { EscalationNotice } from "@/components/safety/EscalationNotice";
import { GUIDANCE_LABELS } from "@/content/guidance-labels";
import { ContextUsedList } from "./ContextUsedList";
import { OptionCard } from "./OptionCard";
import type { GuidanceAnswer, GuidanceItem } from "./types";
/**
 * The guidance response (R7.2, R7.4, R7.8 to R7.10), in the order the engine built it. The urgent
 * notice, when present, is the engine's first item and is drawn by the static EscalationNotice, so
 * it shows the approved lines even if the item's own text were wrong. The disclaimer is always
 * drawn, whether or not the engine sent it.
 */
export function GuidanceResponse({ answer }: { answer: GuidanceAnswer }) {
  const items = answer.items;
  const options = items.filter(
    (i): i is Extract<GuidanceItem, { kind: "option" }> => i.kind === "option",
  );
  const blocks: React.ReactNode[] = [];
  let optionsShown = false;
  items.forEach((item, i) => {
    switch (item.kind) {
      case "escalation":
        blocks.push(<EscalationNotice key={i} />);
        break;
      case "title":
        blocks.push(
          <h2 key={i} className="text-2xl font-bold text-primary">
            {item.text}
          </h2>,
        );
        break;
      case "explanation":
      case "no_match":
        blocks.push(
          <p key={i} className="text-lg">
            {item.text}
          </p>,
        );
        break;
      case "option":
        if (!optionsShown) {
          optionsShown = true;
          blocks.push(
            <ul key={i} className="flex flex-col gap-3">
              {options.map((o) => (
                <OptionCard key={o.optionId} option={o} />
              ))}
            </ul>,
          );
        }
        break;
      case "general_only":
        blocks.push(
          <p key={i} className="text-muted">
            {item.text}
          </p>,
        );
        break;
      case "uncertainty":
        blocks.push(
          <div key={i} className="flex flex-col gap-1">
            <h3 className="font-semibold">{GUIDANCE_LABELS.howSure}</h3>
            <p>{item.text}</p>
          </div>,
        );
        break;
      case "seek_help":
        blocks.push(
          <div key={i} className="flex flex-col gap-1">
            <h3 className="font-semibold">{GUIDANCE_LABELS.whenToGetHelp}</h3>
            <p>{item.text}</p>
          </div>,
        );
        break;
      case "disclaimer":
        break;
    }
  });
  return (
    <div className="flex flex-col gap-4">
      {/* The engine always puts the notice first; if it is missing from item 0 but flagged, draw it. */}
      {answer.escalationFirst && items[0]?.kind !== "escalation" && (
        <EscalationNotice />
      )}
      {blocks}
      <ContextUsedList refs={answer.contextRefs} />
      <Disclaimer />
    </div>
  );
}
