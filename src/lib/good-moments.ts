/**
 * Shapes the rows of good_moments_v for the list (task 3.14). The view has one row per positive
 * tag on a moment, so tags that belong to one moment are joined here, and moments are grouped by
 * the day in the care circle's time zone (newest first).
 */
export type GoodMomentRow = {
  id: string;
  observed_at: string;
  tag_key: string;
  note: string | null;
  author_id: string;
};
export type GoodMoment = {
  id: string;
  observedAt: string;
  tagKeys: string[];
  note: string | null;
  authorId: string;
};
export type GoodMomentDay = { day: string; moments: GoodMoment[] };

export function joinTags(rows: readonly GoodMomentRow[]): GoodMoment[] {
  const byId = new Map<string, GoodMoment>();
  for (const r of rows) {
    const found = byId.get(r.id);
    if (found) {
      if (!found.tagKeys.includes(r.tag_key)) found.tagKeys.push(r.tag_key);
    } else {
      byId.set(r.id, {
        id: r.id,
        observedAt: r.observed_at,
        tagKeys: [r.tag_key],
        note: r.note && r.note.trim() ? r.note.trim() : null,
        authorId: r.author_id,
      });
    }
  }
  return [...byId.values()].sort((a, b) =>
    a.observedAt < b.observedAt ? 1 : a.observedAt > b.observedAt ? -1 : 0,
  );
}

export function groupByDay(
  moments: readonly GoodMoment[],
  timeZone: string,
): GoodMomentDay[] {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  const days: GoodMomentDay[] = [];
  for (const m of moments) {
    const day = fmt.format(new Date(m.observedAt));
    const last = days[days.length - 1];
    if (last && last.day === day) last.moments.push(m);
    else days.push({ day, moments: [m] });
  }
  return days;
}
