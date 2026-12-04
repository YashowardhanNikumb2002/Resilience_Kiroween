import { Icon } from "@/components/icons";
import {
  PROGRESS_LABELS as L,
  type TimeBandKey,
} from "@/content/progress-labels";
import type { ChartData, DayMark, TaskMark } from "@/server/trends/charts";
import type { TimeBand } from "@/server/trends/sections";

/**
 * The Trends charts. Plain HTML and CSS shapes, no chart library. Every chart is one image for a
 * screen reader (role="img" with a short label) and has the same numbers as words under "Show as
 * a list". Status is never by color alone: solid dot = steady or completed, ring = less settled or
 * not completed, dash = nothing recorded; bars add a hatch pattern for "not completed". Nothing
 * here adds up to a score or a rank (product safety).
 */
const HATCH =
  "bg-surface [background-image:repeating-linear-gradient(135deg,var(--muted)_0_3px,transparent_3px_7px)]";

function Dot({ mark, small }: { mark: DayMark | TaskMark; small?: boolean }) {
  const size = small ? "size-2" : "size-3";
  if (mark === "steady" || mark === "c")
    return <span className={`${size} rounded-full bg-primary`} />;
  if (mark === "less" || mark === "x")
    return <span className={`${size} rounded-full border-2 border-primary`} />;
  return <span className={`h-0.5 ${small ? "w-1.5" : "w-2.5"} bg-muted`} />;
}

function Legend({
  items,
}: {
  items: { mark: DayMark | TaskMark; label: string }[];
}) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="flex w-3.5 justify-center">
            <Dot mark={i.mark} small />
          </span>
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** One row per part of the day, one mark per day. */
export function DayStrip({ chart }: { chart: ChartData }) {
  const small = chart.days.length > 14;
  const bands: TimeBandKey[] = ["morning", "afternoon", "evening"];
  const count = (m: DayMark) =>
    bands.reduce((n, b) => n + chart.strip[b].filter((x) => x === m).length, 0);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">{L.stripLabel}</p>
      <div
        role="img"
        aria-label={L.chartAria(
          `${L.stripLabel}. ${count("steady")} steady, ${count("less")} less settled, ${count("none")} with nothing recorded`,
        )}
        className="flex flex-col gap-2"
      >
        {bands.map((b) => (
          <div key={b} aria-hidden="true" className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-sm">{L.bands[b]}</span>
            <div className="flex flex-1">
              {chart.strip[b].map((m, i) => (
                <span
                  key={chart.days[i].day}
                  className="flex min-h-5 flex-1 items-center justify-center"
                >
                  <Dot mark={m} small={small} />
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Legend
        items={[
          { mark: "steady", label: L.stripLegend.steady },
          { mark: "less", label: L.stripLegend.less },
          { mark: "none", label: L.stripLegend.none },
        ]}
      />
      <p className="text-sm text-muted">{L.steadyMeans}</p>
    </div>
  );
}

/** Per task: one mark per day, for "What might need a change". */
export function TaskStrip({
  marks,
  chart,
}: {
  marks: TaskMark[];
  chart: ChartData;
}) {
  const small = chart.days.length > 14;
  const c = marks.filter((m) => m === "c").length;
  const x = marks.filter((m) => m === "x").length;
  return (
    <div className="flex flex-col gap-1">
      <div
        role="img"
        aria-label={L.chartAria(
          `${L.taskStripLabel}. ${c} completed, ${x} not completed`,
        )}
        className="flex"
      >
        {marks.map((m, i) => (
          <span
            key={chart.days[i].day}
            aria-hidden="true"
            className="flex min-h-5 flex-1 items-center justify-center"
          >
            <Dot mark={m} small={small} />
          </span>
        ))}
      </div>
      <Legend
        items={[
          { mark: "c", label: L.taskStripLegend.c },
          { mark: "x", label: L.taskStripLegend.x },
          { mark: "n", label: L.taskStripLegend.n },
        ]}
      />
    </div>
  );
}

/** One heart per day with a good moment (What went well). */
export function HeartStrip({ chart }: { chart: ChartData }) {
  const n = chart.goodPerDay.filter((g) => g > 0).length;
  return (
    <div
      role="img"
      aria-label={L.chartAria(`${L.goodDaysLabel}. ${n} days with one or more`)}
      className="flex"
    >
      {chart.goodPerDay.map((g, i) => (
        <span
          key={chart.days[i].day}
          aria-hidden="true"
          className="flex min-h-5 flex-1 items-center justify-center"
        >
          {g > 0 ? (
            <Icon name="heart" className="size-3 text-primary" />
          ) : (
            <span className="h-0.5 w-1.5 bg-muted" />
          )}
        </span>
      ))}
    </div>
  );
}

const BAR_AREA = 96;

/** Good moments, hard moments and tasks not completed, grouped by part of the day. */
export function BandBars({ bands }: { bands: TimeBand[] }) {
  const max = Math.max(1, ...bands.flatMap((b) => [b.good, b.hard, b.notDone]));
  const cols = [
    { k: "good", cls: "bg-primary", label: L.chartGood },
    { k: "hard", cls: "bg-accentfill", label: L.chartHard },
    { k: "notDone", cls: HATCH, label: L.chartIncomplete },
  ] as const;
  return (
    <div className="flex flex-col gap-2">
      <div
        role="img"
        aria-label={L.chartAria(
          bands
            .map(
              (b) =>
                `${L.bands[b.group]}: ${b.good} good, ${b.hard} hard, ${b.notDone} not completed`,
            )
            .join("; "),
        )}
        className="flex items-end justify-around gap-3"
      >
        {bands.map((b) => (
          <div
            key={b.group}
            aria-hidden="true"
            className="flex flex-1 flex-col items-center gap-1"
          >
            <div
              className="flex items-end gap-1"
              style={{ height: BAR_AREA + 16 }}
            >
              {cols.map((c) => (
                <div
                  key={c.k}
                  className="flex flex-col items-center justify-end gap-0.5"
                >
                  <span className="text-xs font-bold">{b[c.k]}</span>
                  <div
                    className={`w-5 rounded-t ${c.cls}`}
                    style={{
                      height: Math.max(
                        b[c.k] > 0 ? 4 : 1,
                        (b[c.k] / max) * BAR_AREA,
                      ),
                    }}
                  />
                </div>
              ))}
            </div>
            <span className="text-sm font-semibold">{L.bands[b.group]}</span>
          </div>
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        {cols.map((c) => (
          <li key={c.k} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`inline-block size-3 rounded-sm ring-1 ring-border/40 ${c.cls}`}
            />
            {c.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Completed and not completed tasks for each day, stacked. */
export function DailyBars({ chart }: { chart: ChartData }) {
  const max = Math.max(
    1,
    ...chart.daily.map((d) => d.completed + d.incomplete),
  );
  const many = chart.days.length > 14;
  const every = chart.days.length > 14 ? 7 : 1;
  return (
    <div className="flex flex-col gap-2">
      {chart.noneCompletedDay && (
        <p className="rounded-xl bg-accentbg px-3 py-2 text-sm font-semibold">
          {L.noneCompletedCallout(chart.noneCompletedDay)}
        </p>
      )}
      <div
        role="img"
        aria-label={L.chartAria(L.dayByDayTitle)}
        className="flex flex-col gap-1"
      >
        <div
          aria-hidden="true"
          className={`flex items-end ${many ? "gap-px" : "gap-1.5"}`}
          style={{ height: BAR_AREA }}
        >
          {chart.daily.map((d, i) => (
            <div
              key={chart.days[i].day}
              className="flex flex-1 flex-col justify-end"
            >
              <div
                className={HATCH}
                style={{ height: (d.incomplete / max) * BAR_AREA }}
              />
              <div
                className="bg-primary"
                style={{ height: (d.completed / max) * BAR_AREA }}
              />
            </div>
          ))}
        </div>
        <div aria-hidden="true" className="flex text-xs text-muted">
          {chart.days.map((d, i) => (
            <span key={d.day} className="flex-1 text-center">
              {i % every === 0 ? (many ? d.day.slice(8) : d.letter) : ""}
            </span>
          ))}
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block size-3 rounded-sm bg-primary"
          />
          {L.chartCompleted}
        </li>
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`inline-block size-3 rounded-sm ring-1 ring-border/40 ${HATCH}`}
          />
          {L.chartIncomplete}
        </li>
      </ul>
      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-primary underline">
          {L.showAsList}
        </summary>
        <ul className="mt-1 flex flex-col gap-1">
          {chart.daily.map((d, i) => (
            <li key={chart.days[i].day}>
              {`${chart.days[i].label}: ${d.completed} completed, ${d.incomplete} not completed`}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
