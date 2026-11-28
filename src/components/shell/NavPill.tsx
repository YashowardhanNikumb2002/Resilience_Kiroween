/**
 * The purple pill that slides behind the active navigation tab. It is decoration only: the tab
 * itself carries the text, the icon, `aria-current` and the underline. Pass the index of the
 * active tab, or -1 when none is active (the pill then fades out). Reduced motion removes the
 * slide (see globals.css).
 */
export function NavPill({ index, count }: { index: number; count: number }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-y-1.5 left-1.5 p-0.5 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${
        index < 0 ? "opacity-0" : "opacity-100"
      }`}
      style={{
        width: `calc((100% - 0.75rem) / ${count})`,
        transform: `translateX(${Math.max(index, 0) * 100}%)`,
      }}
    >
      <span className="block size-full rounded-2xl bg-linear-to-b from-primary to-[color-mix(in_srgb,var(--primary)_75%,var(--ink))] shadow-lg shadow-primary/40 ring-1 ring-surface/30 ring-inset" />
    </span>
  );
}
