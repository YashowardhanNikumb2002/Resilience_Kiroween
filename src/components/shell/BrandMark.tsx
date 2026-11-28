/** Decorative product mark: a small sprout in a soft circle. Hidden from screen readers; the name is always written beside it. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width="64"
      height="64"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <circle cx="32" cy="32" r="30" fill="var(--accentbg)" />
      <path
        d="M32 48V30"
        fill="none"
        stroke="var(--primary)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M32 33c-8 0-13-5-13-12 8 0 13 5 13 12z" fill="var(--primary)" />
      <path
        d="M32 29c0-7 5-12 13-12 0 7-5 12-13 12z"
        fill="var(--primary)"
        opacity="0.7"
      />
    </svg>
  );
}
