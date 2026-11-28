import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkFile, checkTree } from "./care-instructions-guard.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

describe("care instructions: no guidance, suggestion or AI write path (task 1.6, R3.5, S-10)", () => {
  it("the real src/ tree passes", () => {
    expect(checkTree(ROOT)).toEqual([]);
  });

  it("flags guidance, suggestion and AI code that mentions care instructions", () => {
    const write = 'await db.rpc("save_clinician_instruction", args)';
    const read = 'await db.from("clinician_instructions").select("*")';
    for (const path of [
      "src/server/guidance/respond.ts",
      "src/server/suggestions.ts",
      "src/server/suggestion/plan.ts",
      "src/server/ai/prompt.ts",
      "src/app/api/guidance/route.ts",
      "src/lib/llm-client.ts",
    ]) {
      expect(checkFile(path, write), path).toHaveLength(1);
      expect(checkFile(path, read), path).toHaveLength(1);
    }
  });

  it("flags guidance, suggestion and AI code that touches clinician recommendations (2.5, R13.7)", () => {
    for (const text of [
      'rpc("add_clinician_recommendation", args)',
      'rpc("decide_clinician_recommendation", args)',
      'from("clinician_recommendations").select("*")',
    ])
      for (const path of [
        "src/server/guidance/respond.ts",
        "src/server/suggestions/plan.ts",
      ])
        expect(checkFile(path, text), `${path}: ${text}`).toHaveLength(1);
    // Any other file must be on ALLOWED_WRITERS to call the writers (review on #69).
    for (const fn of [
      "add_clinician_recommendation",
      "decide_clinician_recommendation",
    ])
      expect(
        checkFile("src/app/plan/page.tsx", `rpc("${fn}", args)`),
        fn,
      ).toHaveLength(1);
  });
  it("flags a call to the write function from any file not on the allow list", () => {
    expect(
      checkFile(
        "src/app/profile/page.tsx",
        'rpc("save_clinician_instruction")',
      ),
    ).toHaveLength(1);
  });

  it("allows reading care instructions outside guidance code, and unrelated words", () => {
    expect(
      checkFile(
        "src/app/profile/page.tsx",
        'from("clinician_instructions").select("title")',
      ),
    ).toEqual([]);
    expect(
      checkFile("src/server/aid-kit.ts", 'from("clinician_instructions")'),
    ).toEqual([]);
    expect(
      checkFile("src/server/guidance/match.ts", "const cards = loadCards();"),
    ).toEqual([]);
  });
});
