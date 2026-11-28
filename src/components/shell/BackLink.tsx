import Link from "next/link";
import { Icon } from "@/components/icons";
/**
 * Back link at the top of a screen: a small pill with a chevron and the words, for example
 * "Back". The text is always shown, so the chevron is never the only cue. 44 px tall.
 */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="group inline-flex min-h-11 items-center gap-1 self-start rounded-full border border-primary/25 bg-primary/10 py-1 pr-4 pl-2 text-base font-semibold text-primary shadow-sm transition duration-200 hover:border-primary/50 hover:bg-primary/15 hover:shadow-md"
    >
      <Icon
        name="back"
        strokeWidth={2.25}
        className="size-5 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5"
      />
      {label}
    </Link>
  );
}
