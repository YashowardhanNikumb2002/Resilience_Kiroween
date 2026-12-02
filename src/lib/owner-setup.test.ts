import { describe, expect, it } from "vitest";
import {
  OWNER_SETUP_HREF,
  OWNER_SETUP_STEPS,
  ownerSetupResumeHref,
  parseOwnerSetupProgress,
} from "./owner-setup";
const step = (key: string, done: boolean, optional = key === "access") => ({
  key,
  done,
  optional,
});
const raw = (
  done: Record<string, boolean>,
  over: Record<string, unknown> = {},
) => ({
  required: true,
  demo: false,
  finished_at: null,
  // The database order may differ; the parser puts the steps in the fixed order.
  steps: [...OWNER_SETUP_STEPS].reverse().map((k) => step(k, done[k] ?? false)),
  ...over,
});
describe("owner setup progress (task 1.13, R15.8)", () => {
  it("keeps the order circle, profile, caregivers, schedule, access", () => {
    const p = parseOwnerSetupProgress(raw({ circle: true }));
    expect(p?.steps.map((s) => s.key)).toEqual([
      "circle",
      "profile",
      "caregivers",
      "schedule",
      "access",
    ]);
  });
  it("resumes at the first open step, after a stop at any step", () => {
    const cases: [Record<string, boolean>, string][] = [
      [{ circle: true }, "profile"],
      [{ circle: true, profile: true }, "caregivers"],
      [{ circle: true, profile: true, caregivers: true }, "schedule"],
      [
        { circle: true, profile: true, caregivers: true, schedule: true },
        "access",
      ],
      // A later step done some other way does not skip an earlier open one.
      [{ circle: true, schedule: true }, "profile"],
    ];
    for (const [done, next] of cases) {
      const p = parseOwnerSetupProgress(raw(done))!;
      expect(p.next, next).toBe(next);
      expect(ownerSetupResumeHref(p)).toBe(
        OWNER_SETUP_HREF[next as keyof typeof OWNER_SETUP_HREF],
      );
    }
  });
  it("lets the owner finish once the required steps are done; access is optional", () => {
    const p = parseOwnerSetupProgress(
      raw({ circle: true, profile: true, caregivers: true, schedule: true }),
    )!;
    expect(p.canFinish).toBe(true);
    const q = parseOwnerSetupProgress(
      raw({ circle: true, profile: true, caregivers: true }),
    )!;
    expect(q.canFinish).toBe(false);
  });
  it("sends nobody anywhere when the setup is not needed: the demo circle or a finished setup", () => {
    const demo = parseOwnerSetupProgress(
      raw({ circle: true }, { required: false, demo: true }),
    )!;
    expect(ownerSetupResumeHref(demo)).toBeNull();
    const finished = parseOwnerSetupProgress(
      raw(
        {
          circle: true,
          profile: true,
          caregivers: true,
          schedule: true,
          access: true,
        },
        { required: false, finished_at: "2026-12-01T10:00:00Z" },
      ),
    )!;
    expect(finished.finishedAt).toBe("2026-12-01T10:00:00Z");
    expect(finished.next).toBeNull();
    expect(ownerSetupResumeHref(finished)).toBeNull();
  });
  it("refuses an answer it does not understand, instead of guessing", () => {
    expect(parseOwnerSetupProgress(null)).toBeNull();
    expect(parseOwnerSetupProgress({ required: true })).toBeNull();
    expect(
      parseOwnerSetupProgress({ ...raw({}), steps: raw({}).steps.slice(1) }),
    ).toBeNull();
    expect(
      parseOwnerSetupProgress({
        ...raw({}),
        steps: [...raw({}).steps, step("payments", false)],
      }),
    ).toBeNull();
    expect(
      parseOwnerSetupProgress({
        ...raw({}),
        steps: raw({}).steps.map((s) => ({ ...s, done: "yes" })),
      }),
    ).toBeNull();
  });
});
