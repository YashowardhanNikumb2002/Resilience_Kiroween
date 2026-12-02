import { describe, expect, it } from "vitest";
import {
  addDays,
  availabilityLines,
  partOfDay,
  shiftPart,
  preselectTasks,
  weekFrom,
} from "./schedule";
const tasks = [
  { id: "breakfast", due_time: "08:00:00", time_group: "morning" as const },
  { id: "lunch", due_time: "12:30", time_group: "afternoon" as const },
  { id: "walk", due_time: "16:00", time_group: "afternoon" as const },
  { id: "dinner", due_time: "18:30", time_group: "evening" as const },
  { id: "bed", due_time: "21:00", time_group: "evening" as const },
  { id: "am-meds", due_time: null, time_group: "morning" as const },
  { id: "pm-meds", due_time: null, time_group: "evening" as const },
];
describe("tasks pre-selected for a shift (R19.5)", () => {
  it("picks the tasks whose time falls in the shift, start included and end not", () => {
    expect(preselectTasks(tasks, "11:00", "19:00")).toEqual([
      "lunch",
      "walk",
      "dinner",
    ]);
    expect(preselectTasks(tasks, "12:30", "16:00")).toEqual(["lunch"]);
  });
  it("adds the tasks with no time for the shift's part of the day, judged by its middle", () => {
    expect(preselectTasks(tasks, "07:00", "11:00")).toEqual([
      "breakfast",
      "am-meds",
    ]);
    expect(preselectTasks(tasks, "19:00", "22:30")).toEqual(["bed", "pm-meds"]);
  });
  it("counts a night shift across midnight", () => {
    expect(preselectTasks(tasks, "20:00", "09:00")).toEqual([
      "breakfast",
      "bed",
      "pm-meds",
    ]);
  });
  it("names the part of the day; a day shift from 11:00 is the afternoon", () => {
    expect(shiftPart("11:00", "19:00")).toBe("afternoon");
    expect(shiftPart("07:00", "11:00")).toBe("morning");
    expect(shiftPart("22:00", "06:00")).toBe("evening");
    expect(partOfDay("11:59")).toBe("morning");
    expect(partOfDay("12:00")).toBe("afternoon");
    expect(partOfDay("17:00")).toBe("evening");
  });
});
describe("availability lines and dates", () => {
  it("lists days in week order", () => {
    expect(
      availabilityLines(
        [{ days: ["fri", "mon", "wed"], from: "07:00", to: "11:00" }],
        { mon: "Mon", wed: "Wed", fri: "Fri" },
      ),
    ).toEqual(["Mon, Wed, Fri: 07:00 to 11:00"]);
  });
  it("gives seven days and moves across months", () => {
    const w = weekFrom("2026-11-28");
    expect(w).toHaveLength(7);
    expect(w[0]).toBe("2026-11-28");
    expect(w[6]).toBe("2026-12-04");
    expect(addDays("2026-12-01", -7)).toBe("2026-11-24");
  });
});
