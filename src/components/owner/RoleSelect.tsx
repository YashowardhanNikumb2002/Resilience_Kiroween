import type { SelectHTMLAttributes } from "react";

/**
 * A select with its own chevron, so the arrow sits the same distance from the edge in every
 * browser instead of touching the border (the native arrow does in Chrome and Safari).
 * The chevron is decoration only, so it is hidden from screen readers and ignores taps.
 */
export function RoleSelect({
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select
        {...props}
        className={`min-h-11 w-full appearance-none surface-tint rounded-xl border-2 border-primary/30 shadow-sm focus-visible:border-primary py-2 pl-3 pr-10 ${className}`}
      >
        {children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 8l5 5 5-5" />
      </svg>
    </div>
  );
}
