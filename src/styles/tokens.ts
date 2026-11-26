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
  accent: "#7A4A1F",
  accentbg: "#F7ECDD",
  urgent: "#A3231B", // Escalation notice only (R17.4).
  urgentbg: "#FDECEA",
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
  ...text("onprimary", ["primary"]),
  ...text("accent", ["accentbg", "surface"]),
  ...text("urgent", ["urgentbg", "surface"]),
  ...ui("border", ["bg", "surface", "accentbg", "urgentbg"]),
  // The focus ring reuses `primary`.
  ...ui("primary", ["bg", "surface", "accentbg", "urgentbg"]),
];

export const MIN_TEXT_CONTRAST = 4.5;
export const MIN_UI_CONTRAST = 3;
