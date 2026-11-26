import type { NavIcon } from "@/content/ui-labels";

/** Small decorative icons. They are hidden from screen readers; a text label always sits beside them. */
type IconName =
  | NavIcon
  | "warning"
  | "recorded"
  | "pattern_noticed"
  | "suggestion"
  | "check"
  | "alert";

const paths: Record<IconName, string> = {
  today: "M4 5h16v14H4zM4 9h16M8 3v4M16 3v4",
  tasks: "M5 6h2M5 12h2M5 18h2M10 6h9M10 12h9M10 18h9",
  shift: "M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2",
  progress: "M4 19V5M4 19h16M8 15v-4M12 15V8M16 15v-6",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  warning: "M12 3l10 18H2zM12 10v5M12 18h.01",
  recorded: "M6 4h12v16H6zM9 9h6M9 13h6",
  pattern_noticed: "M4 16l5-5 4 4 7-8",
  suggestion:
    "M9 18h6M10 21h4M12 3a6 6 0 00-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 00-4-10z",
  check: "M5 12l4 4 10-10",
  alert: "M12 8v5M12 17h.01M12 3a9 9 0 100 18 9 9 0 000-18z",
};

export function Icon({
  name,
  className,
}: {
  name: IconName;
  className?: string;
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
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={paths[name]} />
    </svg>
  );
}
