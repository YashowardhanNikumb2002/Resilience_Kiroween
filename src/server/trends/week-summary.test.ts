/**
 * Task 5.3: the AI week summary pipeline with a fake fetch (no live call to any provider).
 * Done when: with the flag off no request leaves the app; a model error, a timeout or an output
 * that fails the validator gives the fixed-sentence version; a request carries no free text and
 * no names; the cache is reused while facts_hash is unchanged.
 */
import { describe, expect, it } from "vitest";
import { PROGRESS_LABELS } from "@/content/progress-labels";
import {
  guidanceModelFromEnv,
  MAX_OUTPUT_TOKENS,
  OPENAI_RESPONSES_URL,
  openAiModel,
} from "@/server/guidance/model";
import {
  buildWeekFacts,
  type CarriedOverRow,
  type MomentRow,
  type TaskDefinitionRow,
  type TaskEntryRow,
  type WeekRows,
} from "./facts";
import {
  MOMENT_COLUMNS,
  TASK_DAY_COLUMNS,
  type ApprovedCardRef,
  type WeekSummaryFacts,
} from "./request";
import { fillTrendSections, fixedSections } from "./sections";
import type { ValidTrendOutput } from "./validate";
import {
  aiTrendsEnabled,
  weekSummarySections,
  type TrendSummaryCache,
} from "./week-summary";

// ---- Fictional rows, with free text and names where the database has them --------------------
const SECRETS = {
  taskName: "Bath with Margaret Quillfeather",
  note: "SECRET-NOTE she said her late husband Harold visited",
  whatHappened: "SECRET-WHAT-HAPPENED at the kitchen door",
  closeReason: "SECRET-CLOSE-REASON",
  displayName: "Priya Okonkwo-Lindqvist",
  checkIn: "SECRET-CHECK-IN I feel worn out",
  quote: "Gardening with her grandchildren",
  person: "Margaret",
};
const U = {
  owner: "00000000-0000-4000-8000-000000000001",
  family: "00000000-0000-4000-8000-000000000002",
};
const DAYS = [
  "2026-11-25",
  "2026-11-26",
  "2026-11-27",
  "2026-11-28",
  "2026-11-29",
  "2026-11-30",
  "2026-12-01",
];
const defs: TaskDefinitionRow[] = [
  {
    id: "d1",
    name: SECRETS.taskName,
    time_group: "morning",
    due_time: null,
    is_medication_related: false,
    origin: "caregiver",
  },
  {
    id: "d2",
    name: "Lunch",
    time_group: "afternoon",
    due_time: null,
    is_medication_related: false,
    origin: "caregiver",
  },
];
const entry = (
  id: string,
  def: string,
  day: string,
  status: TaskEntryRow["status"],
  extra: Partial<TaskEntryRow> = {},
): TaskEntryRow =>
  ({
    id,
    task_definition_id: def,
    entry_date: day,
    status,
    support_level: status === "completed" ? "verbal_cue_or_reassurance" : null,
    not_done_choices: status === "declined" ? ["tired"] : null,
    created_by: U.family,
    updated_at: `${day}T15:00:00Z`,
    // Columns the loader never selects; here to prove they cannot leak.
    notes: SECRETS.note,
    created_by_name: SECRETS.displayName,
    ...extra,
  }) as TaskEntryRow;
const entries: TaskEntryRow[] = [
  ...DAYS.slice(0, 4).map((d, i) => entry(`bath-${i}`, "d1", d, "declined")),
  ...DAYS.slice(4).map((d, i) => entry(`bath-ok-${i}`, "d1", d, "completed")),
  ...DAYS.map((d, i) => entry(`lunch-${i}`, "d2", d, "completed")),
];
const moments: MomentRow[] = [
  {
    id: "m1",
    observed_at: "2026-11-26T23:30:00Z",
    tag_keys: ["agitation"],
    outcome: "more_comfortable",
    escalation_shown: false,
    guidance_option_id: "opt-1",
    created_by: U.family,
  },
  {
    id: "m2",
    observed_at: "2026-11-27T15:00:00Z",
    tag_keys: ["shared_a_laugh"],
    outcome: null,
    escalation_shown: false,
    guidance_option_id: null,
    created_by: U.owner,
  },
  {
    id: "m3",
    observed_at: "2026-11-28T16:00:00Z",
    tag_keys: ["enjoyable_activity"],
    outcome: null,
    escalation_shown: false,
    guidance_option_id: null,
    created_by: U.owner,
  },
].map((m) => ({
  ...m,
  what_happened: SECRETS.whatHappened,
  notes: SECRETS.note,
}));
const carried: CarriedOverRow[] = [
  {
    id: "c1",
    task_definition_id: "d1",
    task_name: SECRETS.taskName,
    kind: "todo",
    state: "open",
    reason_choices: ["too_noisy"],
    created_at: "2026-11-30T20:00:00Z",
    close_reason: SECRETS.closeReason,
  } as CarriedOverRow,
];
const rows: WeekRows = {
  from: DAYS[0],
  to: DAYS[6],
  days: 7,
  timeZone: "America/Chicago",
  taskDefinitions: defs,
  taskEntries: entries,
  moments,
  carriedOver: carried,
  continuity: [],
  members: [
    { user_id: U.owner, role: "owner" },
    { user_id: U.family, role: "family_caregiver" },
  ],
};
// A check-in value travels with the rows object in this test only, to prove nothing reads it.
(rows as unknown as Record<string, unknown>).checkIns = [
  { text: SECRETS.checkIn },
];
const CARDS: ApprovedCardRef[] = [
  { id: "card-bathing", title: "When bathing is hard" },
];

/** A grounded answer for the request it was sent, worded with safe sentences. */
function goodAnswer(f: WeekSummaryFacts) {
  return {
    summary:
      "{person} said no to some things this week, and that choice was respected. Good moments and a hard moment came too.",
    went_well: f.went_well_candidates.slice(0, 4).map((c) => ({
      key: c.key,
      title: "Something that went well",
      text: "{person} had time together with the care circle.",
      entry_ids: c.entry_ids.slice(0, 1),
    })),
    needs_change: f.needs_change_items.map((i) => ({
      task_key: i.task_key,
      title: `{task:${i.task_key}}`,
      text: `{task:${i.task_key}} did not happen on some days.`,
      entry_ids: i.entry_ids,
      suggestion: i.no_suggestion
        ? null
        : {
            text: "Offering it at another time of day may be worth a try.",
            source: "card-bathing",
          },
    })),
    times_of_day: {
      text:
        f.times_of_day.busiest === null
          ? "Moments came at different times of day."
          : `Most hard moments and tasks that did not happen came in the ${f.times_of_day.busiest}, and were seen together.`,
    },
  };
}

type Call = { url: string; init: RequestInit; body: Record<string, unknown> };
/** A fake fetch. `answer` builds the reply from the parsed request body. */
function fakeFetch(
  answer: (
    body: Record<string, unknown>,
    init: RequestInit,
  ) => Promise<Response> | Response,
) {
  const calls: Call[] = [];
  const fn = async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    calls.push({ url, init, body });
    return answer(body, init);
  };
  return { fn, calls };
}
const USAGE = {
  input_tokens: 4100,
  output_tokens: 2300,
  output_tokens_details: { reasoning_tokens: 900 },
};
const responsesReply = (
  text: string,
  status = "completed",
  extra: Record<string, unknown> = {},
) =>
  new Response(
    JSON.stringify({
      status,
      output: [
        { type: "reasoning", summary: [] },
        { type: "message", content: [{ type: "output_text", text }] },
      ],
      usage: USAGE,
      ...extra,
    }),
    { status: 200 },
  );
const answering = () =>
  fakeFetch((body) => {
    const facts = JSON.parse(String(body.input)) as WeekSummaryFacts;
    return responsesReply(JSON.stringify(goodAnswer(facts)));
  });

function memoryCache() {
  const rows = new Map<string, { output: ValidTrendOutput; modelId: string }>();
  const cache: TrendSummaryCache = {
    async read(hash) {
      return rows.get(hash)?.output ?? null;
    },
    async write(hash, output, modelId) {
      rows.set(hash, { output: structuredClone(output), modelId });
    },
  };
  return { cache, rows };
}

const { facts, taskNames } = buildWeekFacts(rows);
const names = {
  person: SECRETS.person,
  taskNames,
  whatMattersToMe: SECRETS.quote,
};
const model = (fn: ReturnType<typeof fakeFetch>["fn"], timeoutMs = 2000) =>
  openAiModel({ apiKey: "test-key-not-real", timeoutMs, fetchImpl: fn });

describe("the gate (R2.6, R8.19, design step 4)", () => {
  it("the flag is on only for the exact value true", () => {
    expect(aiTrendsEnabled({ AI_TRENDS_ENABLED: "true" })).toBe(true);
    for (const v of [undefined, "", "TRUE", "1", "yes", " true"])
      expect(aiTrendsEnabled({ AI_TRENDS_ENABLED: v })).toBe(false);
  });
  it("without a key there is no model, so no request can be made", () => {
    expect(guidanceModelFromEnv({})).toBeNull();
    expect(guidanceModelFromEnv({ OPENAI_API_KEY: "  " })).toBeNull();
    const m = guidanceModelFromEnv({
      OPENAI_API_KEY: "test-key-not-real",
      AI_MODEL_ID: "",
      AI_TIMEOUT_MS: "nope",
    });
    expect(m?.modelId).toBe("gpt-6-luna");
  });
  it("opt-in or flag off, or no model: fixed sentences, no request, no cache read", async () => {
    const f = answering();
    let reads = 0;
    const cache: TrendSummaryCache = {
      read: async () => {
        reads += 1;
        return null;
      },
      write: async () => {},
    };
    for (const input of [
      { aiAllowed: false, model: model(f.fn) },
      { aiAllowed: true, model: null },
    ]) {
      const r = await weekSummarySections({
        facts,
        approvedCards: CARDS,
        cache,
        ...input,
      });
      expect(r.outcome).toBe("ai_off");
      expect(r.sections).toEqual(fixedSections(facts));
    }
    expect(f.calls).toHaveLength(0);
    expect(reads).toBe(0);
  });
});

describe("a failed call gives the fixed sentences and is not cached (R8.19)", () => {
  const cases: [string, ReturnType<typeof fakeFetch>, string][] = [
    [
      "HTTP error",
      fakeFetch(() => new Response("{}", { status: 500 })),
      "http_500",
    ],
    [
      "rate limit",
      fakeFetch(() => new Response("{}", { status: 429 })),
      "http_429",
    ],
    [
      "network error",
      fakeFetch(() => Promise.reject(new TypeError("x"))),
      "network",
    ],
    [
      "body that is not JSON",
      fakeFetch(() => new Response("<html>", { status: 200 })),
      "bad_json",
    ],
    [
      "answer that is not JSON",
      fakeFetch(() => responsesReply("Here is your summary!")),
      "bad_json",
    ],
    [
      "answer cut off at the output cap",
      fakeFetch(() =>
        responsesReply('{"summary": "{person} had', "incomplete", {
          incomplete_details: { reason: "max_output_tokens" },
        }),
      ),
      "incomplete_max_tokens",
    ],
    [
      "answer incomplete for another reason",
      fakeFetch(() =>
        responsesReply("{}", "incomplete", {
          incomplete_details: { reason: "content_filter" },
        }),
      ),
      "incomplete_other",
    ],
    [
      "failed answer",
      fakeFetch(() => responsesReply("{}", "failed")),
      "incomplete_other",
    ],
    [
      "no message in the answer",
      fakeFetch(
        () =>
          new Response(
            JSON.stringify({
              status: "completed",
              output: [{ type: "reasoning", summary: [] }],
            }),
          ),
      ),
      "no_text",
    ],
    [
      "refusal",
      fakeFetch(
        () =>
          new Response(
            JSON.stringify({
              status: "completed",
              output: [
                {
                  type: "message",
                  content: [{ type: "refusal", refusal: "no" }],
                },
              ],
            }),
          ),
      ),
      "refusal",
    ],
  ];
  for (const [name, f, code] of cases)
    it(name, async () => {
      const { cache, rows: stored } = memoryCache();
      const logged: string[] = [];
      const r = await weekSummarySections({
        facts,
        approvedCards: CARDS,
        aiAllowed: true,
        model: model(f.fn),
        cache,
        log: (c) => logged.push(c),
      });
      expect(r.outcome).toBe(code);
      expect(r.sections).toEqual(fixedSections(facts));
      expect(logged).toEqual([code]);
      expect(stored.size).toBe(0);
    });

  it("timeout: the request is aborted after AI_TIMEOUT_MS", async () => {
    const f = fakeFetch(
      (_body, init) =>
        new Promise<Response>((_, reject) =>
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          ),
        ),
    );
    const logged: string[] = [];
    const r = await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn, 20),
      cache: null,
      log: (c) => logged.push(c),
    });
    expect(r.outcome).toBe("timeout");
    expect(r.sections).toEqual(fixedSections(facts));
    expect(logged).toEqual(["timeout"]);
  });

  it("an answer that fails every check, twice, gives the fixed sentences after one repair call", async () => {
    const f = fakeFetch(() =>
      responsesReply(
        JSON.stringify({
          summary: "Sundowning made {person} agitated because of the disease.",
          went_well: [],
          needs_change: [],
          times_of_day: { text: "Evenings are worse." },
        }),
      ),
    );
    const logged: string[] = [];
    const r = await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache: null,
      log: (c) => logged.push(c),
    });
    expect(r.outcome).toBe("invalid_output");
    expect(r.sections).toEqual(fixedSections(facts));
    expect(f.calls).toHaveLength(2);
    expect(logged).toEqual([
      "repair_attempted",
      "repair_failed",
      "invalid_output",
    ]);
  });
});

describe("a good answer, the cache and the names", () => {
  it("shows the AI text with its label, fills names afterwards and reuses the cache", async () => {
    const f = answering();
    const { cache, rows: stored } = memoryCache();
    const first = await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache,
    });
    expect(first.outcome).toBe("model");
    expect(first.sections.source).toBe("ai");
    expect(first.sections.sectionSources).toEqual({
      summary: "ai",
      wentWell: "ai",
      needsChange: "ai",
      timesOfDay: "ai",
    });
    expect(f.calls).toHaveLength(1);

    // Code still owns the numbers, items and evidence.
    const fixed = fixedSections(facts);
    if (
      first.sections.needsChange.status !== "ok" ||
      fixed.needsChange.status !== "ok"
    )
      throw new Error("expected items");
    expect(
      first.sections.needsChange.items.map((i) => [
        i.key,
        i.reasons,
        i.entryIds,
      ]),
    ).toEqual(
      fixed.needsChange.items.map((i) => [i.key, i.reasons, i.entryIds]),
    );
    expect(first.sections.needsChange.items[0].suggestion?.source).toEqual({
      kind: "card",
      cardId: "card-bathing",
      title: "When bathing is hard",
    });
    expect(first.sections.timesOfDay).toMatchObject({
      bands: (fixed.timesOfDay as { bands: unknown }).bands,
    });
    // The caveat is the server's: added after validation, never stored with the AI text.
    const caveat = PROGRESS_LABELS.sentences.timesOfDayCaveat;
    expect(
      (first.sections.timesOfDay as { text: string }).text.endsWith(caveat),
    ).toBe(true);
    expect(JSON.stringify([...stored.values()])).not.toContain(caveat);

    // The cache holds placeholders only, never a name.
    const storedText = JSON.stringify([...stored.values()]);
    expect(storedText).toContain("{person}");
    for (const s of Object.values(SECRETS)) expect(storedText).not.toContain(s);

    // Names go in after validation.
    const filled = fillTrendSections(first.sections, names);
    expect(JSON.stringify(filled)).toContain(SECRETS.person);
    expect(JSON.stringify(filled)).not.toContain("{person}");

    // Same facts: the cache is used, no second request.
    const second = await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache,
    });
    expect(second.outcome).toBe("cache");
    expect(second.sections).toEqual(first.sections);
    expect(f.calls).toHaveLength(1);

    // New facts (one more entry): a new hash, so one new request.
    const more = buildWeekFacts({
      ...rows,
      taskEntries: [...entries, entry("extra", "d2", DAYS[6], "offered")],
    }).facts;
    const third = await weekSummarySections({
      facts: more,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache,
    });
    expect(third.outcome).toBe("model");
    expect(f.calls).toHaveLength(2);
    expect(stored.size).toBe(2);
  });

  it("a cached row is checked again: a tampered row is never shown, and the model is asked again", async () => {
    const f = answering();
    const cache: TrendSummaryCache = {
      read: async () => ({
        summary: "{person} is in a late stage.",
        went_well: null,
        needs_change: null,
        times_of_day: null,
      }),
      write: async () => {},
    };
    const r = await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache,
    });
    expect(r.outcome).not.toBe("cache");
    expect(JSON.stringify(r.sections)).not.toContain("late stage");
    expect(f.calls).toHaveLength(1);
  });
});

describe("the request (R8.20, data option A, S-8)", () => {
  it("is a Responses API call with store false and a strict schema", async () => {
    const f = answering();
    await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: openAiModel({
        apiKey: "test-key-not-real",
        modelId: "gpt-6-luna",
        fetchImpl: f.fn,
      }),
      cache: null,
    });
    expect(f.calls).toHaveLength(1);
    const [{ url, init, body }] = f.calls;
    expect(url).toBe(OPENAI_RESPONSES_URL);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer test-key-not-real",
    );
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(body.store).toBe(false);
    expect(body.model).toBe("gpt-6-luna");
    expect(body.reasoning).toEqual({ effort: "low" });
    expect(body.max_output_tokens).toBe(MAX_OUTPUT_TOKENS);
    expect(MAX_OUTPUT_TOKENS).toBeGreaterThanOrEqual(6000);
    expect(body.text).toMatchObject({
      format: { type: "json_schema", strict: true, name: "week_summary" },
    });
  });

  it("carries no free text, no names, no recorder or role key, no profile quote and no check-in", async () => {
    const f = answering();
    await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache: null,
    });
    const sent = JSON.stringify(f.calls[0].body);
    for (const [what, value] of Object.entries(SECRETS))
      expect(sent, what).not.toContain(value);
    for (const id of Object.values(U)) expect(sent).not.toContain(id);
    // What it does carry: keys and placeholders.
    const input = JSON.parse(
      String(f.calls[0].body.input),
    ) as WeekSummaryFacts & {
      approved_cards: ApprovedCardRef[];
    };
    expect(input.tasks.map((t) => t.task_key)).toEqual(["task_1", "task_2"]);
    expect(input.approved_cards).toEqual(CARDS);
    // Who recorded an entry never goes out (R8.20, R8.25): no field and no role key anywhere in
    // the input, although the facts still hold them for the fixed version and the drawers.
    const inputText = String(f.calls[0].body.input);
    expect(inputText).not.toMatch(/recorded_?by/i);
    expect(inputText).not.toMatch(/owner|family_caregiver|professional_helper/);
    expect(inputText).not.toContain('"member"');
    expect(facts.moments.map((m) => m.recordedBy)).toContain(
      "family_caregiver_1",
    );
    // The local time and weekday of each moment go out, for claims with `after` and `weekday`:
    // the moment names its day by key, and the day table holds the date and weekday once.
    const m = input.moments[0];
    expect(m[MOMENT_COLUMNS.indexOf("time")]).toBe("17:30");
    expect(input.days[m[MOMENT_COLUMNS.indexOf("day")] as string]).toEqual({
      date: "2026-11-26",
      weekday: "thursday",
    });
  });

  it("is compact: entries are short keys, a task's constants are sent once, days are keys", async () => {
    const f = answering();
    await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache: null,
    });
    const inputText = String(f.calls[0].body.input);
    const input = JSON.parse(inputText) as WeekSummaryFacts;
    // No entry id from the database goes out, only e<n> keys.
    for (const id of [
      ...entries.map((e) => e.id),
      ...moments.map((m) => m.id),
      ...carried.map((c) => c.id),
    ])
      expect(inputText).not.toContain(`"${id}"`);
    expect(Object.keys(input.days)).toEqual(DAYS.map((_, i) => `d${i + 1}`));
    const bath = input.tasks[0];
    expect(bath).toMatchObject({
      task_key: "task_1",
      time_group: "morning",
      no_suggestion: false,
    });
    expect(bath.days[0]).toHaveLength(TASK_DAY_COLUMNS.length);
    // A declined day: not done and the person's own choice, the reason given, no support level.
    expect(bath.days[0]).toEqual([
      "d1",
      ["not_done", "own_choice"],
      null,
      ["tired"],
      ["e1"],
    ]);
    expect(bath.days[5]).toEqual([
      "d6",
      ["completed"],
      "verbal_cue_or_reassurance",
      [],
      ["e6"],
    ]);
    for (const t of input.tasks)
      for (const d of t.days) expect(d.join(" ")).not.toMatch(/morning|task_/);
    // Every key in the candidates is defined in the tasks, moments or carried-over items.
    const defined = new Set([
      ...input.tasks.flatMap((t) => t.days.flatMap((d) => d[4])),
      ...input.moments.map((x) => x[0]),
      ...input.carried_over.map((c) => c.entry_id),
    ]);
    for (const c of [
      ...input.went_well_candidates,
      ...input.needs_change_items,
    ])
      for (const id of c.entry_ids) expect(defined.has(id), id).toBe(true);
  });

  it("the answer's entry keys become entry ids before the checks; an unknown key is rejected", async () => {
    const f = answering();
    const r = await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache: null,
    });
    expect(r.outcome).toBe("model");
    if (r.sections.needsChange.status !== "ok") throw new Error("expected");
    expect(r.sections.needsChange.items[0].entryIds).toEqual(
      (fixedSections(facts).needsChange as { items: { entryIds: string[] }[] })
        .items[0].entryIds,
    );
    // The same answer with a key that is not in the request, twice: the whole screen is fixed.
    const g = fakeFetch((body) => {
      const sent = JSON.parse(String(body.input)) as WeekSummaryFacts;
      const a = goodAnswer(sent);
      a.needs_change[0].entry_ids = ["e999"];
      return responsesReply(JSON.stringify(a));
    });
    const bad = await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(g.fn),
      cache: null,
    });
    expect(bad.outcome).toBe("invalid_output");
    expect(bad.sections).toEqual(fixedSections(facts));
  });

  it("the cache key changes when only the entry ids behind the keys change", async () => {
    const f = answering();
    const { cache, rows: stored } = memoryCache();
    const renamed = buildWeekFacts({
      ...rows,
      taskEntries: entries.map((e) => ({ ...e, id: `${e.id}-b` })),
    }).facts;
    for (const fs of [facts, renamed])
      await weekSummarySections({
        facts: fs,
        approvedCards: CARDS,
        aiAllowed: true,
        model: model(f.fn),
        cache,
      });
    expect(f.calls[0].body.input).toEqual(f.calls[1].body.input);
    expect(stored.size).toBe(2);
  });
});

describe("token counts are reported as numbers, on success and on failure (S-8)", () => {
  const counts = {
    inputTokens: 4100,
    outputTokens: 2300,
    reasoningTokens: 900,
  };
  it("a good answer reports its counts once", async () => {
    const f = answering();
    const seen: unknown[] = [];
    await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache: null,
      usage: (u) => seen.push(u),
    });
    expect(seen).toEqual([counts]);
  });
  it("an answer cut off at the cap reports its counts and its code", async () => {
    const f = fakeFetch(() =>
      responsesReply("{", "incomplete", {
        incomplete_details: { reason: "max_output_tokens" },
      }),
    );
    const seen: unknown[] = [];
    const logged: string[] = [];
    await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache: null,
      log: (c) => logged.push(c),
      usage: (u) => seen.push(u),
    });
    expect(logged).toEqual(["incomplete_max_tokens"]);
    expect(seen).toEqual([counts]);
  });
  it("counts that are not whole numbers are left out; no usage, no report", async () => {
    const odd = fakeFetch(() =>
      responsesReply("{}", "completed", {
        usage: {
          input_tokens: "4100",
          output_tokens: -1,
          output_tokens_details: { reasoning_tokens: 12 },
        },
      }),
    );
    const none = fakeFetch(() => new Response("{}", { status: 503 }));
    const seen: unknown[] = [];
    for (const f of [odd, none])
      await weekSummarySections({
        facts,
        approvedCards: CARDS,
        aiAllowed: true,
        model: model(f.fn),
        cache: null,
        usage: (u) => seen.push(u),
      });
    // The odd answer is empty, so it is asked once more (the repair call): two reports.
    const odd12 = {
      inputTokens: null,
      outputTokens: null,
      reasoningTokens: 12,
    };
    expect(seen).toEqual([odd12, odd12]);
    expect(none.calls).toHaveLength(1);
  });
});

describe("the one repair call (R8.19, design step 6)", () => {
  /** First answer: a pronoun in the summary and the first needs-change item left out. */
  const brokenFirst = (f: WeekSummaryFacts) => {
    const a = goodAnswer(f);
    return {
      ...a,
      summary: "She said no to some things this week.",
      needs_change: a.needs_change.slice(1),
      inferences: [],
    };
  };
  /** A repair answer that rewrites only the failed parts. */
  const repairAnswer = (f: WeekSummaryFacts) => {
    const a = goodAnswer(f);
    return {
      summary: a.summary,
      went_well: [],
      needs_change: a.needs_change.slice(0, 1),
      times_of_day: null,
    };
  };
  const twoStep = (second: (f: WeekSummaryFacts) => unknown = repairAnswer) =>
    fakeFetch((body) => {
      const sent = JSON.parse(String(body.input)) as WeekSummaryFacts & {
        repair?: unknown;
      };
      return responsesReply(
        JSON.stringify(sent.repair ? second(sent) : brokenFirst(sent)),
      );
    });

  it("first answer fails, the repair passes: AI text in all four sections, cached once", async () => {
    const f = twoStep();
    const { cache, rows: stored } = memoryCache();
    const logged: string[] = [];
    const stages: string[] = [];
    const r = await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache,
      log: (c) => logged.push(c),
      report: (x) => stages.push(x.stage),
    });
    expect(r.outcome).toBe("repaired");
    expect(r.sections.source).toBe("ai");
    expect(Object.values(r.sections.sectionSources)).toEqual([
      "ai",
      "ai",
      "ai",
      "ai",
    ]);
    expect(logged).toEqual(["repair_attempted", "repair_passed"]);
    expect(stages).toEqual(["first", "repair"]);
    expect(f.calls).toHaveLength(2);
    expect(stored.size).toBe(1);

    // The repair request: the original input unchanged, plus only the failed parts and codes.
    const [one, two] = f.calls.map((c) => c.body);
    const firstInput = JSON.parse(String(one.input)) as Record<string, unknown>;
    const { repair, ...rest } = JSON.parse(String(two.input)) as Record<
      string,
      unknown
    >;
    expect(rest).toEqual(firstInput);
    const sent = firstInput as unknown as WeekSummaryFacts;
    expect(repair).toEqual({
      failed: [
        {
          section: "summary",
          key: null,
          written: "She said no to some things this week.",
          rules: ["text_rule:pronoun"],
          // The exact word the check rejected, so the rewrite can leave it out.
          flagged: ["she"],
        },
        {
          section: "needs_change",
          key: sent.needs_change_items[0].task_key,
          written: null,
          rules: ["missing_item"],
        },
      ],
    });
    expect(two.store).toBe(false);
    expect(two.model).toBe(one.model);
    expect(two.instructions).not.toEqual(one.instructions);
    expect(two.text).toMatchObject({
      format: { name: "week_summary_repair", strict: true },
    });
    // The parts that passed the first time are kept as the model first wrote them.
    const firstAnswer = brokenFirst(sent);
    if (r.sections.timesOfDay.status !== "ok") throw new Error("expected ok");
    expect(r.sections.timesOfDay.text).toContain(firstAnswer.times_of_day.text);
  });

  it("first and repair answers both fail: the fixed sentences in all four, not cached", async () => {
    const f = twoStep(brokenFirst);
    const { cache, rows: stored } = memoryCache();
    const logged: string[] = [];
    const r = await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache,
      log: (c) => logged.push(c),
    });
    expect(r.outcome).toBe("invalid_output");
    expect(r.sections).toEqual(fixedSections(facts));
    expect(f.calls).toHaveLength(2);
    expect(logged).toEqual([
      "repair_attempted",
      "repair_failed",
      "invalid_output",
    ]);
    expect(stored.size).toBe(0);
  });

  it("the two calls share one timeout budget", async () => {
    // A fake clock: the first call takes 1900 of the 2000 ms budget; the repair call gets the
    // 100 ms left, and here it never answers, so it is aborted after those 100 ms.
    let clock = 0;
    const f = fakeFetch((body, init) => {
      const sent = JSON.parse(String(body.input)) as WeekSummaryFacts & {
        repair?: unknown;
      };
      if (!sent.repair) {
        clock += 1900;
        return responsesReply(JSON.stringify(brokenFirst(sent)));
      }
      return new Promise<Response>((_, reject) =>
        init.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        ),
      );
    });
    const logged: string[] = [];
    const started = Date.now();
    const r = await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn, 2000),
      cache: null,
      log: (c) => logged.push(c),
      now: () => clock,
    });
    expect(Date.now() - started).toBeLessThan(1500);
    expect(r.outcome).toBe("invalid_output");
    expect(r.sections).toEqual(fixedSections(facts));
    expect(logged).toEqual([
      "repair_attempted",
      "timeout",
      "repair_failed",
      "invalid_output",
    ]);

    // No time left: no repair call at all.
    clock = 0;
    const g = fakeFetch((body) => {
      clock += 2500;
      const sent = JSON.parse(String(body.input)) as WeekSummaryFacts;
      return responsesReply(JSON.stringify(brokenFirst(sent)));
    });
    const late: string[] = [];
    await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(g.fn, 2000),
      cache: null,
      log: (c) => late.push(c),
      now: () => clock,
    });
    expect(g.calls).toHaveLength(1);
    expect(late).toEqual(["repair_no_time", "invalid_output"]);
  });

  it("a complete first answer makes no repair call", async () => {
    const f = answering();
    const logged: string[] = [];
    const r = await weekSummarySections({
      facts,
      approvedCards: CARDS,
      aiAllowed: true,
      model: model(f.fn),
      cache: null,
      log: (c) => logged.push(c),
    });
    expect(r.outcome).toBe("model");
    expect(f.calls).toHaveLength(1);
    expect(logged).toEqual([]);
  });
});
