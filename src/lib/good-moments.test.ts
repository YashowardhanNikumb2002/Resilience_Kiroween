import { describe, expect, it } from "vitest";
import { groupByDay, joinTags, type GoodMomentRow } from "./good-moments";

const row = (
  id: string,
  at: string,
  tag: string,
  note: string | null = null,
): GoodMomentRow => ({
  id,
  observed_at: at,
  tag_key: tag,
  note,
  author_id: "u1",
});

describe("good moments list (task 3.14)", () => {
  it("joins the tags of one moment and lists the newest first", () => {
    const moments = joinTags([
      row("a", "2026-11-25T15:00:00Z", "shared_a_laugh"),
      row("b", "2026-11-26T09:00:00Z", "felt_close", "  Sat by the window.  "),
      row("a", "2026-11-25T15:00:00Z", "felt_close"),
    ]);
    expect(moments.map((m) => m.id)).toEqual(["b", "a"]);
    expect(moments[1].tagKeys).toEqual(["shared_a_laugh", "felt_close"]);
    expect(moments[0].note).toBe("Sat by the window.");
  });
  it("treats an empty note as no note and does not repeat a tag", () => {
    const [m] = joinTags([
      row("a", "2026-11-25T15:00:00Z", "felt_close", "   "),
      row("a", "2026-11-25T15:00:00Z", "felt_close"),
    ]);
    expect(m.note).toBeNull();
    expect(m.tagKeys).toEqual(["felt_close"]);
  });
  it("groups by the day in the circle's time zone, not the UTC day", () => {
    // 2026-11-26 02:30 UTC is still the evening of Nov 25 in Chicago.
    const moments = joinTags([
      row("late", "2026-11-26T02:30:00Z", "felt_close"),
      row("noon", "2026-11-25T18:00:00Z", "shared_a_laugh"),
      row("next", "2026-11-26T15:00:00Z", "felt_close"),
    ]);
    const chicago = groupByDay(moments, "America/Chicago");
    expect(chicago.map((d) => [d.day, d.moments.map((m) => m.id)])).toEqual([
      ["Thursday, Nov 26", ["next"]],
      ["Wednesday, Nov 25", ["late", "noon"]],
    ]);
    const utc = groupByDay(moments, "UTC");
    expect(utc.map((d) => d.moments.length)).toEqual([2, 1]);
  });
  it("returns nothing for no moments", () => {
    expect(groupByDay(joinTags([]), "UTC")).toEqual([]);
  });
});
