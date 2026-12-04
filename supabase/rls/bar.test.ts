/**
 * Task 3.2: the behavior bar functions and the ABC form writer (R14.1 to R14.3, R14.11,
 * R14.14 to R14.16, R6.1 to R6.10, property U and property AA).
 * Done when: the add card appears at exactly 4 logs in 7 days and not at 3, the hide card at 30
 * days without a log, and hiding deletes no observation.
 *
 * Every circle starts with the default bar: agitation, repeated questions, wandering or
 * exit-seeking, distress during hygiene, sleep or late-day changes, and three positive buttons.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  createHarness,
  seedCircle,
  type Harness,
  type Persona,
  type SeededCircle,
} from "./harness";

let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
const rpc = (persona: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[persona].client.rpc(fn, args);
async function must(
  persona: Persona,
  fn: string,
  args: Record<string, unknown>,
) {
  const { data, error } = await rpc(persona, fn, args);
  if (error)
    throw new Error(`${fn} as ${persona}: ${error.message} (${error.hint})`);
  return data;
}
const DEFAULT_BAR = [
  "agitation",
  "repeated_questions",
  "wandering_or_exit_seeking",
  "distress_during_hygiene",
  "sleep_or_late_day_changes",
  "successful_reassurance",
  "enjoyable_activity",
  "shared_a_laugh",
];
const bar = async () =>
  (
    await db.query(
      "select tag_key from public.circle_bar_buttons where circle_id = $1 order by sort_order",
      [circle.circleId],
    )
  ).rows.map((r) => r.tag_key as string);
const audits = async (action: string) =>
  Number(
    (
      await db.query(
        "select count(*) from public.audit_log where circle_id = $1 and action = $2",
        [circle.circleId, action],
      )
    ).rows[0].count,
  );
/** An ABC form record with one tag, `daysAgo` days back. */
const logged = (persona: Persona, tag: string, daysAgo = 0) =>
  must(persona, "save_abc_observation", {
    p_circle_id: circle.circleId,
    p_client_id: randomUUID(),
    p_expected_version: null,
    p_behavior: "Saw it happen.",
    p_tag_keys: [tag],
    p_observed_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
  }) as Promise<{ id: string; version: number }>;
const flags = async () =>
  (
    (await must("owner", "evaluate_bar_flags", {
      p_circle_id: circle.circleId,
    })) as { id: string; kind: string; tag_key: string; evidence: string[] }[]
  ).map((f) => ({ ...f }));

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
}, 60_000);

afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("the bar and its limits (R14.1, R14.2, property U)", () => {
  it("a new circle starts with the default bar: five concern buttons and three positive ones", async () => {
    expect(await bar()).toEqual(DEFAULT_BAR);
  });
  it("only the owner saves the bar, and each save writes one audit entry", async () => {
    const before = await audits("bar_buttons_saved");
    const mine = [
      "repeated_questions",
      "distress_during_hygiene",
      "sleep_or_late_day_changes",
      "wandering_or_exit_seeking",
      "communication_frustration",
      "successful_reassurance",
      "enjoyable_activity",
      "shared_a_laugh",
    ];
    await must("owner", "save_bar_buttons", {
      p_circle_id: circle.circleId,
      p_tag_keys: mine,
    });
    expect(await bar()).toEqual(mine);
    expect(await audits("bar_buttons_saved")).toBe(before + 1);
    for (const p of ["familyCaregiver", "professionalHelper"] as Persona[]) {
      const { error } = await rpc(p, "save_bar_buttons", {
        p_circle_id: circle.circleId,
        p_tag_keys: DEFAULT_BAR,
      });
      expect(error?.message, p).toBe("You don't have access.");
    }
    await must("owner", "save_bar_buttons", {
      p_circle_id: circle.circleId,
      p_tag_keys: DEFAULT_BAR,
    });
  });
  it("at most eight buttons, at least three positive, each once, only real tags", async () => {
    const hint = async (tags: string[]) =>
      (
        await rpc("owner", "save_bar_buttons", {
          p_circle_id: circle.circleId,
          p_tag_keys: tags,
        })
      ).error?.hint;
    expect(await hint([...DEFAULT_BAR, "felt_close"])).toBe("bar_too_many");
    expect(await hint(DEFAULT_BAR.filter((t) => t !== "shared_a_laugh"))).toBe(
      "bar_needs_positive",
    );
    expect(await hint([...DEFAULT_BAR.slice(0, 7), "agitation"])).toBe(
      "bar_repeated_tag",
    );
    expect(await hint([...DEFAULT_BAR.slice(0, 7), "not_a_tag"])).toBe(
      "bar_unknown_tag",
    );
    expect(await bar()).toEqual(DEFAULT_BAR);
  });
  it("saving the same bar again writes no audit entry; a new order does (review on #59)", async () => {
    const before = await audits("bar_buttons_saved");
    const same = (await must("owner", "save_bar_buttons", {
      p_circle_id: circle.circleId,
      p_tag_keys: DEFAULT_BAR,
    })) as { changed: boolean };
    expect(same.changed).toBe(false);
    expect(await audits("bar_buttons_saved")).toBe(before);
    const reordered = [...DEFAULT_BAR.slice(1), DEFAULT_BAR[0]];
    await must("owner", "save_bar_buttons", {
      p_circle_id: circle.circleId,
      p_tag_keys: reordered,
    });
    expect(await audits("bar_buttons_saved")).toBe(before + 1);
    await must("owner", "save_bar_buttons", {
      p_circle_id: circle.circleId,
      p_tag_keys: DEFAULT_BAR,
    });
  });
  it("a button that stays keeps its created_at when the bar is saved again", async () => {
    const created = async () =>
      (
        await db.query(
          "select created_at, sort_order from public.circle_bar_buttons where circle_id = $1 and tag_key = 'repeated_questions'",
          [circle.circleId],
        )
      ).rows[0] as { created_at: Date; sort_order: number };
    const first = await created();
    const moved = [
      "repeated_questions",
      ...DEFAULT_BAR.filter((t) => t !== "repeated_questions"),
    ];
    await must("owner", "save_bar_buttons", {
      p_circle_id: circle.circleId,
      p_tag_keys: moved,
    });
    const second = await created();
    expect(second.sort_order).toBe(1);
    expect(second.created_at).toEqual(first.created_at);
    await must("owner", "save_bar_buttons", {
      p_circle_id: circle.circleId,
      p_tag_keys: DEFAULT_BAR,
    });
  });
  it("the backstop holds the limits even for a write that skips the function", async () => {
    await expect(
      db.query(
        "insert into public.circle_bar_buttons (circle_id, tag_key, sort_order) values ($1, 'felt_close', 9)",
        [circle.circleId],
      ),
    ).rejects.toThrow(/up to 8 buttons/);
    await expect(
      db.query(
        "delete from public.circle_bar_buttons where circle_id = $1 and tag_key = 'shared_a_laugh'",
        [circle.circleId],
      ),
    ).rejects.toThrow(/good moments/);
    expect(await bar()).toEqual(DEFAULT_BAR);
  });
});

describe("one tap from the bar (R14.3, R14.11)", () => {
  it("a concern button saves a record to finish; a positive one saves a Good moment with an optional note", async () => {
    const concern = (await must("familyCaregiver", "quick_log_observation", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_tag_key: "agitation",
    })) as { id: string; needs_finishing: boolean };
    expect(concern.needs_finishing).toBe(true);
    const good = (await must("professionalHelper", "quick_log_observation", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_tag_key: "shared_a_laugh",
      p_note: "Looked at his bus photos together.",
    })) as { id: string; needs_finishing: boolean };
    expect(good.needs_finishing).toBe(false);
    const { rows } = await db.query(
      "select source, consequence, tag_keys from public.abc_observations where id = $1",
      [good.id],
    );
    expect(rows[0]).toEqual({
      source: "bar",
      consequence: "Looked at his bus photos together.",
      tag_keys: ["shared_a_laugh"],
    });
  });
  it("any tag on the list (3.3: buttons under More save too), and a note only for a good moment", async () => {
    const hint = async (over: Record<string, unknown>) =>
      (
        await rpc("familyCaregiver", "quick_log_observation", {
          p_circle_id: circle.circleId,
          p_client_id: randomUUID(),
          p_tag_key: "agitation",
          ...over,
        })
      ).error?.hint;
    // A tag the card tests below do not count, so this saved moment does not change them.
    expect(
      await hint({ p_tag_key: "changes_around_meals_or_activities" }),
    ).toBeUndefined();
    expect(await hint({ p_tag_key: "not_a_tag" })).toBe("tag_unknown");
    expect(await hint({ p_note: "He was upset." })).toBe("note_not_allowed");
  });
  it("a retried tap returns the same record, and only to the person who tapped", async () => {
    const client = randomUUID();
    const args = {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_tag_key: "repeated_questions",
    };
    const a = (await must(
      "familyCaregiver",
      "quick_log_observation",
      args,
    )) as {
      id: string;
    };
    const b = (await must(
      "familyCaregiver",
      "quick_log_observation",
      args,
    )) as {
      id: string;
    };
    expect(b.id).toBe(a.id);
    // Every path returns the same fields, the retry too (review on #59).
    expect(b).toHaveProperty("escalation_shown", false);
    const other = await rpc("owner", "quick_log_observation", args);
    expect(other.error?.message).toBe("You don't have access.");
  });
  it("outsiders are refused, the same way for a real and a missing circle (E-3)", async () => {
    for (const p of ["nonMember", "removedMember"] as Persona[])
      for (const c of [circle.circleId, randomUUID()]) {
        const { error } = await rpc(p, "quick_log_observation", {
          p_circle_id: c,
          p_client_id: randomUUID(),
          p_tag_key: "agitation",
        });
        expect(error?.message, p).toBe("You don't have access.");
      }
  });
});

describe("the ABC form writer (R6.1, R6.2, R14.9, review on #46)", () => {
  it("'What happened' is required on the form", async () => {
    const { error } = await rpc("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_behavior: "   ",
    });
    expect(error?.hint).toBe("behavior_required");
  });
  it("finishing a bar record keeps its tag, adds what happened and the things checked", async () => {
    const client = randomUUID();
    const tap = (await must("familyCaregiver", "quick_log_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_tag_key: "distress_during_hygiene",
    })) as { id: string; version: number };
    const saved = (await must("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: tap.version,
      p_behavior: "Pushed the towel away at bath time.",
      p_tag_keys: ["distress_during_hygiene"],
      p_cause_checks: [
        { area: "surroundings", item_key: "too_noisy", note: "TV on" },
        { area: "body", item_key: "tired" },
      ],
      p_outcome: "more_comfortable",
    })) as { id: string; needs_finishing: boolean };
    expect(saved.id).toBe(tap.id);
    expect(saved.needs_finishing).toBe(false);
    const checks = await db.query(
      "select area, item_key, note from public.abc_cause_checks where observation_id = $1 order by area",
      [tap.id],
    );
    expect(checks.rows).toEqual([
      { area: "body", item_key: "tired", note: null },
      { area: "surroundings", item_key: "too_noisy", note: "TV on" },
    ]);
  });
  it("a bar record saved without a description stays 'to finish' (Save for later)", async () => {
    const client = randomUUID();
    const tap = (await must("familyCaregiver", "quick_log_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_tag_key: "agitation",
    })) as { version: number };
    const later = (await must("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: tap.version,
      p_behavior: "",
      p_tag_keys: ["agitation"],
      p_cause_checks: [{ area: "needs", item_key: "hungry" }],
    })) as { needs_finishing: boolean };
    expect(later.needs_finishing).toBe(true);
  });
  it("editing a good moment with no description keeps it a good moment and keeps 'What helped?' (review on #59)", async () => {
    const client = randomUUID();
    const tap = (await must("familyCaregiver", "quick_log_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_tag_key: "shared_a_laugh",
      p_note: "Sang the old song together.",
    })) as { id: string; version: number };
    const edited = (await must("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: tap.version,
      p_behavior: "",
      p_tag_keys: ["shared_a_laugh", "felt_close"],
    })) as { version: number; needs_finishing: boolean };
    expect(edited.needs_finishing).toBe(false);
    const row = async () =>
      (
        await db.query(
          "select needs_finishing, consequence from public.abc_observations where id = $1",
          [tap.id],
        )
      ).rows[0];
    expect(await row()).toEqual({
      needs_finishing: false,
      consequence: "Sang the old song together.",
    });
    // An empty string clears the note on purpose.
    const cleared = (await must("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: edited.version,
      p_behavior: "",
      p_tag_keys: ["shared_a_laugh"],
      p_consequence: "",
    })) as { version: number };
    expect(await row()).toEqual({ needs_finishing: false, consequence: null });
    // Adding a concern tag with no description makes it a record to finish.
    const concern = (await must("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: cleared.version,
      p_behavior: "",
      p_tag_keys: ["shared_a_laugh", "agitation"],
    })) as { needs_finishing: boolean };
    expect(concern.needs_finishing).toBe(true);
    // A retry without a version returns every field too.
    const retry = await must("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: null,
      p_behavior: "",
    });
    expect(retry).toHaveProperty("escalation_shown", false);
  });
  it("'Things I checked' needs a list of items that each have an area", async () => {
    for (const checks of [
      [{ item_key: "too_noisy" }],
      { area: "body", item_key: "tired" },
      [{ area: "kitchen", item_key: "too_noisy" }],
    ]) {
      const { error } = await rpc("familyCaregiver", "save_abc_observation", {
        p_circle_id: circle.circleId,
        p_client_id: randomUUID(),
        p_expected_version: null,
        p_behavior: "Saw it happen.",
        p_cause_checks: checks,
      });
      expect(error?.hint, JSON.stringify(checks)).toBe("cause_checks_invalid");
    }
  });
  it("a tag change bumps the version, and the history shows the earlier tags (review on #46)", async () => {
    const client = randomUUID();
    const first = (await must("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: null,
      p_behavior: "Asked about the bus three times.",
      p_tag_keys: ["repeated_questions"],
    })) as { id: string; version: number };
    const second = (await must("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: first.version,
      p_behavior: "Asked about the bus three times.",
      p_tag_keys: ["repeated_questions", "communication_frustration"],
    })) as { version: number };
    expect(second.version).toBe(first.version + 1);
    const tags = await db.query(
      "select tag_key from public.abc_observation_tags where abc_id = $1 order by tag_key",
      [first.id],
    );
    expect(tags.rows.map((r) => r.tag_key)).toEqual([
      "communication_frustration",
      "repeated_questions",
    ]);
    const history = await db.query(
      "select data->'tag_keys' as tags from public.record_versions where table_name = 'abc_observations' and record_id = $1",
      [first.id],
    );
    expect(history.rows.map((r) => r.tags)).toEqual([["repeated_questions"]]);
  });
  it("a helper edits only their own records; owners and family caregivers edit any", async () => {
    const client = randomUUID();
    const mine = (await must("professionalHelper", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: null,
      p_behavior: "Smiled at the song.",
      p_tag_keys: ["enjoyable_activity"],
    })) as { version: number };
    const family = await rpc("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: mine.version,
      p_behavior: "Smiled at the old song.",
      p_tag_keys: ["enjoyable_activity"],
    });
    expect(family.error).toBeNull();
    const samClient = randomUUID();
    const sams = (await must("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: samClient,
      p_expected_version: null,
      p_behavior: "Upset at the door.",
    })) as { version: number };
    const helper = await rpc("professionalHelper", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: samClient,
      p_expected_version: sams.version,
      p_behavior: "Changed.",
    });
    expect(helper.error?.message).toBe("You don't have access.");
  });
  it("'yes' to 'Is anyone in danger?' is recorded on the server and never undone", async () => {
    const client = randomUUID();
    const a = (await must("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: null,
      p_behavior: "Slipped getting up.",
      p_safety_answer_yes: true,
    })) as { id: string; version: number; escalation_shown: boolean };
    expect(a.escalation_shown).toBe(true);
    const b = (await must("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: a.version,
      p_behavior: "Slipped getting up. No injury seen.",
      p_safety_answer_yes: false,
    })) as { escalation_shown: boolean };
    expect(b.escalation_shown).toBe(true);
    await expect(
      db.query(
        "update public.abc_observations set escalation_shown = false where id = $1",
        [a.id],
      ),
    ).rejects.toThrow(/stays recorded/);
  });
  it("an observation stays in its circle", async () => {
    const o = await logged("familyCaregiver", "agitation");
    const other = (
      await db.query(
        "insert into public.care_circles (name, time_zone, created_by) values ('Other circle (test)', 'UTC', $1) returning id",
        [h.people.owner.userId],
      )
    ).rows[0].id;
    try {
      await expect(
        db.query(
          "update public.abc_observations set circle_id = $1 where id = $2",
          [other, o.id],
        ),
      ).rejects.toThrow(/stays in its care circle/);
    } finally {
      await db.query("delete from public.care_circles where id = $1", [other]);
    }
  });
});

describe("the intake's bar step (R14.15)", () => {
  it("suggests matching buttons with their reasons, keeps three positive ones, and saves nothing", async () => {
    const rows = (await must("owner", "suggest_bar_tags", {
      p_circle_id: circle.circleId,
      p_situation_keys: ["bath_time_hard", "hard_to_hear", "dressing_hard"],
    })) as {
      tag_key: string;
      polarity: string;
      reasons: string[];
      basis: string;
    }[];
    expect(rows).toHaveLength(8);
    expect(rows.filter((r) => r.polarity === "positive")).toHaveLength(3);
    const hygiene = rows.find((r) => r.tag_key === "distress_during_hygiene")!;
    expect(hygiene.basis).toBe("situation");
    expect(hygiene.reasons).toEqual([
      "Suggested because you told us bath time is hard",
      "Suggested because you told us getting dressed is hard",
    ]);
    expect(
      rows.find((r) => r.tag_key === "communication_frustration"),
    ).toMatchObject({ basis: "situation" });
    expect(await bar()).toEqual(DEFAULT_BAR);
  });
  it("with nothing checked it suggests the default bar; an unknown situation is refused", async () => {
    const rows = (await must("owner", "suggest_bar_tags", {
      p_circle_id: circle.circleId,
      p_situation_keys: [],
    })) as { tag_key: string }[];
    expect(rows.map((r) => r.tag_key).sort()).toEqual([...DEFAULT_BAR].sort());
    const { error } = await rpc("owner", "suggest_bar_tags", {
      p_circle_id: circle.circleId,
      p_situation_keys: ["has_alzheimers"],
    });
    expect(error?.hint).toBe("situation_unknown");
  });
});

describe("Pattern noticed cards for the bar (3.2 done-when, R14.16, property AA)", () => {
  it("the add card appears at exactly 4 logs in 7 days, and not at 3", async () => {
    for (let i = 0; i < 3; i++)
      await logged("familyCaregiver", "medication_declined", i);
    // One more, but outside the 7 days, does not count.
    await logged("familyCaregiver", "medication_declined", 9);
    expect(
      (await flags()).filter((f) => f.tag_key === "medication_declined"),
    ).toEqual([]);
    const fourth = await logged("professionalHelper", "medication_declined", 1);
    const add = (await flags()).filter(
      (f) => f.tag_key === "medication_declined",
    );
    expect(add).toHaveLength(1);
    expect(add[0].kind).toBe("bar_add");
    expect(add[0].evidence).toHaveLength(4);
    expect(add[0].evidence).toContain(fourth.id);
    // The bar does not change until the owner says so.
    expect(await bar()).toEqual(DEFAULT_BAR);
  });
  it("the hide card appears after 30 days without a log, and not at 29", async () => {
    await db.query(
      "update public.circle_bar_buttons set created_at = now() - interval '31 days' where circle_id = $1 and tag_key in ('wandering_or_exit_seeking', 'sleep_or_late_day_changes')",
      [circle.circleId],
    );
    await db.query(
      "update public.circle_bar_buttons set created_at = now() - interval '29 days' where circle_id = $1 and tag_key = 'distress_during_hygiene'",
      [circle.circleId],
    );
    // A log 29 days ago keeps late-day changes on the bar.
    await logged("familyCaregiver", "sleep_or_late_day_changes", 29);
    const hide = (await flags()).filter((f) => f.kind === "bar_hide");
    expect(hide.map((f) => f.tag_key)).toEqual(["wandering_or_exit_seeking"]);
  });
  it("hiding a button deletes no observation, and writes the bar and decision entries", async () => {
    await db.query(
      "update public.circle_bar_buttons set created_at = now() - interval '40 days' where circle_id = $1 and tag_key = 'agitation'",
      [circle.circleId],
    );
    await db.query(
      "update public.abc_observations set observed_at = now() - interval '35 days' where circle_id = $1 and 'agitation' = any (tag_keys)",
      [circle.circleId],
    );
    const card = (await flags()).find(
      (f) => f.kind === "bar_hide" && f.tag_key === "agitation",
    )!;
    const count = async () =>
      Number(
        (
          await db.query(
            "select count(*) from public.abc_observation_tags where circle_id = $1 and tag_key = 'agitation'",
            [circle.circleId],
          )
        ).rows[0].count,
      );
    const before = await count();
    expect(before).toBeGreaterThan(0);
    const saved = await audits("bar_buttons_saved");
    const decided = await audits("bar_flag_decided");
    await must("owner", "decide_bar_flag", {
      p_flag_id: card.id,
      p_decision: "accept",
    });
    expect(await bar()).not.toContain("agitation");
    expect(await count()).toBe(before);
    expect(await audits("bar_buttons_saved")).toBe(saved + 1);
    expect(await audits("bar_flag_decided")).toBe(decided + 1);
    // The tag is still available in the ABC form.
    const form = await rpc("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_behavior: "Upset in the hallway.",
      p_tag_keys: ["agitation"],
    });
    expect(form.error).toBeNull();
  });
  it("accepting the add card adds the button; a dismissed card stays away for 14 days", async () => {
    const add = (await flags()).find(
      (f) => f.tag_key === "medication_declined",
    )!;
    await must("owner", "decide_bar_flag", {
      p_flag_id: add.id,
      p_decision: "accept",
    });
    expect(await bar()).toContain("medication_declined");
    const hide = (await flags()).find(
      (f) => f.tag_key === "wandering_or_exit_seeking",
    )!;
    await must("owner", "decide_bar_flag", {
      p_flag_id: hide.id,
      p_decision: "dismiss",
    });
    expect(
      (await flags()).filter((f) => f.tag_key === "wandering_or_exit_seeking"),
    ).toEqual([]);
    const again = await rpc("owner", "decide_bar_flag", {
      p_flag_id: hide.id,
      p_decision: "accept",
    });
    expect(again.error?.hint).toBe("card_decided");
  });
  it("only the owner sees and decides the cards", async () => {
    for (const p of ["familyCaregiver", "professionalHelper"] as Persona[]) {
      const { error } = await rpc(p, "evaluate_bar_flags", {
        p_circle_id: circle.circleId,
      });
      expect(error?.message, p).toBe("You don't have access.");
    }
  });
  it("a dismissed card stays away for 14 days and then comes back", async () => {
    const dismissed = (
      await db.query(
        "select id from public.review_flags where circle_id = $1 and kind = 'bar_hide' and tag_key = 'wandering_or_exit_seeking' and dismissed_at is not null",
        [circle.circleId],
      )
    ).rows[0].id as string;
    const wandering = async () =>
      (await flags()).filter((f) => f.tag_key === "wandering_or_exit_seeking");
    const dismissedDaysAgo = (days: number) =>
      db.query(
        "update public.review_flags set dismissed_at = now() - make_interval(days => $2) where id = $1",
        [dismissed, days],
      );
    await dismissedDaysAgo(13);
    expect(await wandering()).toEqual([]);
    await dismissedDaysAgo(15);
    const back = await wandering();
    expect(back).toHaveLength(1);
    expect(back[0].id).not.toBe(dismissed);
  });
  it("accepting a card for a change already made in settings changes nothing (review on #59)", async () => {
    const card = (await flags()).find(
      (f) => f.tag_key === "wandering_or_exit_seeking",
    )!;
    const now = (await bar()).map((t) =>
      t === "wandering_or_exit_seeking" ? "felt_close" : t,
    );
    await must("owner", "save_bar_buttons", {
      p_circle_id: circle.circleId,
      p_tag_keys: now,
    });
    const saved = await audits("bar_buttons_saved");
    const decided = await audits("bar_flag_decided");
    const result = await must("owner", "decide_bar_flag", {
      p_flag_id: card.id,
      p_decision: "accept",
    });
    expect(result).toMatchObject({ decision: "accept", already_done: true });
    expect(await bar()).toEqual(now);
    expect(await audits("bar_buttons_saved")).toBe(saved);
    expect(await audits("bar_flag_decided")).toBe(decided + 1);
  });
  it("on a full bar the add card still appears, and accepting it says the bar is full", async () => {
    expect(await bar()).toHaveLength(8);
    for (let i = 0; i < 4; i++)
      await logged("familyCaregiver", "communication_frustration", i);
    const card = (await flags()).find(
      (f) => f.tag_key === "communication_frustration",
    )!;
    expect(card.kind).toBe("bar_add");
    const full = await rpc("owner", "decide_bar_flag", {
      p_flag_id: card.id,
      p_decision: "accept",
    });
    expect(full.error?.hint).toBe("bar_full");
    expect(await bar()).toHaveLength(8);
    await must("owner", "decide_bar_flag", {
      p_flag_id: card.id,
      p_decision: "dismiss",
    });
  });
  it("two owner tabs opening Today at once leave one open card per tag", async () => {
    for (let i = 0; i < 4; i++)
      await logged("familyCaregiver", "changes_around_meals_or_activities", i);
    await Promise.all([flags(), flags(), flags()]);
    const { rows } = await db.query(
      "select tag_key, count(*)::int as n from public.review_flags where circle_id = $1 and kind in ('bar_add', 'bar_hide') and dismissed_at is null and accepted_at is null group by tag_key having count(*) > 1",
      [circle.circleId],
    );
    expect(rows).toEqual([]);
  });
  /** Runs `fn` as the owner inside one transaction, then rolls it back. now() is fixed inside. */
  async function asOwnerRolledBack(fn: () => Promise<void>) {
    await db.query("begin");
    try {
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: h.people.owner.userId, role: "authenticated" }),
      ]);
      await fn();
    } finally {
      await db.query("rollback");
    }
  }
  const hideCards = async () =>
    (
      await db.query(
        "select f.tag_key, b.polarity from public.evaluate_bar_flags($1) f join public.behavior_tags b on b.key = f.tag_key where f.kind = 'bar_hide'",
        [circle.circleId],
      )
    ).rows as { tag_key: string; polarity: string }[];
  it("at exactly 30 days a log still counts; one second more and the hide card appears", async () => {
    await asOwnerRolledBack(async () => {
      await db.query(
        "update public.circle_bar_buttons set created_at = now() - interval '30 days' where circle_id = $1 and tag_key = 'repeated_questions'",
        [circle.circleId],
      );
      const logAt = (sql: string) =>
        db.query(
          `update public.abc_observations set observed_at = ${sql} where circle_id = $1 and 'repeated_questions' = any (tag_keys)`,
          [circle.circleId],
        );
      await logAt("now() - interval '30 days'");
      expect((await hideCards()).map((c) => c.tag_key)).not.toContain(
        "repeated_questions",
      );
      await logAt("now() - interval '30 days 1 second'");
      expect((await hideCards()).map((c) => c.tag_key)).toContain(
        "repeated_questions",
      );
    });
  });
  it("a positive button is not offered for hiding when the bar has only the minimum of three", async () => {
    await asOwnerRolledBack(async () => {
      // Down to three positive buttons, all on the bar for 40 days with no log in 30.
      await db.query(
        "delete from public.circle_bar_buttons where circle_id = $1 and tag_key = 'felt_close'",
        [circle.circleId],
      );
      await db.query(
        "update public.circle_bar_buttons set created_at = now() - interval '40 days' where circle_id = $1",
        [circle.circleId],
      );
      await db.query(
        "update public.abc_observations o set observed_at = now() - interval '40 days' where circle_id = $1 and exists (select 1 from unnest(o.tag_keys) x join public.behavior_tags b on b.key = x where b.polarity = 'positive')",
        [circle.circleId],
      );
      expect(
        (await hideCards()).filter((c) => c.polarity === "positive"),
      ).toEqual([]);
      // With a fourth positive button, the old ones may be offered.
      await db.query(
        "insert into public.circle_bar_buttons (circle_id, tag_key, sort_order) values ($1, 'felt_close', 8)",
        [circle.circleId],
      );
      expect(
        (await hideCards()).filter((c) => c.polarity === "positive").length,
      ).toBeGreaterThan(0);
    });
  });
  it("bar audit entries hold fixed keys and ids only, no free text (P-4)", async () => {
    const { rows } = await db.query(
      "select action, metadata from public.audit_log where circle_id = $1 and action in ('bar_buttons_saved', 'bar_flag_decided')",
      [circle.circleId],
    );
    expect(rows.length).toBeGreaterThan(0);
    const keys = {
      bar_buttons_saved: ["before", "card_id", "tags", "via"],
      bar_flag_decided: ["already_done", "decision", "kind", "tag"],
    } as Record<string, string[]>;
    const leaves = (v: unknown): unknown[] =>
      Array.isArray(v) ? v.flatMap(leaves) : [v];
    for (const r of rows) {
      for (const [k, v] of Object.entries(r.metadata as object)) {
        expect(keys[r.action], `${r.action}.${k}`).toContain(k);
        for (const leaf of leaves(v))
          expect(
            typeof leaf === "boolean" ||
              /^[a-z][a-z_]*$/.test(String(leaf)) ||
              /^[0-9a-f-]{36}$/.test(String(leaf)),
            `${r.action}.${k}: ${String(leaf)}`,
          ).toBe(true);
      }
    }
  });
  it("a card can only point at observations in its own circle", async () => {
    await expect(
      db.query(
        "insert into public.review_flags (circle_id, kind, tag_key, window_days, threshold, evidence) values ($1, 'bar_add', 'felt_close', 7, 4, $2)",
        [circle.circleId, [randomUUID()]],
      ),
    ).rejects.toThrow(/its care circle/);
  });
});
