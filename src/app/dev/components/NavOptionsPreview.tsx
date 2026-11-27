"use client";
import { useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { NavPill } from "@/components/shell/NavPill";
import { NAV_ITEMS } from "@/content/ui-labels";
// Dev-only comparison of bottom navigation styles. Nothing here is wired to a route.
const items = NAV_ITEMS;
/** A fake screen with colored blocks, so the see-through bars have something to blur. */
function Phone({ children }: { children: ReactNode }) {
  return (
    <div className="relative h-72 overflow-hidden rounded-3xl border border-primary/30 bg-linear-to-b from-primary/20 to-primary/5">
      <div className="space-y-3 p-4" aria-hidden="true">
        <div className="h-16 rounded-2xl bg-primary" />
        <div className="h-3 w-3/4 rounded bg-ink" />
        <div className="h-3 w-1/2 rounded bg-ink" />
        <div className="h-16 rounded-2xl bg-accent" />
        <div className="h-3 w-2/3 rounded bg-ink" />
        <div className="h-16 rounded-2xl bg-urgent" />
      </div>
      {children}
    </div>
  );
}
function Option({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-lg font-semibold text-primary">{title}</h3>
      <p className="text-sm text-muted">{note}</p>
      <Phone>{children}</Phone>
    </section>
  );
}
function useActive() {
  return useState(0);
}
const tab =
  "flex min-h-16 min-w-11 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-xs transition-colors duration-200";
function Glass() {
  const [a, setA] = useActive();
  return (
    <nav
      aria-label="Option 1"
      className="glass-bar absolute inset-x-3 bottom-3 rounded-3xl border-2 border-primary/60"
    >
      <ul className="flex p-1">
        {items.map((it, i) => (
          <li key={it.href} className="min-w-0 flex-1">
            <button
              type="button"
              aria-current={i === a ? "page" : undefined}
              onClick={() => setA(i)}
              className={`${tab} m-0.5 w-full ${i === a ? "bg-primary font-bold text-onprimary underline shadow-md" : "text-ink hover:bg-primary/10"}`}
            >
              <Icon name={it.icon} className="size-7" />
              <span>{it.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
function Sliding() {
  const [a, setA] = useActive();
  return (
    <nav
      aria-label="Option 2"
      className="glass-bar absolute inset-x-3 bottom-3 rounded-3xl border-2 border-primary/60"
    >
      <NavPill index={a} count={items.length} />
      <ul className="relative flex p-1.5">
        {items.map((it, i) => (
          <li key={it.href} className="relative min-w-0 flex-1">
            <button
              type="button"
              aria-current={i === a ? "page" : undefined}
              onClick={() => setA(i)}
              className={`flex min-h-[4.5rem] min-w-11 w-full flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-xs transition-colors duration-200 ${i === a ? "font-bold text-onprimary underline" : "text-ink"}`}
            >
              <Icon
                name={it.icon}
                filled={i === a}
                strokeWidth={1.75}
                className="size-9"
              />
              <span>{it.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
function IconOnly() {
  const [a, setA] = useActive();
  return (
    <nav
      aria-label="Option 3"
      className="surface-tint absolute inset-x-3 bottom-3 rounded-3xl border-2 border-primary/60 shadow-lg"
    >
      <ul className="flex items-center p-1">
        {items.map((it, i) => (
          <li key={it.href} className={i === a ? "flex-[2.2]" : "flex-1"}>
            <button
              type="button"
              aria-current={i === a ? "page" : undefined}
              onClick={() => setA(i)}
              className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-2 text-sm transition-all duration-200 ${i === a ? "bg-primary font-bold text-onprimary shadow-md" : "text-ink hover:bg-primary/10"}`}
            >
              <Icon name={it.icon} className="size-7 shrink-0" />
              <span className={i === a ? "" : "sr-only"}>{it.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
function TopLine() {
  const [a, setA] = useActive();
  return (
    <nav
      aria-label="Option 4"
      className="surface-tint absolute inset-x-0 bottom-0 border-t border-primary/30"
    >
      <ul className="flex">
        {items.map((it, i) => (
          <li key={it.href} className="min-w-0 flex-1">
            <button
              type="button"
              aria-current={i === a ? "page" : undefined}
              onClick={() => setA(i)}
              className={`${tab} relative w-full ${i === a ? "font-bold text-primary underline" : "text-ink"}`}
            >
              {i === a ? (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-1 w-10 rounded-b-full bg-primary"
                />
              ) : null}
              <Icon name={it.icon} className="size-7" />
              <span>{it.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
function RaisedCenter() {
  const [a, setA] = useActive();
  return (
    <nav
      aria-label="Option 5"
      className="surface-tint absolute inset-x-3 bottom-3 rounded-3xl border-2 border-primary/60 shadow-lg"
    >
      <ul className="flex items-end p-1">
        {items.map((it, i) => {
          const center = i === 1;
          return (
            <li key={it.href} className="min-w-0 flex-1">
              <button
                type="button"
                aria-current={i === a ? "page" : undefined}
                onClick={() => setA(i)}
                className={`${tab} w-full ${center ? "-mt-7" : ""} ${i === a && !center ? "font-bold text-primary underline" : "text-ink"}`}
              >
                {center ? (
                  <span className="flex size-14 items-center justify-center rounded-full bg-primary text-onprimary shadow-lg ring-4 ring-bg">
                    <Icon name={it.icon} className="size-7" />
                  </span>
                ) : (
                  <Icon name={it.icon} className="size-7" />
                )}
                <span className={center ? "font-bold underline" : ""}>
                  {it.label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
function Dock() {
  const [a, setA] = useActive();
  return (
    <nav
      aria-label="Option 6"
      className="glass-bar absolute inset-x-3 bottom-3 rounded-full border-2 border-primary/60"
    >
      <ul className="flex items-center p-1.5">
        {items.map((it, i) => (
          <li key={it.href} className={i === a ? "flex-[2.4]" : "flex-1"}>
            <button
              type="button"
              aria-current={i === a ? "page" : undefined}
              onClick={() => setA(i)}
              className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-full px-2 transition-all duration-300 ${i === a ? "bg-primary text-sm font-bold text-onprimary underline shadow-md" : "flex-col gap-0 text-[0.7rem] text-ink hover:bg-primary/10"}`}
            >
              <Icon name={it.icon} className="size-6 shrink-0" />
              <span className="max-w-full truncate">{it.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
export function NavOptionsPreview() {
  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-xl font-bold text-primary">
        Bottom navigation options
      </h2>
      <p className="text-sm text-muted">
        Tap a tab to try it. The colored blocks stand in for content scrolling
        behind the bar.
      </p>
      <Option
        title="1. Floating glass"
        note="Current style. Solid pill on the active tab."
      >
        <Glass />
      </Option>
      <Option
        title="2. Sliding pill"
        note="Same bar. The pill glides between tabs."
      >
        <Sliding />
      </Option>
      <Option
        title="3. Label on the active tab only"
        note="Compact. Inactive tabs show only an icon, and the label is read by screen readers. This breaks the rule that every icon has a visible text label."
      >
        <IconOnly />
      </Option>
      <Option
        title="4. Top line"
        note="Flat, full-width bar. A short line marks the active tab."
      >
        <TopLine />
      </Option>
      <Option
        title="5. Raised center"
        note="The middle tab is raised and round. The real center button would be the guidance action, which needs a design decision."
      >
        <RaisedCenter />
      </Option>
      <Option
        title="6. Dock"
        note="Pill-shaped dock. The active tab grows wider and shows icon and label side by side."
      >
        <Dock />
      </Option>
    </div>
  );
}
