import { describe, expect, it } from "vitest";
import {
  NISHITA,
  SUCHITH,
  YASH,
  evaluate,
  latestStates,
  productOwnerFiles,
  requirements,
} from "./review-rule.mjs";

const review = (login, state, at = "2026-11-23T10:00:00Z") => ({
  user: { login },
  state,
  submitted_at: at,
});
const CODE = ["src/server/guidance.ts"];
const SPEC = [".kiro/specs/mvp-requirements/requirements.md"];

describe("which files need Nishita", () => {
  it("lists the product-owner files", () => {
    expect(
      productOwnerFiles([
        "src/content/standard-texts.ts",
        "content/library/cards.json",
        "seed/persona.json",
        "docs/research/x.md",
        "docs/decisions/y.md",
        ".kiro/specs/mvp-requirements/requirements.md",
        ".kiro/steering/product-safety.md",
        ".kiro/steering/terminology-and-copy.md",
      ]),
    ).toHaveLength(8);
  });

  it("leaves technical files to the developers", () => {
    expect(
      productOwnerFiles([
        "src/server/a.ts",
        "src/app/page.tsx",
        "supabase/migrations/1.sql",
        ".kiro/specs/mvp-requirements/design.md",
        ".kiro/specs/mvp-requirements/tasks.md",
        ".kiro/steering/tech-stack-and-workflow.md",
        "docs/kiro-usage-log.md",
        "README.md",
        ".github/workflows/ci.yml",
      ]),
    ).toEqual([]);
  });
});

describe("who must approve", () => {
  it("Yash's pull request needs Suchith, and Suchith's needs Yash", () => {
    expect(requirements({ author: YASH, files: CODE }).everyone).toEqual([
      SUCHITH,
    ]);
    expect(requirements({ author: SUCHITH, files: CODE }).everyone).toEqual([
      YASH,
    ]);
  });

  it("Nishita's pull request needs one developer, not Nishita herself", () => {
    const r = requirements({ author: NISHITA, files: SPEC });
    expect(r.oneOf).toEqual([[YASH, SUCHITH]]);
    expect(r.everyone).toEqual([]);
  });

  it("adds Nishita when a developer changes product-owner files", () => {
    expect(
      requirements({ author: YASH, files: [...CODE, ...SPEC] }).everyone,
    ).toEqual([SUCHITH, NISHITA]);
  });
});

describe("reading reviews", () => {
  it("ignores the author's own review and comments", () => {
    const states = latestStates(
      [review(YASH, "APPROVED"), review(SUCHITH, "COMMENTED")],
      YASH,
    );
    expect(states.size).toBe(0);
  });

  it("the latest review that counts wins", () => {
    const approvedThenChanges = latestStates(
      [
        review(SUCHITH, "APPROVED", "2026-11-23T10:00:00Z"),
        review(SUCHITH, "CHANGES_REQUESTED", "2026-11-23T11:00:00Z"),
      ],
      YASH,
    );
    expect(approvedThenChanges.get(SUCHITH)).toBe("CHANGES_REQUESTED");
    const changesThenApproved = latestStates(
      [
        review(SUCHITH, "CHANGES_REQUESTED", "2026-11-23T10:00:00Z"),
        review(SUCHITH, "APPROVED", "2026-11-23T11:00:00Z"),
      ],
      YASH,
    );
    expect(changesThenApproved.get(SUCHITH)).toBe("APPROVED");
  });

  it("a later comment does not undo an approval", () => {
    const states = latestStates(
      [
        review(SUCHITH, "APPROVED", "2026-11-23T10:00:00Z"),
        review(SUCHITH, "COMMENTED", "2026-11-23T11:00:00Z"),
      ],
      YASH,
    );
    expect(states.get(SUCHITH)).toBe("APPROVED");
  });
});

describe("the rule", () => {
  it("is not met with no reviews, and asks the other developer", () => {
    const r = evaluate({ author: YASH, files: CODE, reviews: [] });
    expect(r.ok).toBe(false);
    expect(r.toRequest).toEqual([SUCHITH]);
    expect(r.problems[0]).toMatch(/Waiting for an approval from pinreddysu/);
  });

  it("is met when the other developer approves", () => {
    expect(
      evaluate({
        author: YASH,
        files: CODE,
        reviews: [review(SUCHITH, "APPROVED")],
      }).ok,
    ).toBe(true);
  });

  it("is not met by approving your own pull request", () => {
    expect(
      evaluate({
        author: YASH,
        files: CODE,
        reviews: [review(YASH, "APPROVED")],
      }).ok,
    ).toBe(false);
  });

  it("needs both the developer and Nishita for product-owner files", () => {
    const files = [...CODE, ...SPEC];
    expect(
      evaluate({ author: YASH, files, reviews: [review(SUCHITH, "APPROVED")] })
        .ok,
    ).toBe(false);
    expect(
      evaluate({ author: YASH, files, reviews: [review(NISHITA, "APPROVED")] })
        .ok,
    ).toBe(false);
    const both = evaluate({
      author: YASH,
      files,
      reviews: [review(SUCHITH, "APPROVED"), review(NISHITA, "APPROVED")],
    });
    expect(both.ok).toBe(true);
    expect(both.toRequest).toEqual([]);
  });

  it("asks only for the approvals that are still missing", () => {
    const r = evaluate({
      author: YASH,
      files: [...CODE, ...SPEC],
      reviews: [review(SUCHITH, "APPROVED")],
    });
    expect(r.toRequest).toEqual([NISHITA]);
  });

  it("accepts either developer for Nishita's own pull request", () => {
    expect(
      evaluate({
        author: NISHITA,
        files: SPEC,
        reviews: [review(SUCHITH, "APPROVED")],
      }).ok,
    ).toBe(true);
    expect(
      evaluate({
        author: NISHITA,
        files: SPEC,
        reviews: [review(YASH, "APPROVED")],
      }).ok,
    ).toBe(true);
    expect(
      evaluate({ author: NISHITA, files: SPEC, reviews: [] }).toRequest,
    ).toEqual([YASH, SUCHITH]);
  });

  it("is not met while someone has asked for changes, even with an approval", () => {
    const r = evaluate({
      author: YASH,
      files: [...CODE, ...SPEC],
      reviews: [
        review(SUCHITH, "APPROVED"),
        review(NISHITA, "CHANGES_REQUESTED"),
      ],
    });
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/09nishita asked for changes/);
  });

  it("a dismissed approval no longer counts", () => {
    expect(
      evaluate({
        author: YASH,
        files: CODE,
        reviews: [
          review(SUCHITH, "APPROVED", "2026-11-23T10:00:00Z"),
          review(SUCHITH, "DISMISSED", "2026-11-23T11:00:00Z"),
        ],
      }).ok,
    ).toBe(false);
  });

  it("treats an unknown author like Nishita: one developer reviews", () => {
    expect(
      evaluate({
        author: "some-bot",
        files: CODE,
        reviews: [review(YASH, "APPROVED")],
      }).ok,
    ).toBe(true);
  });
});

describe("the coding-only label", () => {
  const files = [...CODE, ...SPEC];
  const approvedBySuchith = [review(SUCHITH, "APPROVED")];

  it("skips Nishita when the other developer put the label on", () => {
    const r = evaluate({
      author: YASH,
      files,
      reviews: approvedBySuchith,
      codingOnlyBy: SUCHITH,
    });
    expect(r.ok).toBe(true);
    expect(r.waived).toBe(true);
    expect(r.toRequest).toEqual([]);
  });

  it("does not let the author waive their own review", () => {
    const r = evaluate({
      author: YASH,
      files,
      reviews: approvedBySuchith,
      codingOnlyBy: YASH,
    });
    expect(r.ok).toBe(false);
    expect(r.waived).toBe(false);
    expect(r.problems.join(" ")).toMatch(/09nishita/);
  });

  it("does not let Nishita or a stranger's label waive anything", () => {
    for (const by of [NISHITA, "someone-else", null]) {
      const r = evaluate({
        author: YASH,
        files,
        reviews: approvedBySuchith,
        codingOnlyBy: by,
      });
      expect(r.ok, String(by)).toBe(false);
    }
  });

  it("still needs the other developer's approval", () => {
    const r = evaluate({
      author: YASH,
      files,
      reviews: [],
      codingOnlyBy: SUCHITH,
    });
    expect(r.ok).toBe(false);
    expect(r.toRequest).toEqual([SUCHITH]);
  });

  it("works the same way for Suchith's pull requests", () => {
    const r = evaluate({
      author: SUCHITH,
      files,
      reviews: [review(YASH, "APPROVED")],
      codingOnlyBy: YASH,
    });
    expect(r.ok).toBe(true);
  });

  it("is not reported as a waiver when no product-owner file changed", () => {
    const r = evaluate({
      author: YASH,
      files: CODE,
      reviews: approvedBySuchith,
      codingOnlyBy: SUCHITH,
    });
    expect(r.ok).toBe(true);
    expect(r.waived).toBe(false);
  });
});
