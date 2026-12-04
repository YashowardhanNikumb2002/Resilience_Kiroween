import "server-only";
import {
  NEEDS_CHANGE_MIN_DAYS,
  TREND_ITEMS_MAX,
} from "@/content/progress-labels";
import type { NotDoneChoice } from "@/content/standard-texts";
import type { WeekFacts } from "./facts";

/**
 * The rule-based choice of "What might need a change" items (task 5.2, R8.16, design "AI week
 * summary", step 3). Code picks the items; the AI call (task 5.3) may only word the items it is
 * given, and its validator drops any item that is not on this list.
 *
 * An item is a task that was not done on at least NEEDS_CHANGE_MIN_DAYS days in the period, or a
 * carried-over item still open at the end of the period. A carried-over item for a task that is
 * already on the list joins that item. Clinician-recommended and medication tasks are marked
 * `noSuggestion`: they get no suggestion, only the care-team line.
 */
export type NeedsChangeSelection = {
  taskKey: string;
  /** Days in the period with the task not done (0 for an item that is only carried over). */
  notDoneDays: number;
  recordedDays: number;
  /** Days in the period with the task completed: the caregivers' own pattern for a suggestion. */
  completedDays: number;
  stillOpen: boolean;
  noSuggestion: boolean;
  /** A meal or rest (facts.ts TIME_BOUND_CATEGORIES). */
  timeBound?: boolean;
  /** "What got in the way" choices, most recorded first. */
  reasons: NotDoneChoice[];
  entryIds: string[];
};

export function selectNeedsChange(facts: WeekFacts): NeedsChangeSelection[] {
  const items = new Map<string, NeedsChangeSelection>();
  const reasonCounts = new Map<string, Map<NotDoneChoice, number>>();
  const addReasons = (key: string, choices: NotDoneChoice[]) => {
    const counts = reasonCounts.get(key) ?? new Map<NotDoneChoice, number>();
    for (const c of choices) counts.set(c, (counts.get(c) ?? 0) + 1);
    reasonCounts.set(key, counts);
  };

  for (const t of facts.tasks) {
    const notDone = t.days.filter((d) => d.notDone);
    if (notDone.length < NEEDS_CHANGE_MIN_DAYS) continue;
    items.set(t.taskKey, {
      taskKey: t.taskKey,
      notDoneDays: notDone.length,
      recordedDays: t.days.length,
      completedDays: t.days.filter((d) => d.completed).length,
      stillOpen: false,
      noSuggestion: t.noSuggestion,
      timeBound: t.timeBound ?? false,
      reasons: [],
      entryIds: notDone.flatMap((d) => d.entryIds),
    });
    addReasons(
      t.taskKey,
      notDone.flatMap((d) => d.notDoneChoices),
    );
  }

  for (const c of facts.carriedOver) {
    if (!c.openAtEnd) continue;
    const task = facts.tasks.find((t) => t.taskKey === c.taskKey);
    const item = items.get(c.taskKey) ?? {
      taskKey: c.taskKey,
      notDoneDays: 0,
      recordedDays: task?.days.length ?? 0,
      completedDays: task?.days.filter((d) => d.completed).length ?? 0,
      stillOpen: false,
      noSuggestion: false,
      timeBound: task?.timeBound ?? false,
      reasons: [],
      entryIds: [],
    };
    item.stillOpen = true;
    item.noSuggestion = item.noSuggestion || c.noSuggestion;
    item.entryIds = [...new Set([...item.entryIds, c.entryId])];
    items.set(c.taskKey, item);
    addReasons(c.taskKey, c.reasonChoices);
  }

  const ranked = [...items.values()].map((item) => ({
    ...item,
    reasons: [...(reasonCounts.get(item.taskKey) ?? new Map()).entries()]
      .sort(([a, na], [b, nb]) => nb - na || a.localeCompare(b))
      .map(([choice]) => choice as NotDoneChoice),
  }));
  // Most not-done days first, then still open, then a fixed order.
  ranked.sort(
    (a, b) =>
      b.notDoneDays - a.notDoneDays ||
      Number(b.stillOpen) - Number(a.stillOpen) ||
      a.taskKey.localeCompare(b.taskKey, "en", { numeric: true }),
  );
  return ranked.slice(0, TREND_ITEMS_MAX);
}
