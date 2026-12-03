import Link from "next/link";
import { Suspense } from "react";
import { Icon, type IconName } from "@/components/icons";
import { EvidenceDrawer } from "@/components/progress/EvidenceDrawer";
import { RegenerateSummary } from "@/components/progress/RegenerateSummary";
import { TimesOfDay } from "@/components/progress/TimesOfDay";
import { TrendsLoading } from "@/components/progress/TrendsLoading";
import { TrendSection } from "@/components/progress/TrendSection";
import { Disclaimer } from "@/components/safety/Disclaimer";
import { EscalationNotice } from "@/components/safety/EscalationNotice";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import { LABELS, STANDARD_TEXTS } from "@/content/standard-texts";
import type { ProgressData } from "@/server/progress";
import type {
  NeedsChangeItem,
  TrendInference,
  TrendItem,
} from "@/server/trends/sections";

type Trends = Extract<ProgressData, { view: "trends" }>;
const choiceLabel = (key: string) =>
  (LABELS.notDoneChoice as Record<string, string | undefined>)[key] ?? key;

/** The icon beside each "What went well" item, by item key (the smooth item is `smooth_<band>`). */
function wentWellIcon(key: string): IconName {
  if (key === "tasks_done") return "check";
  if (key === "own_choices") return "branch";
  if (key === "good_moments") return "heart";
  if (key === "after_tip") return "waves";
  if (key.startsWith("smooth_")) return "sun";
  return "check";
}

/**
 * One "What went well" item as in the mockup: a round icon badge on the left, the title and the
 * text beside it, and an optional small grey note. The icon is decorative; the title is the
 * item's heading. Items are separated by thin dividers in the list.
 */
function WentWellItem({ item }: { item: TrendItem }) {
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
      >
        <Icon name={wentWellIcon(item.key)} className="size-[22px]" />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="text-lg font-bold">{item.title}</h3>
        <p>{item.text}</p>
        {item.note && <p className="text-sm text-muted">{item.note}</p>}
      </div>
    </li>
  );
}

/**
 * The patterns the AI found and the server checked against the entries (R8.22 to R8.27), under
 * the AI text of the section they belong to. They sit inside that AI section, so its Pattern
 * noticed label, the AI chip and the AI label cover them. Each has its own "See the entries" for
 * the entries behind it. An inference never carries a Suggestion (R8.26).
 */
function Inferences({
  items,
  evidence,
  timeZone,
}: {
  items: TrendInference[] | undefined;
  evidence: Trends["evidence"];
  timeZone: string;
}) {
  if (!items || items.length === 0) return null;
  return (
    // No bullets: a bullet hung outside the text and did not line up with the card (2026-12-02).
    // Each pattern is a block aligned with the section text, marked by a thin bar on the left.
    <ul className="flex flex-col gap-3">
      {items.map((i) => (
        <li
          key={i.text}
          className="flex flex-col gap-1 border-l-4 border-primary/30 pl-3"
        >
          <p>{i.text}</p>
          <EvidenceDrawer
            entryIds={i.entryIds}
            evidence={evidence}
            timeZone={timeZone}
          />
        </li>
      ))}
    </ul>
  );
}

function ChangeItem({
  item,
  canEditPlan,
}: {
  item: NeedsChangeItem;
  canEditPlan: boolean;
}) {
  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-border p-3">
      <h3 className="text-lg font-bold">{item.title}</h3>
      <p>{item.text}</p>
      <div>
        <h4 className="font-semibold">{L.inTheWayHeading}</h4>
        {item.reasons.length > 0 ? (
          <ul className="list-disc pl-5">
            {item.reasons.map((r) => (
              <li key={r}>{choiceLabel(r)}</li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">{L.noReasonRecorded}</p>
        )}
      </div>
      {item.noSuggestion ? (
        <p className="font-semibold">{L.careTeamLine}</p>
      ) : (
        item.suggestion && (
          <div className="flex flex-col gap-2 rounded-2xl border border-accent/40 bg-accentbg/40 p-3">
            <div>
              <InfoLabel kind="suggestion" />
            </div>
            <p>{item.suggestion.text}</p>
            <p className="text-sm text-muted">
              {item.suggestion.source.kind === "card"
                ? L.suggestionSourceCard(item.suggestion.source.title)
                : L.suggestionSourceOwn}
            </p>
            <p className="text-sm text-muted">{L.suggestionUncertainty}</p>
            {canEditPlan && (
              <div className="flex flex-col gap-1">
                <Link href="/more/routine" className="btn-primary self-start">
                  {L.tryInPlan}
                </Link>
                <p className="text-sm text-muted">{L.tryInPlanHelp}</p>
              </div>
            )}
          </div>
        )
      )}
    </li>
  );
}

/**
 * The Trends screen for the owner and members with "Can see trends" (R8.13 to R8.21). Order:
 * the escalation notice when a red-flag rule matched an entry in the period, the week in short,
 * what went well, what might need a change, times of day, then the disclaimer and the trend note.
 * Nothing here writes: "Try this in the plan" only opens the routine (S-6).
 */
export function TrendsView({ data }: { data: Trends }) {
  const { evidence, timeZone } = data;
  return (
    <div className="flex flex-col gap-6">
      {data.escalationEntryIds.length > 0 && (
        <div className="flex flex-col gap-2">
          <EscalationNotice />
          <EvidenceDrawer
            entryIds={data.escalationEntryIds}
            evidence={evidence}
            timeZone={timeZone}
          />
        </div>
      )}
      {/* The escalation notice above, the disclaimer and the trend note show at once. The four
          sections wait for the AI week summary, with a loading card each. A new period gets
          new loading cards (the key). All four arrive together (R8.19, all or nothing). */}
      <Suspense key={data.days} fallback={<TrendsLoading days={data.days} />}>
        <TrendCards data={data} />
      </Suspense>
      {data.canRegenerate && <RegenerateSummary days={data.days} />}
      <Disclaimer />
      <p className="text-muted">{STANDARD_TEXTS.trendNote.text}</p>
    </div>
  );
}
/** The four sections, once the AI week summary (or the fixed-sentence version) is ready. */
async function TrendCards({ data }: { data: Trends }) {
  const s = await data.sections;
  const { evidence, timeZone } = data;
  const common = { evidence, timeZone };
  const src = s.sectionSources;
  return (
    <>
      <TrendSection
        title={L.summaryTitle(data.days)}
        state={s.summary}
        source={src.summary}
        evidenceLabel={L.evidenceSummaryBasedOn}
        {...common}
      >
        {(ok) => (
          <>
            <p className="text-lg">{ok.text}</p>
            {src.summary === "ai" && (
              <Inferences items={ok.inferences} {...common} />
            )}
          </>
        )}
      </TrendSection>
      <TrendSection
        title={L.wentWellTitle}
        state={s.wentWell}
        source={src.wentWell}
        {...common}
      >
        {(ok) => (
          <>
            {ok.items.length === 0 ? (
              <p>{L.nothingWentWell}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-primary/20">
                {ok.items.map((i) => (
                  <WentWellItem key={i.key} item={i} />
                ))}
              </ul>
            )}
            {src.wentWell === "ai" && (
              <Inferences items={ok.inferences} {...common} />
            )}
          </>
        )}
      </TrendSection>
      <TrendSection
        title={L.needsChangeTitle}
        state={s.needsChange}
        source={src.needsChange}
        {...common}
      >
        {(ok) => (
          <>
            {ok.items.length === 0 ? (
              <p>{L.nothingNeedsChange}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {ok.items.map((i) => (
                  <ChangeItem
                    key={i.key}
                    item={i}
                    canEditPlan={data.canEditPlan}
                  />
                ))}
              </ul>
            )}
            {src.needsChange === "ai" && (
              <Inferences items={ok.inferences} {...common} />
            )}
          </>
        )}
      </TrendSection>
      <TrendSection
        title={L.timesOfDayTitle}
        state={s.timesOfDay}
        source={src.timesOfDay}
        {...common}
      >
        {(ok) => (
          <>
            <TimesOfDay bands={ok.bands} busiest={ok.busiest} />
            <p>{ok.text}</p>
            {src.timesOfDay === "ai" && (
              <Inferences items={ok.inferences} {...common} />
            )}
          </>
        )}
      </TrendSection>
    </>
  );
}
