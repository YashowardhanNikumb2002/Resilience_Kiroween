/** Dates and times in the care circle's time zone, for the shift screens (tasks 3.6 and 3.7). */
export type Fmt = {
  date: (iso: string) => string;
  time: (iso: string) => string;
};
export const formatters = (timeZone: string): Fmt => ({
  date: (iso) =>
    new Date(iso).toLocaleDateString("en-US", {
      timeZone,
      weekday: "long",
      month: "short",
      day: "numeric",
    }),
  time: (iso) =>
    new Date(iso).toLocaleTimeString("en-US", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
    }),
});
