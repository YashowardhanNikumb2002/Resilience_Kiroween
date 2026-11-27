import type { NavIcon } from "@/content/ui-labels";

/** Small decorative icons. They are hidden from screen readers; a text label always sits beside them. */
type IconName =
  | NavIcon
  | "shift"
  | "warning"
  | "recorded"
  | "pattern_noticed"
  | "suggestion"
  | "check"
  | "alert"
  | "info"
  | "back";

const paths: Record<IconName, string> = {
  tasks:
    "M10 6.5h10M10 12h10M10 17.5h10M3.5 6.5l1.2 1.2 2.3-2.4M3.5 12l1.2 1.2 2.3-2.4M3.5 17.5l1.2 1.2 2.3-2.4",
  shift: "M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM12 7.5V12l3 1.8",
  schedule:
    "M7.5 3.5v3M16.5 3.5v3M5 6h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1zM4 10.5h16M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 17.5h.01M12 17.5h.01",
  progress:
    "M3.5 3.5v16a1 1 0 001 1h16M8 20.5v-6M12 20.5V9M16 20.5v-9M20 20.5v-7",
  more: "M5.5 10.6a1.4 1.4 0 110 2.8 1.4 1.4 0 010-2.8zM12 10.6a1.4 1.4 0 110 2.8 1.4 1.4 0 010-2.8zM18.5 10.6a1.4 1.4 0 110 2.8 1.4 1.4 0 010-2.8z",
  notes:
    "M6.5 3.5h8.7l3.8 3.8v11.2a1 1 0 01-1 1H6.5a1 1 0 01-1-1v-14a1 1 0 011-1zM15 3.8V7.5h3.7M8.7 12h6.6M8.7 15.8h4.4",
  warning: "M12 3l10 18H2zM12 10v5M12 18h.01",
  recorded: "M6 4h12v16H6zM9 9h6M9 13h6",
  pattern_noticed: "M4 16l5-5 4 4 7-8",
  suggestion:
    "M9 18h6M10 21h4M12 3a6 6 0 00-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 00-4-10z",
  check: "M5 12l4 4 10-10",
  alert: "M12 8v5M12 17h.01M12 3a9 9 0 100 18 9 9 0 000-18z",
  back: "M14.5 6l-6 6 6 6",
  info: "M12 11v5M12 8h.01M12 3a9 9 0 100 18 9 9 0 000-18z",
};

/** Soft fill shapes for the "filled" look, drawn behind the outline (used for the active tab). */
const fills: Partial<Record<IconName, string>> = {
  more: "M5.5 10.6a1.4 1.4 0 110 2.8 1.4 1.4 0 010-2.8zM12 10.6a1.4 1.4 0 110 2.8 1.4 1.4 0 010-2.8zM18.5 10.6a1.4 1.4 0 110 2.8 1.4 1.4 0 010-2.8z",
  schedule: "M5 6h14a1 1 0 011 1v3.5H4V7a1 1 0 011-1z",
  shift: "M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17z",
  progress:
    "M6.6 14.5h2.8v6H6.6zM10.6 9h2.8v11.5h-2.8zM14.6 11.5h2.8v9h-2.8zM18.6 13.5h2.8v7h-2.8z",
  notes:
    "M6.5 3.5h8.7l3.8 3.8v11.2a1 1 0 01-1 1H6.5a1 1 0 01-1-1v-14a1 1 0 011-1z",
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
