import "server-only";
import {
  PROGRESS_LABELS as L,
  PROGRESS_MINIMUM_ENTRIES,
  TREND_ITEMS_MAX,
  type TimeBandKey,
} from "@/content/progress-labels";
import { BEHAVIOR_TAGS, type NotDoneChoice } from "@/content/standard-texts";
import type { WeekFacts } from "./facts";
import { selectNeedsChange } from "./select";

/**
 * The sections of the Trends screen, in one shape for both versions (task 5.2, R8.14 to R8.19):
 * - `source: "fixed"`: fixed sentences built here from the facts (R8.19). Built in this task.
 * - `source: "ai"`: the same shape from the AI call after its validator (task 5.3,
 *   `week-summary.ts` and `validate.ts`).
 * The screen renders whichever it gets, and shows the "Written by AI" chip and the AI label only
 * for `"ai"`. Numbers that decide what shows (minimums, the items to change, the time-of-day
 * counts) always come from code, never from the model.
 *
 * Texts may hold `{person}` and `{task:<key>}` placeholders until `fillTrendSections()` runs.
 */
export type TrendSource = "fixed" | "ai";
export type SectionState<T> =
  { status: "not_enough" } | ({ status: "ok"; entryIds: string[] } & T);
export type TrendItem = {
  key: string;
  title: string;
  text: string;
  /**
   * An optional small grey line under the text. The AI version may carry one too. The
   * "what matters to me" quote under "Own choices" is never produced here or by AI: the server
   * adds it in `fillTrendSections()` from the profile, after the AI boundary.
   */
  note?: string;
  entryIds: string[];
};
export type TrendSuggestion = {
  text: string;
  source:
    { kind: "own_pattern" } | { kind: "card"; cardId: string; title: string };
  /** True when the AI wrote this suggestion; false for the fixed sentence (also as a fallback). */
  byAi: boolean;
};
export type NeedsChangeItem = TrendItem & {
  /** Clinician-recommended or medication task: only the care-team line (R8.16). */
  noSuggestion: boolean;
  /** A meal or rest: the care-team line has no "if it continues" (Nishita, round 2). */
  timeBound?: boolean;
  reasons: NotDoneChoice[];
  suggestion: TrendSuggestion | null;
};
/**
 * A pattern the AI found and the server verified (task 5.3, R8.22 to R8.27). Shown only under its
 * own section's AI text, never with a Suggestion; the fixed version never has one.
 */
export type TrendInference = {
  text: string;
  entryIds: string[];
  /** What the pattern is based on, in words built by code from the checked claim (claim-words.ts). */
  basis: string[];
};
type WithInferences = { inferences?: TrendInference[] };
export type TimeBand = {
  group: TimeBandKey;
  good: number;
  hard: number;
  notDone: number;
  entryIds: string[];
};
export type TrendSectionKey =
  "summary" | "wentWell" | "needsChange" | "timesOfDay";
export const TREND_SECTION_KEYS: readonly TrendSectionKey[] = [
  "summary",
  "wentWell",
  "needsChange",
  "timesOfDay",
];
export type TrendSections = {
  /** "ai" when the whole screen is the AI version (task 5.3, R8.19, all or nothing). */
  source: TrendSource;
  /**
   * Who wrote each section. Since R8.19 (all or nothing, 2026-12-02) every section has the same
   * value as `source`: the screen never mixes AI text and fixed sentences. The screen shows the
   * AI chip and label only on a section marked "ai" that has enough entries.
   */
  sectionSources: Record<TrendSectionKey, TrendSource>;
  summary: SectionState<{ text: string } & WithInferences>;
  wentWell: SectionState<{ items: TrendItem[] } & WithInferences>;
  needsChange: SectionState<{ items: NeedsChangeItem[] } & WithInferences>;
  timesOfDay: SectionState<
    {
      bands: TimeBand[];
      busiest: TimeBandKey | null;
      text: string;
    } & WithInferences
  >;
};

const S = L.sentences;
const BANDS: TimeBandKey[] = ["morning", "afternoon", "evening"];
const tagOf = (key: string) =>
  (
    BEHAVIOR_TAGS as Record<
      string,
      { label: string; polarity: string } | undefined
    >
  )[key];
const enough = (n: number) => n >= PROGRESS_MINIMUM_ENTRIES;
const join = (...parts: (string | null | false)[]) =>
  parts.filter(Boolean).join(" ");

/** The time-of-day counts. Shared by both versions: the AI only words them. */
export function timeBands(facts: WeekFacts): {
  bands: TimeBand[];
  placed: number;
} {
  let placed = 0;
  const bands = BANDS.map((group) => {
    const moments = facts.moments.filter((m) => m.timeGroup === group);
    const days = facts.tasks
      .filter((t) => t.timeGroup === group)
      .flatMap((t) => t.days);
    placed += moments.length + days.length;
    const notDone = days.filter((d) => d.notDone);
    const good = moments.filter((m) => m.kind === "good");
    const hard = moments.filter((m) => m.kind === "hard");
    return {
      group,
      good: good.length,
      hard: hard.length,
      notDone: notDone.length,
      entryIds: [
        ...hard.map((m) => m.entryId),
        ...good.map((m) => m.entryId),
        ...notDone.flatMap((d) => d.entryIds),
      ],
    };
  });
  return { bands, placed };
}

/** The band with the most hard moments and tasks not done, if one has more than the others. */
export function busiestBand(bands: TimeBand[]): TimeBandKey | null {
  const load = bands.map((b) => ({ group: b.group, n: b.hard + b.notDone }));
  const max = Math.max(...load.map((b) => b.n));
  const top = load.filter((b) => b.n === max);
  return max > 0 && top.length === 1 ? top[0].group : null;
}

/** The fixed-sentence version of every section (R8.19). Text keeps its placeholders. */
export function fixedSections(facts: WeekFacts): TrendSections {
  const taskDays = facts.tasks.flatMap((t) => t.days);
  const taskEntryIds = taskDays.flatMap((d) => d.entryIds);
  const momentIds = facts.moments.map((m) => m.entryId);
  const recorded = taskEntryIds.length + facts.moments.length;

  const completedDays = taskDays.filter((d) => d.completed);
  const ownChoiceDays = taskDays.filter((d) => d.ownChoice && !d.completed);
  const good = facts.moments.filter((m) => m.kind === "good");
  const hard = facts.moments.filter((m) => m.kind === "hard");
  const calmerAfterTip = hard.filter(
    (m) => m.tipTried && m.outcome === "more_comfortable",
  );
  const selected = selectNeedsChange(facts);

  // ---- The week in short ----
  const summary: TrendSections["summary"] = enough(recorded)
    ? {
        status: "ok",
        entryIds: [...taskEntryIds, ...momentIds],
        text: join(
          taskDays.length > 0 &&
            S.tasksDone(completedDays.length, taskDays.length),
          ownChoiceDays.length > 0 && S.ownChoices(ownChoiceDays.length),
          facts.moments.length > 0 && S.moments(good.length, hard.length),
          calmerAfterTip.length > 0 && S.calmerAfterTip(calmerAfterTip.length),
          selected.length > 0 && S.needsChangeCount(selected.length),
        ),
      }
    : { status: "not_enough" };

  // ---- What went well ----
  const { bands, placed } = timeBands(facts);
  const wellItems: TrendItem[] = [];
  if (completedDays.length > 0) {
    const steady = facts.tasks
      .filter((t) => t.days.length >= 2 && t.days.every((d) => d.completed))
      .sort((a, b) => b.days.length - a.days.length)[0];
    wellItems.push({
      key: "tasks_done",
      title: S.tasksDoneTitle,
      text: join(
        S.tasksDoneItem(completedDays.length),
        steady ? S.allRecordedDays(steady.taskKey, steady.days.length) : null,
      ),
      entryIds: completedDays.flatMap((d) => d.entryIds),
    });
  }
  if (good.length > 0) {
    const tagCounts = new Map<string, number>();
    for (const m of good)
      for (const t of m.tagKeys)
        if (tagOf(t)?.polarity === "positive")
          tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
    const top = [...tagCounts.entries()].sort(
      ([a, na], [b, nb]) => nb - na || a.localeCompare(b),
    )[0];
    wellItems.push({
      key: "good_moments",
      title: S.goodMomentsTitle,
      text: join(
        S.goodMomentsItem(good.length),
        top && top[1] > 1 ? S.mostOften(tagOf(top[0])!.label) : null,
      ),
      entryIds: good.map((m) => m.entryId),
    });
  }
  if (calmerAfterTip.length > 0)
    wellItems.push({
      key: "after_tip",
      title: S.afterTipTitle,
      text: S.calmerAfterTip(calmerAfterTip.length),
      note: S.afterTipNote,
      entryIds: calmerAfterTip.map((m) => m.entryId),
    });
  if (ownChoiceDays.length > 0)
    wellItems.push({
      key: "own_choices",
      title: S.ownChoicesTitle,
      text: S.ownChoices(ownChoiceDays.length),
      entryIds: ownChoiceDays.flatMap((d) => d.entryIds),
    });
  const smooth = bands
    .map((b) => ({
      b,
      done: facts.tasks
        .filter((t) => t.timeGroup === b.group)
        .flatMap((t) => t.days)
        .filter((d) => d.completed),
    }))
    .filter(
      ({ b, done }) => done.length >= 2 && b.hard === 0 && b.notDone === 0,
    )
    .sort((x, y) => y.done.length - x.done.length)[0];
  if (smooth)
    wellItems.push({
      key: `smooth_${smooth.b.group}`,
      title: S.smoothTitle,
      text: S.smoothBand(S.bandInText[smooth.b.group], smooth.done.length),
      entryIds: smooth.done.flatMap((d) => d.entryIds),
    });
  const wentWell: TrendSections["wentWell"] = enough(recorded)
    ? {
        status: "ok",
        entryIds: wellItems.flatMap((i) => i.entryIds),
        items: wellItems.slice(0, TREND_ITEMS_MAX),
      }
    : { status: "not_enough" };

  // ---- What might need a change ----
  const openCarried = facts.carriedOver.filter((c) => c.openAtEnd).length;
  const needsChange: TrendSections["needsChange"] = enough(
    taskEntryIds.length + openCarried,
  )
    ? {
        status: "ok",
        entryIds: selected.flatMap((s) => s.entryIds),
        items: selected.map((s) => ({
          key: s.taskKey,
          title: `{task:${s.taskKey}}`,
          text:
            s.notDoneDays > 0
              ? join(
                  S.notDoneDays(s.taskKey, s.notDoneDays, s.recordedDays),
                  s.stillOpen && S.stillOpen,
                )
              : S.carriedOnly(s.taskKey),
          entryIds: s.entryIds,
          noSuggestion: s.noSuggestion,
          timeBound: s.timeBound ?? false,
          reasons: s.reasons,
          // The caregivers' own pattern: days the same task was completed. With none, no
          // suggestion is made (no approved card is matched in the fixed version).
          suggestion:
            !s.noSuggestion && s.completedDays > 0
              ? {
                  text: S.ownPatternSuggestion(s.taskKey, s.completedDays),
                  source: { kind: "own_pattern" },
                  byAi: false,
                }
              : null,
        })),
      }
    : { status: "not_enough" };

  // ---- Times of day ----
  const busiest = busiestBand(bands);
  const anyLoad = bands.some((b) => b.hard + b.notDone > 0);
  const timesOfDay: TrendSections["timesOfDay"] = enough(placed)
    ? {
        status: "ok",
        entryIds: bands.flatMap((b) => b.entryIds),
        bands,
        busiest,
        text: busiest
          ? S.busiestBand(S.bandInText[busiest])
          : anyLoad
            ? S.spreadAcrossDay
            : S.noneInBands,
      }
    : { status: "not_enough" };

  return {
    source: "fixed",
    sectionSources: {
      summary: "fixed",
      wentWell: "fixed",
      needsChange: "fixed",
      timesOfDay: "fixed",
    },
    summary,
    wentWell,
    needsChange,
    timesOfDay,
  };
}

/** Puts the preferred name and the task names into the text, after it is built or validated. */
export function fillText(
  text: string,
  names: { person: string; taskNames: Record<string, string> },
): string {
  return text
    .replace(/\{person\}/g, names.person)
    .replace(
      /\{task:([a-z0-9_]+)\}/g,
      (_, key: string) => names.taskNames[key] ?? L.taskFallback,
    );
}

/** The longest "what matters to me" quote shown under "Own choices", in characters. */
export const WHAT_MATTERS_QUOTE_MAX = 160;

/** One line of at most WHAT_MATTERS_QUOTE_MAX characters, cut with an ellipsis. */
export function shortQuote(value: string): string {
  const one = value.replace(/\s+/g, " ").trim();
  if (one.length <= WHAT_MATTERS_QUOTE_MAX) return one;
  const cut = one.slice(0, WHAT_MATTERS_QUOTE_MAX - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > WHAT_MATTERS_QUOTE_MAX - 30 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/**
 * Puts the names into the text, after it is built or validated (fixed or AI). This is also the
 * one place the person's "what matters to me" profile field is added, as the grey note under
 * "Own choices": it is read by the loader under the viewer's row-level security and never goes
 * into the facts, so no model sees it (task 5.3). With no value, the item keeps its own note.
 */
export function fillTrendSections(
  sections: TrendSections,
  names: {
    person: string;
    taskNames: Record<string, string>;
    whatMattersToMe?: string | null;
  },
): TrendSections {
  const f = (t: string) => fillText(t, names);
  const item = <T extends TrendItem>(i: T): T => ({
    ...i,
    title: f(i.title),
    text: f(i.text),
    ...(i.note !== undefined ? { note: f(i.note) } : {}),
  });
  const quote = names.whatMattersToMe ? shortQuote(names.whatMattersToMe) : "";
  // Only the template around the quote is filled; the quote goes in as is, so placeholders
  // typed into the profile are not expanded.
  const [before, after = ""] = S.ownChoicesNote.split("{quote}");
  const quoteNote = quote ? `${f(before)}${quote}${f(after)}` : null;
  const wellItem = (i: TrendItem): TrendItem => {
    const filled = item(i);
    return i.key === "own_choices" && quoteNote
      ? { ...filled, note: quoteNote }
      : filled;
  };
  const inferences = (s: WithInferences): WithInferences =>
    s.inferences
      ? {
          inferences: s.inferences.map((i) => ({
            ...i,
            text: f(i.text),
            basis: i.basis.map(f),
          })),
        }
      : {};
  const { summary, wentWell, needsChange, timesOfDay } = sections;
  return {
    source: sections.source,
    sectionSources: sections.sectionSources,
    summary:
      summary.status === "ok"
        ? {
            ...summary,
            text: f(summary.text),
            ...inferences(summary),
          }
        : summary,
    wentWell:
      wentWell.status === "ok"
        ? {
            ...wentWell,
            items: wentWell.items.map(wellItem),
            ...inferences(wentWell),
          }
        : wentWell,
    needsChange:
      needsChange.status === "ok"
        ? {
            ...needsChange,
            items: needsChange.items.map((i) => ({
              ...item(i),
              suggestion: i.suggestion
                ? { ...i.suggestion, text: f(i.suggestion.text) }
                : null,
            })),
            ...inferences(needsChange),
          }
        : needsChange,
    timesOfDay:
      timesOfDay.status === "ok"
        ? { ...timesOfDay, text: f(timesOfDay.text), ...inferences(timesOfDay) }
        : timesOfDay,
  };
}
