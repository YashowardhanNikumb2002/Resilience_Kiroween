import "server-only";
/**
 * Wall-clock times in the care circle's time zone (task 3.7). The handoff form shows and accepts
 * "HH:MM" in the circle's zone, and the database stores timestamptz. No library: Intl gives the
 * zone's offset at an instant, and two passes settle a daylight saving change.
 */
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

function offsetMs(utc: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utc));
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? "0");
  const wall = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return wall - Math.floor(utc / 1000) * 1000;
}

export const isDate = (v: unknown): v is string =>
  typeof v === "string" && DATE.test(v);
export const isTime = (v: unknown): v is string =>
  typeof v === "string" && TIME.test(v);

/** The instant of a date and "HH:MM" in a time zone, plus extra days; null for bad input. */
export function zonedToUtc(
  date: string,
  time: string,
  timeZone: string,
  plusDays = 0,
): Date | null {
  const d = DATE.exec(date);
  const t = TIME.exec(time);
  if (!d || !t) return null;
  const wall = Date.UTC(
    Number(d[1]),
    Number(d[2]) - 1,
    Number(d[3]) + plusDays,
    Number(t[1]),
    Number(t[2]),
  );
  if (Number.isNaN(wall)) return null;
  let utc = wall - offsetMs(wall, timeZone);
  utc = wall - offsetMs(utc, timeZone);
  return new Date(utc);
}

/** "HH:MM" of an instant in a time zone. */
export function zonedTime(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}
