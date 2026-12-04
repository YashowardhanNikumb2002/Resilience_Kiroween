import { describe, expect, it } from "vitest";
import { decideAccess, safeReturnTo } from "./route-guard";

const OUT = { signedIn: false, onboardingComplete: false };
const NEW = { signedIn: true, onboardingComplete: false };
const DONE = { signedIn: true, onboardingComplete: true };

describe("screen guard (task 1.4, R1.1)", () => {
  it("public paths are open to everyone", () => {
    for (const p of [
      "/invite/abc",
      "/safety",
      "/api/health",
      "/api/report-error",
      "/api/auth/after-sign-in",
    ]) {
      for (const who of [OUT, NEW, DONE])
        expect(decideAccess(p, who), p).toEqual({ action: "next" });
    }
  });

  it("the root goes to sign-in when signed out, otherwise to home or onboarding", () => {
    expect(decideAccess("/", OUT)).toEqual({
      action: "redirect",
      to: "/sign-in",
    });
    expect(decideAccess("/", NEW)).toEqual({
      action: "redirect",
      to: "/onboarding",
    });
    expect(decideAccess("/", DONE)).toEqual({
      action: "redirect",
      to: "/today",
    });
  });
  it("sign-in and sign-up pages: open when signed out, otherwise sent on to home or onboarding", () => {
    for (const p of ["/sign-in", "/sign-up"]) {
      expect(decideAccess(p, OUT), p).toEqual({ action: "next" });
      expect(decideAccess(p, NEW), p).toEqual({
        action: "redirect",
        to: "/onboarding",
      });
      expect(decideAccess(p, DONE), p).toEqual({
        action: "redirect",
        to: "/today",
      });
    }
  });
  it("signed out: pages go to sign-in with a return address, API calls get 401", () => {
    expect(decideAccess("/today", OUT)).toEqual({
      action: "redirect",
      to: "/sign-in?returnTo=%2Ftoday",
    });
    expect(decideAccess("/api/tasks/entries", OUT)).toEqual({
      action: "deny",
      status: 401,
    });
  });

  it("orientation not finished: only onboarding, sign-out and safety (done-when, screen half)", () => {
    for (const p of [
      "/onboarding",
      "/onboarding/understand-change",
      "/sign-out",
      "/safety",
    ]) {
      expect(decideAccess(p, NEW), p).toEqual({ action: "next" });
    }
    for (const p of ["/today", "/tasks", "/shift", "/profile", "/members"]) {
      expect(decideAccess(p, NEW), p).toEqual({
        action: "redirect",
        to: "/onboarding",
      });
    }
    expect(decideAccess("/api/tasks/entries", NEW)).toEqual({
      action: "deny",
      status: 403,
    });
  });

  it("orientation finished: everything opens, including reopening onboarding (R1.6)", () => {
    for (const p of [
      "/today",
      "/tasks",
      "/onboarding/notice-context",
      "/api/tasks/entries",
    ]) {
      expect(decideAccess(p, DONE), p).toEqual({ action: "next" });
    }
  });

  it("look-alike paths are not treated as public", () => {
    for (const p of [
      "/sign-in-elsewhere",
      "/safety-off",
      "/api/healthz",
      "/onboarding-skip",
    ]) {
      expect(decideAccess(p, NEW).action, p).not.toBe("next");
    }
  });
});

describe("return address (E-9)", () => {
  it("keeps same-site paths and refuses anything that could leave the app", () => {
    expect(safeReturnTo("/today?x=1")).toBe("/today?x=1");
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "today",
      "",
      null,
      undefined,
    ]) {
      expect(safeReturnTo(bad as string), String(bad)).toBe("/today");
    }
  });
});
