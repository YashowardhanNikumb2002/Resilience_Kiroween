/**
 * Exploration, 2026-12-03: the read of the earlier days (baseline.ts) and the loader that wires
 * the detectors in (code-found.ts), with a fake database client. Fictional rows only.
 */
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadBaselineFacts } from "./baseline";
import { codePatternsEnabled, loadCodeFoundPatterns } from "./code-found";
import type {
  MomentRow,
  TaskDefinitionRow,
  TaskEntryRow,
  WeekFacts,
} from "./facts";

const defs: TaskDefinitionRow[] = [
  {
    id: "d1",
    name: "Walk",
    time_group: "afternoon",
    due_time: "14:00",
    is_medication_related: false,
    origin: "caregiver",
  },
];

/** A fake client: every table returns its rows, one page per `.range()` call, and counts calls. */
function fake(
  tables: { task_entries: TaskEntryRow[]; abc_observations: MomentRow[] },
  fail = false,
) {
  const calls: { table: string; from: number; to: number }[] = [];
  const client = {
    from(table: keyof typeof tables) {
      const chain = {
        select: () => chain,
        eq: () => chain,
        gte: () => chain,
        lte: () => chain,
        lt: () => chain,
        order: () => chain,
        range: async (from: number, to: number) => {
          calls.push({ table, from, to });
          return fail
            ? { data: null, error: { message: "x" } }
            : { data: tables[table].slice(from, to + 1), error: null };
        },
      };
      return chain;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const entry = (i: number, day: string): TaskEntryRow => ({
  id: `e${i}`,
  task_definition_id: "d1",
  entry_date: day,
  status: i % 5 === 0 ? "not_attempted" : "completed",
  support_level: null,
  not_done_choices: null,
  created_by: "u1",
  updated_at: `${day}T12:00:00Z`,
});
const dayOf = (n: number) =>
  new Date(Date.UTC(2026, 8, 1 + n)).toISOString().slice(0, 10);

const base = {
  circleId: "c1",
  periodFrom: "2026-12-01",
  timeZone: "UTC",
  taskDefinitions: defs,
  members: [],
};

describe("loadBaselineFacts", () => {
  it("reads every page and builds facts for the earlier days", async () => {
    // 1200 rows: 60 days of 20 entries, so two pages of 1000 are needed.
    const rows = Array.from({ length: 1200 }, (_, i) =>
      entry(i, dayOf(Math.floor(i / 20))),
    );
    const { client, calls } = fake({
      task_entries: rows,
      abc_observations: [],
    });
    const facts = await loadBaselineFacts({ ...base, supabase: client });
    expect(calls.filter((c) => c.table === "task_entries")).toHaveLength(2);
    expect(facts).not.toBeNull();
    // The first row is 91 days before the period, outside the 90-day window, so it is left out.
    expect(facts!.tasks[0].days).toHaveLength(59);
    expect(facts!.period.to).toBe("2026-11-30");
  });

  it("returns null with fewer than 14 recorded days, and on a failed read", async () => {
    const few = Array.from({ length: 10 }, (_, i) => entry(i, dayOf(i)));
    expect(
      await loadBaselineFacts({
        ...base,
        supabase: fake({ task_entries: few, abc_observations: [] }).client,
      }),
    ).toBeNull();
    expect(
      await loadBaselineFacts({
        ...base,
        supabase: fake({ task_entries: few, abc_observations: [] }, true)
          .client,
      }),
    ).toBeNull();
  });
});

describe("loadCodeFoundPatterns", () => {
  const facts = {
    period: { from: "2026-12-01", to: "2026-12-07", days: 7 },
    tasks: [],
    moments: [],
    carriedOver: [],
    continuity: { handoffsSubmitted: [], carriedOverClosed: [] },
    escalationEntryIds: [],
  } as unknown as WeekFacts;

  it("is an empty list, without an error, when there is no baseline", async () => {
    let failed = 0;
    const out = await loadCodeFoundPatterns({
      ...base,
      supabase: fake({ task_entries: [], abc_observations: [] }).client,
      facts,
      onFailure: () => failed++,
    });
    expect(out).toEqual([]);
    expect(failed).toBe(0);
  });

  it("is an empty list and reports once when something throws", async () => {
    let failed = 0;
    const throwing = {
      from() {
        throw new Error("boom");
      },
    } as unknown as SupabaseClient;
    const out = await loadCodeFoundPatterns({
      ...base,
      supabase: throwing,
      facts,
      onFailure: () => failed++,
    });
    expect(out).toEqual([]);
    expect(failed).toBe(1);
  });
});

describe("codePatternsEnabled", () => {
  it("is on only for the exact value true", () => {
    expect(codePatternsEnabled({ AI_CODE_PATTERNS_ENABLED: "true" })).toBe(
      true,
    );
    expect(codePatternsEnabled({ AI_CODE_PATTERNS_ENABLED: "1" })).toBe(false);
    expect(codePatternsEnabled({})).toBe(false);
  });
});
