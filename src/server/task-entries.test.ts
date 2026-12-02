import { describe, expect, it } from "vitest";
import { mergeEdit, parseTaskEntryInput, toRpcArgs } from "./task-entries";

// The dose concern kind (task 2.10, R4.13; review on #129): how the route reads it and how an edit
// that leaves it out is filled in. The database checks the same rules again.
const base = {
  circleId: "11111111-1111-4111-8111-111111111111",
  clientId: "22222222-2222-4222-8222-222222222222",
  taskDefinitionId: "33333333-3333-4333-8333-333333333333",
  entryDate: "2026-12-01",
  status: "offered",
};
const parsed = (over: Record<string, unknown>) => {
  const r = parseTaskEntryInput({ ...base, ...over });
  if (!r.ok) throw new Error(JSON.stringify(r.fieldErrors));
  return r.value;
};

describe("reading the dose concern kind", () => {
  it("keeps each kind that comes with a concern", () => {
    for (const kind of ["unsure", "missed", "double"])
      expect(
        parsed({ medicationConcern: true, medicationConcernKind: kind })
          .medicationConcernKind,
        kind,
      ).toBe(kind);
  });

  it('reads a concern with no kind as "unsure"', () => {
    expect(parsed({ medicationConcern: true }).medicationConcernKind).toBe(
      "unsure",
    );
    expect(
      parsed({ medicationConcern: true, medicationConcernKind: null })
        .medicationConcernKind,
    ).toBe("unsure");
  });

  it("drops a kind that comes without a concern", () => {
    expect(
      parsed({ medicationConcern: false, medicationConcernKind: "missed" })
        .medicationConcernKind,
    ).toBeNull();
    expect(
      parsed({ medicationConcernKind: "double" }).medicationConcernKind,
    ).toBeNull();
  });

  it("refuses any other kind, on that field", () => {
    const r = parseTaskEntryInput({
      ...base,
      medicationConcern: true,
      medicationConcernKind: "take_extra",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.medicationConcernKind).toBe("invalid");
  });

  it("passes the kind to save_task_entry()", () => {
    const v = parsed({
      medicationConcern: true,
      medicationConcernKind: "missed",
    });
    expect(toRpcArgs(v)).toMatchObject({
      p_medication_concern: true,
      p_medication_concern_kind: "missed",
    });
  });
});

describe("an edit that leaves the kind out", () => {
  const stored = {
    task_definition_id: base.taskDefinitionId,
    entry_date: base.entryDate,
    status: "offered",
    medication_concern: true,
    medication_concern_kind: "double",
  };

  it("keeps the stored kind", () => {
    const merged = mergeEdit({ ...base, contextNote: "Asked twice." }, stored);
    expect(merged.medicationConcernKind).toBe("double");
    expect(parsed(merged).medicationConcernKind).toBe("double");
  });

  it("clears it when the edit sends null with the concern off", () => {
    const merged = mergeEdit(
      { ...base, medicationConcern: false, medicationConcernKind: null },
      stored,
    );
    expect(parsed(merged).medicationConcernKind).toBeNull();
  });

  it('reads an older entry (a concern saved before the kind existed) as "unsure"', () => {
    const legacy = { ...stored, medication_concern_kind: null };
    const merged = mergeEdit(
      { ...base, contextNote: "Checked the box." },
      legacy,
    );
    expect(merged.medicationConcern).toBe(true);
    expect(parsed(merged).medicationConcernKind).toBe("unsure");
  });
});
