import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  comingDay,
  LEAD_MINUTES_MAX,
  LEAD_MINUTES_MIN,
  inLeadWindow,
  minutesLeftInShift,
  prepReminderVisible,
  type ShiftPrepStatus,
} from "./shift-prep";
// A fixed clock: Ruth's shift ends at 7:00 PM on a made-up day (UTC for the test).
const ENDS = Date.UTC(2099, 4, 1, 19, 0, 0);
const MIN = 60_000;
const at = (minutesBeforeEnd: number) => ENDS - minutesBeforeEnd * MIN;
const statuses: ShiftPrepStatus[] = ["pending", "done", "not_needed"];
describe("prepReminderVisible (Property 26, Z)", () => {
  it("shows from the lead time until the shift ends, with the default 10 minutes", () => {
    const show = (now: number) =>
      prepReminderVisible({
        now,
        endsAt: ENDS,
        leadMinutes: 10,
        status: "pending",
      });
    expect(show(at(11))).toBe(false);
    expect(show(at(10) - 1)).toBe(false);
    expect(show(at(10))).toBe(true);
    expect(show(at(1))).toBe(true);
    expect(show(ENDS - 1)).toBe(true);
    expect(show(ENDS)).toBe(false);
    expect(show(ENDS + MIN)).toBe(false);
  });
  it("hides once the task is done or not needed today", () => {
    for (const status of ["done", "not_needed"] as const) {
      expect(
        prepReminderVisible({
          now: at(5),
          endsAt: ENDS,
          leadMinutes: 10,
          status,
        }),
      ).toBe(false);
    }
  });
  it("uses the lead time of the shift", () => {
    const show = (lead: number) =>
      prepReminderVisible({
        now: at(30),
        endsAt: ENDS,
        leadMinutes: lead,
        status: "pending",
      });
    expect(show(10)).toBe(false);
    expect(show(30)).toBe(true);
    expect(show(60)).toBe(true);
  });
  it("accepts Date objects and ignores invalid times", () => {
    expect(
      prepReminderVisible({
        now: new Date(at(5)),
        endsAt: new Date(ENDS),
        leadMinutes: 10,
        status: "pending",
      }),
    ).toBe(true);
    expect(inLeadWindow(Number.NaN, ENDS, 10)).toBe(false);
    expect(inLeadWindow(at(5), new Date("not a date"), 10)).toBe(false);
    expect(inLeadWindow(at(5), ENDS, Number.NaN)).toBe(false);
  });
  it("holds for any time, end, lead and status", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 4_000_000_000_000 }),
        fc.integer({ min: 0, max: 4_000_000_000_000 }),
        fc.integer({ min: LEAD_MINUTES_MIN, max: LEAD_MINUTES_MAX }),
        fc.constantFrom(...statuses),
        (now, endsAt, leadMinutes, status) => {
          const expected =
            status === "pending" &&
            endsAt - leadMinutes * MIN <= now &&
            now < endsAt;
          expect(
            prepReminderVisible({ now, endsAt, leadMinutes, status }),
          ).toBe(expected);
        },
      ),
    );
  });
  it("is never visible at or after the end, or before the window, for any lead", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: LEAD_MINUTES_MIN, max: LEAD_MINUTES_MAX }),
        fc.integer({ min: 0, max: 10_000_000 }),
        (leadMinutes, extra) => {
          const base = {
            endsAt: ENDS,
            leadMinutes,
            status: "pending" as const,
          };
          expect(prepReminderVisible({ ...base, now: ENDS + extra })).toBe(
            false,
          );
          expect(
            prepReminderVisible({
              ...base,
              now: ENDS - leadMinutes * MIN - 1 - extra,
            }),
          ).toBe(false);
        },
      ),
    );
  });
});
describe("minutesLeftInShift (R16.7)", () => {
  it("counts whole minutes, rounding the last partial minute up", () => {
    expect(minutesLeftInShift(at(90), ENDS)).toBe(90);
    expect(minutesLeftInShift(at(10) + 1, ENDS)).toBe(10);
    expect(minutesLeftInShift(ENDS - 1, ENDS)).toBe(1);
  });
  it("is null once the shift has ended or for an invalid time", () => {
    expect(minutesLeftInShift(ENDS, ENDS)).toBeNull();
    expect(minutesLeftInShift(ENDS + MIN, ENDS)).toBeNull();
    expect(minutesLeftInShift(Number.NaN, ENDS)).toBeNull();
  });
  it("is positive exactly while the time is before the end", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 4_000_000_000_000 }),
        fc.integer({ min: 0, max: 4_000_000_000_000 }),
        (now, endsAt) => {
          const left = minutesLeftInShift(now, endsAt);
          if (now < endsAt) expect(left).toBeGreaterThanOrEqual(1);
          else expect(left).toBeNull();
        },
      ),
    );
  });
});

describe("comingDay (review on #140: never a time without its day)", () => {
  const NY = "America/New_York";
  // 3:00 PM in New York on Tue 2099-05-05.
  const now = Date.UTC(2099, 4, 5, 19, 0, 0);
  const atNY = (day: number, hour: number) =>
    Date.UTC(2099, 4, day, hour + 4, 0, 0);
  it("today, tomorrow, a weekday within 6 days, then a date", () => {
    expect(comingDay(now, atNY(5, 19), NY)).toEqual({ kind: "today" });
    expect(comingDay(now, atNY(6, 7), NY)).toEqual({ kind: "tomorrow" });
    expect(comingDay(now, atNY(8, 7), NY)).toEqual({
      kind: "weekday",
      weekday: "Friday",
    });
    expect(comingDay(now, atNY(12, 7), NY)).toEqual({
      kind: "date",
      date: "May 12",
    });
  });
  it("uses the circle's day, not UTC's", () => {
    // 11:00 PM in New York is already the next day in UTC, but still today for the circle.
    expect(comingDay(now, atNY(5, 23), NY)).toEqual({ kind: "today" });
    // 1:00 AM the next day in New York is tomorrow, though UTC calls it the same day as 9 PM.
    expect(comingDay(atNY(5, 21), atNY(6, 1), NY)).toEqual({
      kind: "tomorrow",
    });
  });
  it("gives null for an invalid time", () => {
    expect(comingDay(now, Number.NaN, NY)).toBeNull();
  });
});
