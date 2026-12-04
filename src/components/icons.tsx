import type { NavIcon } from "@/content/ui-labels";

/** Small decorative icons. They are hidden from screen readers; a text label always sits beside them. */
export type IconName =
  | NavIcon
  | "shift"
  | "warning"
  | "recorded"
  | "pattern_noticed"
  | "suggestion"
  | "check"
  | "alert"
  | "info"
  | "back"
  | "heart"
  | "branch"
  | "waves"
  | "sun"
  | "refresh";

const paths: Record<IconName, string> = {
  today: "M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5",
  tasks:
    "M10 6.5h10M10 12h10M10 17.5h10M3.5 6.5l1.2 1.2 2.3-2.4M3.5 12l1.2 1.2 2.3-2.4M3.5 17.5l1.2 1.2 2.3-2.4",
  shift: "M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM12 7.5V12l3 1.8",
  schedule:
    "M7.5 3.5v3M16.5 3.5v3M5 6h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1zM4 10.5h16M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 17.5h.01M12 17.5h.01",
  progress:
    "M3.5 3.5v16a1 1 0 001 1h16M8 20.5v-6M12 20.5V9M16 20.5v-9M20 20.5v-7",
  more: "M5.5 10.6a1.4 1.4 0 110 2.8 1.4 1.4 0 010-2.8zM12 10.6a1.4 1.4 0 110 2.8 1.4 1.4 0 010-2.8zM18.5 10.6a1.4 1.4 0 110 2.8 1.4 1.4 0 010-2.8z",
  warning: "M12 3l10 18H2zM12 10v5M12 18h.01",
  recorded: "M6 4h12v16H6zM9 9h6M9 13h6",
  pattern_noticed: "M4 16l5-5 4 4 7-8",
  suggestion:
    "M9 18h6M10 21h4M12 3a6 6 0 00-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 00-4-10z",
  check: "M5 12l4 4 10-10",
  alert: "M12 8v5M12 17h.01M12 3a9 9 0 100 18 9 9 0 000-18z",
  back: "M14.5 6l-6 6 6 6",
  info: "M12 11v5M12 8h.01M12 3a9 9 0 100 18 9 9 0 000-18z",
  heart:
    "M12 19.5s-7.5-4.6-7.5-10.2A4.1 4.1 0 0112 7a4.1 4.1 0 017.5 2.3c0 5.6-7.5 10.2-7.5 10.2z",
  branch: "M8 20.5v-7a4 4 0 014-4h6.5M15.5 6.5l3 3-3 3M8 13.5V4M5 7l3-3 3 3",
  waves:
    "M3 9.5c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0 3 1.5 4.5 0M3 15c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0 3 1.5 4.5 0",
  sun: "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  refresh: "M20 11a8 8 0 00-14.5-4.5M4 4v3h3M4 13a8 8 0 0014.5 4.5M20 20v-3h-3",
};

/** Soft fill shapes for the "filled" look, drawn behind the outline (used for the active tab). */
const fills: Partial<Record<IconName, string>> = {
  today: "M6 10l6-5 6 5v10H6z",
  more: "M5.5 10.6a1.4 1.4 0 110 2.8 1.4 1.4 0 010-2.8zM12 10.6a1.4 1.4 0 110 2.8 1.4 1.4 0 010-2.8zM18.5 10.6a1.4 1.4 0 110 2.8 1.4 1.4 0 010-2.8z",
  schedule: "M5 6h14a1 1 0 011 1v3.5H4V7a1 1 0 011-1z",
  shift: "M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17z",
  progress:
    "M6.6 14.5h2.8v6H6.6zM10.6 9h2.8v11.5h-2.8zM14.6 11.5h2.8v9h-2.8zM18.6 13.5h2.8v7h-2.8z",
};
export function Icon({
  name,
  className,
  filled = false,
  strokeWidth = 2,
}: {
  name: IconName;
  className?: string;
  /** Adds a soft fill behind the outline, for the active tab. */
  filled?: boolean;
  strokeWidth?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {filled && fills[name] ? (
        <path
          d={fills[name]}
          fill="currentColor"
          fillOpacity={0.3}
          stroke="none"
        />
      ) : null}
      <path d={paths[name]} />
    </svg>
  );
}
