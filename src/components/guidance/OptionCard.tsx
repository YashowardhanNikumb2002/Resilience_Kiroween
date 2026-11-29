import { InfoLabel } from "@/components/safety/InfoLabel";
import { GUIDANCE_LABELS } from "@/content/guidance-labels";
import { SourceCitation } from "./SourceCitation";
import type { GuidanceItem } from "./types";
/**
 * One option (R7.2): labelled Suggestion, with its source and review date. A line built from the
 * person's profile is labelled Recorded, so a caregiver can tell library text from what someone in
 * the circle wrote down (S-5).
 */
export function OptionCard({
  option,
}: {
  option: Extract<GuidanceItem, { kind: "option" }>;
}) {
  return (
    <li className="card-surface flex flex-col gap-2">
      <InfoLabel kind="suggestion" />
      <p className="text-lg">{option.text}</p>
      {option.personal && (
        <div className="flex flex-col gap-1 rounded-2xl border border-border p-3">
          <div className="flex flex-wrap items-center gap-2">
            <InfoLabel kind="recorded" />
            <span className="text-sm text-muted">
              {GUIDANCE_LABELS.forPerson}
            </span>
          </div>
          <p>{option.personal.text}</p>
        </div>
      )}
      <SourceCitation source={option.source} />
    </li>
  );
}
