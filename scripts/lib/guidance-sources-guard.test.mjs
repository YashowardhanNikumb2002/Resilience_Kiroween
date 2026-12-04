import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkFile, checkTree } from "./guidance-sources-guard.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

describe("guidance reads only the approved library (task 4.1, R7.5, P-2)", () => {
  it("the real src/ tree passes", () => {
    expect(checkTree(ROOT)).toEqual([]);
  });
  it("flags guidance code that reads caregiver-written tables", () => {
    for (const table of [
      "abc_observations",
      "handoffs",
      "handoff_observations",
      "task_entries",
      "clinician_instructions",
    ]) {
      expect(
        checkFile(
          "src/server/guidance/context.ts",
          `await db.from("${table}").select("*")`,
        ),
        table,
      ).toHaveLength(1);
    }
  });
  it("flags other database functions, network calls and web addresses", () => {
    expect(
      checkFile("src/server/guidance/respond.ts", 'db.rpc("read_handoff")'),
    ).toHaveLength(1);
    expect(
      checkFile(
        "src/app/api/guidance/route.ts",
        'await fetch("https://forum.example.org/search")',
      ),
    ).toHaveLength(1);
    expect(
      checkFile("src/server/ai/prompt.ts", 'const u = "https://example.org";'),
    ).toHaveLength(1);
  });
  it("allows a literal /api/ path of this app, and nothing wider (task 4.4)", () => {
    const at = "src/components/guidance/GuidanceFlow.tsx";
    expect(
      checkFile(at, 'await fetch("/api/guidance", { method: "POST" })'),
    ).toEqual([]);
    expect(checkFile(at, "await fetch(`/api/guidance`)")).toEqual([]);
    expect(checkFile(at, "await fetch(url)")).toHaveLength(1);
    expect(checkFile(at, "await fetch(`/api/${route}`)")).toHaveLength(1);
    expect(checkFile(at, 'await fetch("//evil.example/api/x")')).toHaveLength(
      1,
    );
    expect(
      checkFile(at, 'await fetch("https://example.org/api/guidance")'),
    ).toHaveLength(1);
    expect(
      checkFile(at, 'await fetch("/api/guidance"); await fetch(other)'),
    ).toHaveLength(1);
  });
  it("allows the library, guidance fields and the provenance function", () => {
    expect(
      checkFile(
        "src/server/guidance/match.ts",
        [
          'db.from("scenario_cards").select("*")',
          'db.from("scenario_card_options").select("*")',
          'db.from("knowledge_sources").select("title")',
          'db.from("red_flag_rules").select("*")',
          'db.from("profile_fields").select("id")',
          'db.rpc("record_guidance_request", args)',
        ].join("\n"),
      ),
    ).toEqual([]);
  });
  it("lets only the adapter name the OpenAI Responses address (task 5.3)", () => {
    const url = '"https://api.openai.com/v1/responses"';
    expect(
      checkFile(
        "src/server/guidance/model.ts",
        `export const OPENAI_RESPONSES_URL = ${url};\nconst send = options.fetchImpl ?? fetch;\nawait send(OPENAI_RESPONSES_URL, init);`,
      ),
    ).toEqual([]);
    // Another address, a direct fetch(...) call, or the same address in another file.
    expect(
      checkFile(
        "src/server/guidance/model.ts",
        `const u = ${url}; const v = "https://example.org/v1";`,
      ),
    ).toHaveLength(1);
    expect(
      checkFile(
        "src/server/guidance/model.ts",
        "await fetch(OPENAI_RESPONSES_URL)",
      ),
    ).toHaveLength(1);
    expect(
      checkFile("src/server/guidance/engine.ts", `const u = ${url};`),
    ).toHaveLength(1);
  });
  it("lets trends code import only GuidanceModel and summarizeWeek from the adapter (task 5.3)", () => {
    const at = "src/server/trends/week-summary.ts";
    for (const ok of [
      'import type { GuidanceModel } from "@/server/guidance/model";',
      'import { type GuidanceModel, summarizeWeek } from "../guidance/model";',
      'import { summarizeWeek as s } from "@/server/guidance/model.ts";',
      'import { fixedSections } from "./sections";',
      'import "server-only";',
    ])
      expect(checkFile(at, ok), ok).toEqual([]);
    for (const bad of [
      'import { guidanceModelFromEnv } from "@/server/guidance/model";',
      'import { respond } from "@/server/guidance/respond";',
      'import type { Input } from "../guidance/input";',
      'import * as m from "@/server/guidance/model";',
      'import model from "@/server/guidance/model";',
      'export { GuidanceModel } from "@/server/guidance/model";',
      'import "@/server/guidance/engine";',
      'const m = await import("@/server/guidance/model");',
      "const m = await import(name);",
    ])
      expect(checkFile(at, bad), bad).not.toEqual([]);
    // The rule covers every file in trends, and no file outside it.
    expect(
      checkFile(
        "src/server/trends/facts.ts",
        'import { respond } from "@/server/guidance/respond";',
      ),
    ).toHaveLength(1);
    expect(
      checkFile(
        "src/server/progress.ts",
        'import { guidanceModelFromEnv } from "./guidance/model";',
      ),
    ).toEqual([]);
  });
  it("leaves code outside guidance, suggestion and AI paths alone", () => {
    expect(
      checkFile("src/app/handoff/page.tsx", 'db.from("handoffs").select("*")'),
    ).toEqual([]);
  });
});
