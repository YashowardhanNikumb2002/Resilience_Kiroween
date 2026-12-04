/**
 * Extra details on tasks (proposed task 2.11, R4.18 proposed; review on #115). Writes go through
 * the real API as the owner (save_routine_template()), reads as each persona. Covers the three
 * cases Yash asked for: the refusals, keeping the text on a save that leaves it out, and a helper
 * reading it. Everyone in the care circle sees the details, helpers too (option A, 2026-12-01).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createHarness,
  seedCircle,
  type Harness,
  type SeededCircle,
} from "./harness";

let h: Harness;
let circle: SeededCircle;
let templateId: string;
let version: number;

type Task = Record<string, unknown>;
const walk = (extra: Task = {}): Task => ({
  name: "Morning walk",
  time_group: "morning",
  is_medication_related: false,
  category: "activity",
  ...extra,
});

/** Saves the routine as the owner and keeps the new version for the next save. */
async function save(tasks: Task[]) {
  const { data, error } = await h.people.owner.client.rpc(
    "save_routine_template",
    {
      p_circle_id: circle.circleId,
      p_template_id: templateId ?? null,
      p_expected_version: templateId ? version : null,
      p_name: "Test routine",
      p_is_active: true,
      p_tasks: tasks,
    },
  );
  if (!error && data) {
    templateId = (data as { id: string }).id;
    version = (data as { version: number }).version;
  }
  return { data, error };
}

async function readDetails(persona: "owner" | "professionalHelper") {
  const { data, error } = await h.people[persona].client
    .from("task_definitions")
    .select("id, name, details")
    .eq("template_id", templateId)
    .eq("is_active", true);
  expect(error).toBeNull();
  return data ?? [];
}

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
});

afterAll(async () => {
  await circle?.remove();
  await h?.cleanup();
});

describe("extra details on tasks", () => {
  it("saves ordinary details, and a professional helper reads them (option A)", async () => {
    const { error } = await save([walk({ details: "Use the blue cup." })]);
    expect(error).toBeNull();
    expect((await readDetails("owner"))[0]?.details).toBe("Use the blue cup.");
    expect((await readDetails("professionalHelper"))[0]?.details).toBe(
      "Use the blue cup.",
    );
  });

  it("refuses medication words for every writer", async () => {
    const { error } = await save([walk({ details: "Give 10 mg with food." })]);
    expect(error?.hint).toBe("medication_words");
  });

  it("refuses a diagnosis or a stage", async () => {
    for (const text of [
      "He is in stage 3, go slowly.",
      "Since the diagnosis he naps more.",
      "Moderate dementia, offer two choices.",
    ]) {
      const { error } = await save([walk({ details: text })]);
      expect(error?.hint, text).toBe("diagnosis_words");
    }
  });

  it("keeps the stored text when a save leaves the details out, and clears it on an empty value", async () => {
    const [task] = await readDetails("owner");
    expect(task?.details).toBe("Use the blue cup.");
    // Same task, no "details" key: the text stays.
    let r = await save([walk({ id: task.id })]);
    expect(r.error).toBeNull();
    expect((await readDetails("owner"))[0]?.details).toBe("Use the blue cup.");
    // An empty string clears it.
    r = await save([walk({ id: task.id, details: "" })]);
    expect(r.error).toBeNull();
    expect((await readDetails("owner"))[0]?.details).toBeNull();
  });
  it("refuses extra details on a new medication task (S-4, review on #3)", async () => {
    const { error } = await save([
      walk({
        name: "Morning pills",
        is_medication_related: true,
        details: "Give at 8 with breakfast.",
      }),
    ]);
    expect(error?.hint).toBe("details_on_medication_task");
  });
  it("refuses switching a task with extra details to medication, unless the details are cleared", async () => {
    let r = await save([walk({ details: "Use the blue cup." })]);
    expect(r.error).toBeNull();
    const [task] = await readDetails("owner");
    expect(task?.details).toBe("Use the blue cup.");
    // Switched to medication, "details" left out: the stored text would stay, so it is refused.
    r = await save([walk({ id: task.id, is_medication_related: true })]);
    expect(r.error?.hint).toBe("details_on_medication_task");
    expect((await readDetails("owner"))[0]?.details).toBe("Use the blue cup.");
    // The empty value that src/lib/routine-input.ts sends for a medication task clears it.
    r = await save([
      walk({ id: task.id, is_medication_related: true, details: "" }),
    ]);
    expect(r.error).toBeNull();
    expect((await readDetails("owner"))[0]?.details).toBeNull();
  });
});
