import { describe, expect, it } from "vitest";
import { normalizeInitials, shiftErrorText } from "./shift-labels";

describe("initials (review on #138)", () => {
  it("removes dots, spaces and hyphens, so J.R. signs as JR", () => {
    expect(normalizeInitials("J.R.")).toBe("JR");
    expect(normalizeInitials(" r b ")).toBe("rb");
    expect(normalizeInitials("A-M")).toBe("AM");
  });
  it("keeps anything else, so the screen can explain the letters rule", () => {
    expect(normalizeInitials("É2")).toBe("É2");
    expect(shiftErrorText("INITIALS_FORMAT")).toMatch(/A to Z/);
  });
});
