/** A day as "Wed, Nov 26", from a "2026-11-26" date that is already in the circle's time zone. */
export const formatDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
/** Date and time text for the Trends screen, in the circle's time zone. */
export const formatWhen = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleString("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
/**
 * When the AI summary was written, for the line above the sections: "today at 8:12 AM",
 * "yesterday at 6:40 PM" or "Nov 26 at 8:12 AM", in the circle's time zone.
 */
export function formatWrittenAt(
  iso: string,
  timeZone: string,
  now = new Date(),
): { day: "today" | "yesterday" | "date"; date: string; time: string } {
  const at = new Date(iso);
  const dayOf = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone }).format(d);
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const time = at.toLocaleTimeString("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  });
  const date = at.toLocaleDateString("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
  });
  const day =
    dayOf(at) === dayOf(now)
      ? "today"
      : dayOf(at) === dayOf(yesterday)
        ? "yesterday"
        : "date";
  return { day, date, time };
}
