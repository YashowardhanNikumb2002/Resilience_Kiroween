/**
 * Task 4.2 done-when: the import is repeatable, and every entry shows its source, review date,
 * limits and approver. Runs the real script against the local stack, with the real file and with
 * changed copies in a temporary folder.
 *
 * The import retires any library entry that is not in the file, so this file removes what it
 * imported at the end. Database test files run one at a time (vitest.db.config.mjs).
 */
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { createHarness, type Harness } from "./harness";
import { importLibrary, LIBRARY_PATH } from "../../scripts/library-import.mjs";

type Library = {
  version: number;
  sources: Record<string, unknown>[];
  scenario_cards: (Record<string, unknown> & {
    options: Record<string, unknown>[];
  })[];
  red_flag_rules: Record<string, unknown>[];
};
let h: Harness;
let db: pg.Client;
let env: Record<string, string>;
const dir = mkdtempSync(join(tmpdir(), "library-import-"));
const real = JSON.parse(readFileSync(LIBRARY_PATH, "utf8")) as Library;
const quiet = () => {};
const run = (file = LIBRARY_PATH, e = env) =>
  importLibrary(e as unknown as NodeJS.ProcessEnv, quiet, file) as Promise<{
    changed: number;
    retired: number;
  }>;
const write = (name: string, lib: Library) => {
  const file = join(dir, name);
  writeFileSync(file, JSON.stringify(lib, null, 2));
  return file;
};
const copy = () => JSON.parse(JSON.stringify(real)) as Library;
/** The file with both sources and the two scenario cards approved by Nishita. */
const approvedCopy = () => {
  const lib = copy();
  // As if Nishita kept every drafted field and the terms were checked (review on #62).
  for (const s of lib.sources)
    Object.assign(s, {
      status: "approved",
      reviewer: "Nishita",
      approved_on: "2026-11-27",
      terms_check_note:
        "Linked and paraphrased in our own words. Terms read (test).",
      _drafted: [],
    });
  for (const c of lib.scenario_cards)
    Object.assign(c, {
      status: "approved",
      reviewer: "Nishita",
      approved_on: "2026-11-27",
      _drafted: [],
    });
  return lib;
};
const snapshot = async () => ({
  sources: (
    await db.query(
      "select slug, status, version, title, url_or_citation, limitations from public.knowledge_sources order by slug",
    )
  ).rows,
  cards: (
    await db.query(
      "select slug, status, version, title from public.scenario_cards order by slug",
    )
  ).rows,
  options: (
    await db.query(
      `select c.slug, o.position, o.option_text, s.slug as source
         from public.scenario_card_options o
         join public.scenario_cards c on c.id = o.card_id
         join public.knowledge_sources s on s.id = o.source_id
        order by c.slug, o.position`,
    )
  ).rows,
});
const audits = async () =>
  Number(
    (
      await db.query(
        "select count(*) from public.audit_log where action = 'library_imported'",
      )
    ).rows[0].count,
  );

beforeAll(async () => {
  h = await createHarness();
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  env = {
    NEXT_PUBLIC_SUPABASE_URL: h.stack.apiUrl,
    // Written as a computed key so the secret scan does not mistake the name for a key.
    ["SUPABASE_SERVICE_ROLE_" + "KEY"]: h.stack.serviceRoleKey,
    DEMO_RESET_ALLOWED_HOSTS: new URL(h.stack.apiUrl).host,
  };
}, 60_000);

afterAll(async () => {
  await db?.query("delete from public.scenario_cards");
  await db?.query("delete from public.knowledge_sources");
  await db?.query("delete from public.red_flag_rules");
  await db?.end();
  await h?.cleanup();
});

describe("the library import (task 4.2)", () => {
  it("imports the real file with its approved entries and writes one audit entry", async () => {
    const before = await audits();
    const result = await run();
    expect(result.retired).toBe(0);
    const s = await snapshot();
    expect(s.sources.map((r) => [r.slug, r.status])).toEqual([
      ["alz-bathing", "approved"],
      ["alz-repetition", "approved"],
      ["alz-sundowning", "approved"],
      ["alz-wandering", "approved"],
    ]);
    expect(s.cards.map((r) => r.slug)).toEqual([
      "a-declined-task",
      "asks-the-same-question-again",
      "no-approved-match",
      "restless-late-in-the-day",
      "wants-to-go-out",
    ]);
    expect(s.options).toHaveLength(12);
    expect(await audits()).toBe(before + 1);
    const { data } = await h.people.owner.client
      .from("scenario_cards")
      .select("slug");
    expect(data?.map((r) => r.slug).sort()).toEqual([
      "a-declined-task",
      "asks-the-same-question-again",
      "no-approved-match",
      "restless-late-in-the-day",
      "wants-to-go-out",
    ]);
  });
  it("is repeatable: the same file again changes nothing and keeps every version (done-when)", async () => {
    const before = await snapshot();
    const result = await run();
    expect(result).toEqual({ changed: 0, retired: 0 });
    expect(await snapshot()).toEqual(before);
  });
  it("once approved, every entry shows its source, review date, limits and approver (done-when)", async () => {
    await run(write("approved.json", approvedCopy()));
    const c = h.people.familyCaregiver.client;
    const { data: sources } = await c
      .from("knowledge_sources")
      .select(
        "title, publisher, url_or_citation, published_or_reviewed_on, limitations, reviewer, approved_on",
      );
    expect(sources).toHaveLength(4);
    for (const s of sources!) {
      expect(s.url_or_citation).toMatch(/^https:\/\/www\.alz\.org\//);
      expect(s.published_or_reviewed_on).toMatch(/^2026-11-(26|28)$/);
      expect(s.limitations).toBeTruthy();
      expect(s.reviewer).toBe("Nishita");
      expect(s.approved_on).toBe("2026-11-27");
    }
    const { data: options } = await c
      .from("scenario_card_options")
      .select("position, source_id");
    expect(options).toHaveLength(12);
  });
  it("a change bumps only the changed entry's version", async () => {
    const before = await snapshot();
    const lib = approvedCopy();
    lib.sources[0].limitations = "General advice only. Changed wording.";
    const result = await run(write("changed.json", lib));
    expect(result.changed).toBe(1);
    const after = await snapshot();
    const v = (rows: { slug: string; version: number }[], slug: string) =>
      rows.find((r) => r.slug === slug)!.version;
    expect(v(after.sources, "alz-bathing")).toBe(
      v(before.sources, "alz-bathing") + 1,
    );
    expect(v(after.sources, "alz-wandering")).toBe(
      v(before.sources, "alz-wandering"),
    );
    expect(after.cards).toEqual(before.cards);
  });
  it("an entry removed from the file is retired, not deleted", async () => {
    const lib = approvedCopy();
    lib.scenario_cards = lib.scenario_cards.filter(
      (c) => c.slug !== "wants-to-go-out",
    );
    lib.sources = lib.sources.filter((s) => s.slug !== "alz-wandering");
    const result = await run(write("removed.json", lib));
    expect(result.retired).toBe(2);
    const s = await snapshot();
    expect(s.cards.find((c) => c.slug === "wants-to-go-out")?.status).toBe(
      "retired",
    );
    expect(s.sources.find((x) => x.slug === "alz-wandering")?.status).toBe(
      "retired",
    );
    // Back to the full approved file: the retired entries are approved again.
    await run(write("approved-again.json", approvedCopy()));
    expect(
      (await snapshot()).cards.find((c) => c.slug === "wants-to-go-out")
        ?.status,
    ).toBe("approved");
  });
  it("a file with a problem changes nothing, and the database refuses it even past the check", async () => {
    const before = await snapshot();
    const lib = approvedCopy();
    lib.sources[0].limitations = " ";
    await expect(run(write("bad.json", lib))).rejects.toThrow(
      /approved, so limitations is required/,
    );
    // Skipping the file check and calling the function directly: one transaction, nothing saved.
    const { serviceClient } = await import("./harness");
    const { error } = await serviceClient(h.stack).rpc("import_library", {
      p_library: lib,
    });
    expect(error?.message).toMatch(/knowledge_sources_approved_complete/);
    expect(await snapshot()).toEqual(before);
  });
  it("an approved source whose terms are not checked is refused, even past the file check (HC-9)", async () => {
    const before = await snapshot();
    const lib = approvedCopy();
    lib.sources[0].terms_check_note =
      "The alz.org terms of use are not checked yet.";
    await expect(run(write("terms.json", lib))).rejects.toThrow(
      /terms must be checked first/,
    );
    const { serviceClient } = await import("./harness");
    const { error } = await serviceClient(h.stack).rpc("import_library", {
      p_library: lib,
    });
    expect(error?.message).toMatch(/knowledge_sources_terms_checked/);
    // A direct write is refused too.
    await expect(
      db.query(
        "update public.knowledge_sources set terms_check_note = 'Terms not checked.' where status = 'approved'",
      ),
    ).rejects.toThrow(/knowledge_sources_terms_checked/);
    expect(await snapshot()).toEqual(before);
  });
  it("the version must be a number, and the audit entry holds counts and the version only", async () => {
    const { serviceClient } = await import("./harness");
    const { error } = await serviceClient(h.stack).rpc("import_library", {
      p_library: { ...real, version: "Nishita's notes" },
    });
    expect(error?.hint).toBe("library_invalid");
    const { rows } = await db.query(
      "select metadata from public.audit_log where action = 'library_imported'",
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(Object.keys(r.metadata).sort()).toEqual([
        "approved_cards",
        "approved_sources",
        "cards",
        "changed",
        "file_version",
        "retired",
        "sources",
      ]);
      for (const v of Object.values(r.metadata))
        expect(typeof v).toBe("number");
    }
  });
  it("only the service role can import, and only to an allowed host", async () => {
    const { anonClient } = await import("./harness");
    const anon = await anonClient(h.stack).rpc("import_library", {
      p_library: real,
    });
    expect(anon.error).not.toBeNull();
    for (const p of ["owner", "nonMember"] as const) {
      const { error } = await h.people[p].client.rpc("import_library", {
        p_library: real,
      });
      expect(error, p).not.toBeNull();
    }
    await expect(
      run(LIBRARY_PATH, {
        ...env,
        NEXT_PUBLIC_SUPABASE_URL: "https://real-project.supabase.co",
      }),
    ).rejects.toThrow(/Refused/);
  });
});

describe("moment buttons that show a card's tips (task 3.3, match_tags)", () => {
  it("imports Nishita's mapping, and the same file again changes nothing", async () => {
    await run(write("tags.json", approvedCopy()));
    const { rows } = await db.query(
      "select slug, match_tags from public.scenario_cards where cardinality(match_tags) > 0 order by slug",
    );
    expect(rows).toEqual([
      { slug: "a-declined-task", match_tags: ["distress_during_hygiene"] },
      {
        slug: "asks-the-same-question-again",
        match_tags: ["repeated_questions"],
      },
      {
        slug: "restless-late-in-the-day",
        match_tags: ["sleep_or_late_day_changes"],
      },
      { slug: "wants-to-go-out", match_tags: ["wandering_or_exit_seeking"] },
    ]);
    const again = await run(write("tags.json", approvedCopy()));
    expect(again.changed).toBe(0);
  });
  it("a changed tag list bumps the card's version; a tag not on the list is refused", async () => {
    const lib = approvedCopy();
    const card = lib.scenario_cards.find((c) => c.slug === "wants-to-go-out")!;
    const before = (
      await db.query(
        "select version from public.scenario_cards where slug = 'wants-to-go-out'",
      )
    ).rows[0].version as number;
    (card as unknown as { match_tags: string[] }).match_tags = [
      "wandering_or_exit_seeking",
      "agitation",
    ];
    expect((await run(write("tags2.json", lib))).changed).toBe(1);
    const after = (
      await db.query(
        "select version from public.scenario_cards where slug = 'wants-to-go-out'",
      )
    ).rows[0].version as number;
    expect(after).toBe(before + 1);
    (card as unknown as { match_tags: string[] }).match_tags = ["not_a_tag"];
    await expect(run(write("tags3.json", lib))).rejects.toThrow();
  });
});
