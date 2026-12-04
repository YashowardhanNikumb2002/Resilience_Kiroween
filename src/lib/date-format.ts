// Shared by server and client code, so a Client Component does not keep its own copy (review on
// #114). The server keeps importing these from src/server/owner-format.ts.
// Dates on the owner screens are shown in UTC, in a fixed format, until circles have a time zone
// (task 1.5 notes: circle creation and its time zone come later).
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
/** Date and time in the care circle's time zone, for example "Dec 3, 2026, 3:17 PM". */
export function formatDateTimeIn(iso: string, timeZone: string): string {
  try {
    return new Date(iso).toLocaleString("en-US", {
      timeZone,
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return formatDateTime(iso);
  }
}
export function formatDateTime(iso: string): string {
  return `${new Date(iso).toLocaleString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })} UTC`;
}
