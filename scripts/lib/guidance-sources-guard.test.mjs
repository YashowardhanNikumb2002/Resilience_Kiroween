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
  it("leaves code outside guidance, suggestion and AI paths alone", () => {
    expect(
      checkFile("src/app/handoff/page.tsx", 'db.from("handoffs").select("*")'),
    ).toEqual([]);
  });
});
