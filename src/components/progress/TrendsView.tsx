import Link from "next/link";
import { Suspense } from "react";
import { Icon, type IconName } from "@/components/icons";
import {
  DRAWER_SUMMARY_CLASS,
  EvidenceDrawer,
} from "@/components/progress/EvidenceDrawer";
import {
  BandBars,
  DailyBars,
  DayStrip,
  HeartStrip,
  TaskStrip,
} from "@/components/progress/charts/Charts";
import { PatternList } from "@/components/progress/PatternList";
import { RefreshTrends } from "@/components/progress/RefreshTrends";
import { formatDay, formatWrittenAt } from "@/components/progress/format";
import { RegenerateSummary } from "@/components/progress/RegenerateSummary";
import { TimesOfDay } from "@/components/progress/TimesOfDay";
import { TrendsLoading } from "@/components/progress/TrendsLoading";
import { TrendSection } from "@/components/progress/TrendSection";
import { Disclaimer } from "@/components/safety/Disclaimer";
import { EscalationNotice } from "@/components/safety/EscalationNotice";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import { LABELS, STANDARD_TEXTS } from "@/content/standard-texts";
import type { EvidenceEntry, ProgressData } from "@/server/progress";
import type { ChartData } from "@/server/trends/charts";
import type { NeedsChangeItem, TrendItem } from "@/server/trends/sections";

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
function WentWellItem({ item, chart }: { item: TrendItem; chart: ChartData }) {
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
        {item.key === "good_moments" && <HeartStrip chart={chart} />}
      </div>
    </li>
  );
}

/** Most notes shown under "Something else"; the rest are in the entries. */
const NOTES_SHOWN = 3;
function ChangeItem({
  item,
  canEditPlan,
  evidence,
  chart,
}: {
  item: NeedsChangeItem;
  canEditPlan: boolean;
  evidence: Record<string, EvidenceEntry>;
  chart: ChartData;
}) {
  // "Something else" is what the caregiver chose when none of the reasons fit. Where they also
  // wrote a note on that entry, the note is the context (Nishita, 2026-12-03). Newest first.
  const otherNotes = [...new Set(item.entryIds)]
    .flatMap((id) => evidence[id] ?? [])
    .filter((e) => e.note && e.reasonKeys?.includes("other"))
    .sort((a, b) => b.at.localeCompare(a.at));
  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-border p-3">
      <h3 className="text-lg font-bold">{item.title}</h3>
      <p>{item.text}</p>
      {chart.taskStrips[item.key] && (
        <TaskStrip marks={chart.taskStrips[item.key]} chart={chart} />
      )}
      <div>
        <h4 className="font-semibold">{L.inTheWayHeading}</h4>
        {item.reasons.length > 0 ? (
          <ul className="list-disc pl-5">
            {item.reasons.map((r) => (
              <li key={r}>
                {choiceLabel(r)}
                {r === "other" && otherNotes.length > 0 && (
                  <ul className="mt-1 flex flex-col gap-1 pl-1">
                    {otherNotes.slice(0, NOTES_SHOWN).map((e) => (
                      <li key={e.id} className="list-none">
                        <span>{`\u201c${e.note}\u201d`}</span>{" "}
                        <span className="text-sm text-muted">
                          {L.noteBy(e.recordedBy, formatDay(e.day))}
                        </span>
                      </li>
                    ))}
                    {otherNotes.length > NOTES_SHOWN && (
                      <li className="list-none text-sm text-muted">
                        {L.moreNotes(otherNotes.length - NOTES_SHOWN)}
                      </li>
                    )}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">{L.noReasonRecorded}</p>
        )}
      </div>
      {item.noSuggestion ? (
        <p className="font-semibold">
          {item.timeBound ? L.careTeamLineMeal : L.careTeamLine}
        </p>
      ) : (
        item.suggestion && (
          <div className="flex flex-col gap-2 rounded-2xl border border-accent/40 bg-accentbg/40 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <InfoLabel kind="suggestion" />
              {/* Only a suggestion the AI wrote; the fixed sentence (also as a fallback) has none. */}
              {item.suggestion.byAi && (
                <span className="inline-flex min-h-7 items-center rounded-full border border-primary/40 px-3 py-0.5 text-sm font-medium text-ink">
                  {L.aiChip}
                </span>
              )}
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
  const { sections: s, writtenAt } = await data.sections;
  const { evidence, timeZone } = data;
  const common = { evidence, timeZone };
  const src = s.sectionSources;
  return (
    <>
      {/* When the AI summary on screen was written; nothing for the fixed version, which is
          worked out fresh on every visit. The refresh shows in both. */}
      <div className="-mt-2 flex flex-col items-start text-sm text-muted">
        {writtenAt ? (
          <p>{L.writtenAt(formatWrittenAt(writtenAt, timeZone))}</p>
        ) : null}
        <RefreshTrends />
      </div>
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
            <DayStrip chart={data.charts} />
            {src.summary === "ai" && (
              <PatternList items={ok.inferences} {...common} />
            )}
          </>
        )}
      </TrendSection>
      <h2 className="-mb-2 text-xl font-bold">{L.highlightsTitle}</h2>
      <TrendSection
        title={L.timesOfDayTitle}
        state={s.timesOfDay}
        source={src.timesOfDay}
        {...common}
      >
        {(ok) => (
          <>
            {/* Words first, numbers one tap away (2026-12-03, Nishita's review: "not to show
                how many times", a report without explanation). The bars and the counts in words
                stay together in the drawer, so nothing there relies on color alone (A-3). */}
            <p className="text-lg">{ok.text}</p>
            <BandBars bands={ok.bands} />
            <details>
              <summary className={DRAWER_SUMMARY_CLASS}>{L.showAsList}</summary>
              <div className="mt-2">
                <TimesOfDay bands={ok.bands} busiest={ok.busiest} />
              </div>
            </details>
            {src.timesOfDay === "ai" && (
              <PatternList items={ok.inferences} {...common} />
            )}
          </>
        )}
      </TrendSection>
      {s.timesOfDay.status === "ok" && (
        <section
          className="card-surface flex flex-col gap-3"
          aria-label={L.dayByDayTitle}
        >
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold text-primary">
              {L.dayByDayTitle}
            </h2>
            <InfoLabel kind="recorded" />
          </div>
          <p className="text-lg">{L.dayByDayText}</p>
          <DailyBars chart={data.charts} />
        </section>
      )}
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
                  <WentWellItem key={i.key} item={i} chart={data.charts} />
                ))}
              </ul>
            )}
            {src.wentWell === "ai" && (
              <PatternList items={ok.inferences} {...common} />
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
                    evidence={evidence}
                    chart={data.charts}
                  />
                ))}
              </ul>
            )}
            {src.needsChange === "ai" && (
              <PatternList items={ok.inferences} {...common} />
            )}
          </>
        )}
      </TrendSection>
    </>
  );
}
