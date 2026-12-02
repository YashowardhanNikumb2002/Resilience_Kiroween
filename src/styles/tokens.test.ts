import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  allowedPairs,
  dayTokens,
  MIN_TEXT_CONTRAST,
  MIN_UI_CONTRAST,
  onGradientPairs,
  type TokenName,
} from "./tokens";

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// OKLab conversion (Björn Ottosson), used to reproduce the browser's `color-mix(in oklch, ...)`.
const toLinear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toGamma = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;

function hexToOklch(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) =>
    toLinear(parseInt(hex.slice(i, i + 2), 16) / 255),
  );
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}

function oklchToHex([L, C, h]: [number, number, number]): string {
  const A = C * Math.cos(h);
  const B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return (
    "#" +
    rgb
      .map((c) => Math.round(Math.min(1, Math.max(0, toGamma(c))) * 255))
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
  );
}

/** `color-mix(in oklch, <color> p%, white)`. White has no hue, so the mix keeps the color's hue. */
function mixWithWhite(hex: string, percent: number): string {
  const [L1, C1, h] = hexToOklch(hex);
  const [L2, C2] = hexToOklch("#ffffff");
  const p = percent / 100;
  return oklchToHex([p * L1 + (1 - p) * L2, p * C1 + (1 - p) * C2, h]);
}

/** The lavender stops of the body gradient, read from globals.css so the test follows the CSS. */
function gradientTopStops(): { percent: number; hex: string }[] {
  const css = readFileSync("src/app/globals.css", "utf8");
  const body = css.match(/\nbody\s*{([^}]*)}/)?.[1] ?? "";
  return [
    ...body.matchAll(
      /color-mix\(\s*in oklch,\s*var\(--primary\)\s*(\d+(?:\.\d+)?)%,\s*white\s*\)/g,
    ),
  ].map((m) => ({
    percent: Number(m[1]),
    hex: mixWithWhite(dayTokens.primary, Number(m[1])),
  }));
}

describe("text on the lavender top of the page gradient", () => {
  const stops = gradientTopStops();

  it("finds the lavender stops in the body gradient", () => {
    // 0% and 45% today. If the gradient is rewritten, update the pattern above.
    expect(stops.length).toBeGreaterThanOrEqual(2);
  });

  it("reproduces the browser's color-mix", () => {
    // 0% of primary is plain white, 100% is primary itself.
    expect(mixWithWhite(dayTokens.primary, 0)).toBe("#ffffff");
    expect(mixWithWhite(dayTokens.primary, 100)).toBe(
      dayTokens.primary.toLowerCase(),
    );
    // Rendered by Chromium (Playwright) on 2026-12-02 for primary #5B4B8A.
    expect(mixWithWhite("#5B4B8A", 18)).toBe("#dfddea");
    expect(mixWithWhite("#5B4B8A", 8)).toBe("#f1f0f6");
  });

  // Known gap, found 2026-12-02 (task 0.17): `border` on the 18% stop is 2.96 to 1, under 3 to 1.
  // Not fixed here because it is a color change for the team to choose (darken `border` to #837A91,
  // or lower the top stop to 16%). `it.fails` keeps it visible: once the colors change and the pair
  // passes, this test fails and the entry must be removed from the list.
  const knownGaps = new Set(["border|ui|18"]);
  const cases = stops.flatMap((stop) =>
    onGradientPairs.map((pair) => ({ ...pair, ...stop })),
  );
  const isGap = (c: (typeof cases)[number]) =>
    knownGaps.has(`${c.fg}|${c.kind}|${c.percent}`);
  const meetsMinimum = ({ fg, kind, hex }: (typeof cases)[number]) => {
    const ratio = contrast(dayTokens[fg], hex);
    const min = kind === "text" ? MIN_TEXT_CONTRAST : MIN_UI_CONTRAST;
    expect(ratio).toBeGreaterThanOrEqual(min);
  };

  it.each(cases.filter((c) => !isGap(c)))(
    "$fg on the $percent% primary stop $hex ($kind) meets the minimum contrast",
    meetsMinimum,
  );

  it.fails.each(cases.filter(isGap))(
    "known gap: $fg on the $percent% primary stop $hex ($kind) is still under the minimum",
    meetsMinimum,
  );
});

describe("day theme tokens", () => {
  it.each(allowedPairs)(
    "$fg on $bg ($kind) meets the minimum contrast",
    ({ fg, bg, kind }) => {
      const ratio = contrast(dayTokens[fg], dayTokens[bg]);
      const min = kind === "text" ? MIN_TEXT_CONTRAST : MIN_UI_CONTRAST;
      expect(ratio).toBeGreaterThanOrEqual(min);
    },
  );

  it("avoids pure white and pure black as page and text colors (R17.2)", () => {
    for (const name of ["bg", "ink"] as const) {
      expect(dayTokens[name].toLowerCase()).not.toBe("#ffffff");
      expect(dayTokens[name].toLowerCase()).not.toBe("#000000");
    }
  });

  it("matches the CSS variables in globals.css", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const root = css.match(/:root\s*{([^}]*)}/)?.[1] ?? "";
    for (const [name, value] of Object.entries(dayTokens) as [
      TokenName,
      string,
    ][]) {
      const m = root.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
      expect(m, `--${name} missing in :root`).not.toBeNull();
      expect(m![1].toLowerCase()).toBe(value.toLowerCase());
    }
  });

  it("maps every token to its own Tailwind color in @theme inline", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const theme = css.match(/@theme inline\s*{([^}]*)}/)?.[1] ?? "";
    const mapped = [
      ...theme.matchAll(/--color-([a-z]+):\s*var\(--([a-z]+)\)\s*;/g),
    ];
    // Each --color-x must point at --x, not at another token.
    for (const [, colorName, varName] of mapped) {
      expect(varName, `--color-${colorName} points at --${varName}`).toBe(
        colorName,
      );
    }
    // Every token has a mapping and there are no extra ones.
    expect(mapped.map((m) => m[1]).sort()).toEqual(
      Object.keys(dayTokens).sort(),
    );
  });
});
