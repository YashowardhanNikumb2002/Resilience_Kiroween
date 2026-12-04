// Day theme tokens (Soft lavender palette, OD-24). Source of truth for the allowed color pairs.
// `src/app/globals.css` holds the same values as CSS variables. A unit test keeps the two in sync.
// Build components on token names only, never on raw hex values.
// The night values are added at the Dec 1 checkpoint (OD-35).

export const dayTokens = {
  bg: "#F6F4F9",
  surface: "#FFFFFF",
  ink: "#28232F",
  muted: "#5A5266",
  primary: "#5B4B8A",
  onprimary: "#FFFFFF",
  accent: "#0B5F61", // Teal: calm labels and the safety notice at rest.
  accentbg: "#E4F3F2",
  accentfill: "#1F8A8C", // Teal for graphics only (chart bars, rings). Not for text.
  urgent: "#B14A1B", // Clay orange: escalation notice and alerts, not red (R17.4).
  urgentbg: "#FDEBDD",
  border: "#857C93",
} as const;

export type TokenName = keyof typeof dayTokens;

export type AllowedPair = {
  /** Foreground token: text, border, icon or focus ring. */
  fg: TokenName;
  /** Background token it sits on. */
  bg: TokenName;
  /** "text" needs at least 4.5 to 1. "ui" (borders, focus ring, controls) needs at least 3 to 1. */
  kind: "text" | "ui";
};

const text = (fg: TokenName, bgs: TokenName[]): AllowedPair[] =>
  bgs.map((bg) => ({ fg, bg, kind: "text" }));
const ui = (fg: TokenName, bgs: TokenName[]): AllowedPair[] =>
  bgs.map((bg) => ({ fg, bg, kind: "ui" }));

/** Components combine tokens only from this list (design: Theme, "Allowed pairs"). */
export const allowedPairs: readonly AllowedPair[] = [
  ...text("ink", ["bg", "surface"]),
  ...text("muted", ["bg", "surface"]),
  ...text("primary", ["bg", "surface"]),
  ...text("onprimary", ["primary", "urgent"]),
  ...text("accent", ["accentbg", "surface"]),
  ...text("urgent", ["urgentbg", "surface"]),
  ...ui("accentfill", ["bg", "surface", "accentbg"]),
  ...ui("border", ["bg", "surface", "accentbg", "urgentbg"]),
  // The focus ring reuses `primary`.
  ...ui("primary", ["bg", "surface", "accentbg", "urgentbg"]),
];

/**
 * Tokens drawn straight on the page, with no card behind them: page titles, secondary text,
 * the header wordmark and links, field outlines and the focus ring. They sit on the lavender
 * top of the body gradient in `globals.css`, so the test checks them against every
 * `color-mix(in oklch, var(--primary) N%, white)` stop of that gradient, not only on `bg`.
 */
export const onGradientPairs: readonly Omit<AllowedPair, "bg">[] = [
  { fg: "ink", kind: "text" },
  { fg: "muted", kind: "text" },
  { fg: "primary", kind: "text" },
  { fg: "border", kind: "ui" },
  // The focus ring reuses `primary`.
  { fg: "primary", kind: "ui" },
];

export const MIN_TEXT_CONTRAST = 4.5;
export const MIN_UI_CONTRAST = 3;
