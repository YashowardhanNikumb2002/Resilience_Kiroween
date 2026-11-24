import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  allowedPairs,
  dayTokens,
  MIN_TEXT_CONTRAST,
  MIN_UI_CONTRAST,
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
