import { describe, expect, it } from "vitest";
import { classifyExpression, nameOf, scanLock } from "./licenses.mjs";

const policy = {
  allowed: ["MIT", "Apache-2.0", "ISC"],
  review: { "LGPL-3.0-or-later": "note", "MPL-2.0": "note" },
};

describe("classifying licenses", () => {
  it("passes permissive licenses", () => {
    expect(classifyExpression("MIT", policy)).toBe("allowed");
    expect(classifyExpression("Apache-2.0", policy)).toBe("allowed");
  });

  it("sends weak copyleft to review", () => {
    expect(classifyExpression("MPL-2.0", policy)).toBe("review");
    expect(classifyExpression("LGPL-3.0-or-later", policy)).toBe("review");
  });

  it("blocks strong copyleft, unknown and missing licenses", () => {
    expect(classifyExpression("GPL-3.0-only", policy)).toBe("blocked");
    expect(classifyExpression("AGPL-3.0-or-later", policy)).toBe("blocked");
    expect(classifyExpression("SSPL-1.0", policy)).toBe("blocked");
    expect(classifyExpression("UNLICENSED", policy)).toBe("blocked");
    expect(classifyExpression("SEE LICENSE IN LICENSE.txt", policy)).toBe(
      "blocked",
    );
    expect(classifyExpression(undefined, policy)).toBe("blocked");
    expect(classifyExpression("", policy)).toBe("blocked");
  });

  it("AND takes the stricter class, OR takes the looser class", () => {
    expect(classifyExpression("MIT AND LGPL-3.0-or-later", policy)).toBe(
      "review",
    );
    expect(classifyExpression("MIT AND GPL-3.0-only", policy)).toBe("blocked");
    expect(classifyExpression("MIT OR GPL-3.0-only", policy)).toBe("allowed");
    expect(classifyExpression("(MIT OR GPL-3.0-only) AND ISC", policy)).toBe(
      "allowed",
    );
    expect(
      classifyExpression("Apache-2.0 AND LGPL-3.0-or-later AND MIT", policy),
    ).toBe("review");
  });

  it("treats a license with an exception as the base license", () => {
    expect(classifyExpression("Apache-2.0 WITH LLVM-exception", policy)).toBe(
      "allowed",
    );
  });

  it("blocks text that is not a valid expression", () => {
    expect(classifyExpression("MIT ISC", policy)).toBe("blocked");
  });
});

describe("scanning a lockfile", () => {
  const lock = {
    packages: {
      "": { name: "app" },
      "node_modules/a": { license: "MIT" },
      "node_modules/@scope/b": { license: "MPL-2.0" },
      "node_modules/c": { license: "GPL-3.0-only" },
      "node_modules/d": { license: "GPL-3.0-only", dev: true },
      "node_modules/x/node_modules/e": {},
    },
  };

  it("counts classes and ignores the project itself", () => {
    const r = scanLock(lock, policy);
    expect(r.total).toBe(5);
    expect(r.byClass).toEqual({ allowed: 1, review: 1, blocked: 3 });
    expect(r.review.get("MPL-2.0")).toEqual(["@scope/b"]);
  });

  it("fails on shipped blocked packages, only lists dev-only ones", () => {
    const r = scanLock(lock, policy);
    expect(r.blocked.map((b) => b.name).sort()).toEqual(["c", "e"]);
    expect(r.blockedDev.map((b) => b.name)).toEqual(["d"]);
  });

  it("finds the package name in a nested path", () => {
    expect(nameOf("node_modules/x/node_modules/@a/b")).toBe("@a/b");
  });
});
