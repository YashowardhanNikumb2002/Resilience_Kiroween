import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkLibrary } from "./library.mjs";

const FILE = fileURLToPath(
  new URL("../../content/library/library.json", import.meta.url),
);

const source = (over = {}) => ({
  slug: "a-source",
  title: "A page",
  publisher: "A publisher",
  url_or_citation: "https://www.example.org/page",
  status: "draft",
  ...over,
});
const approvedSource = (over = {}) =>
  source({
    status: "approved",
    published_or_reviewed_on: "2026-11-26",
    paraphrased_summary: "Our words.",
    applicability: "Caregivers at home.",
    limitations: "General only.",
    terms_check_note: "Link and paraphrase.",
    reviewer: "Nishita",
    approved_on: "2026-11-27",
    ...over,
  });
const card = (over = {}) => ({
  slug: "a-card",
  scenario_key: "declined_task",
  title: "A card",
  status: "draft",
  options: [
    { position: 1, option_text: "Offer a choice.", source: "a-source" },
  ],
  ...over,
});
const approvedCard = (over = {}) =>
  card({
    status: "approved",
    plain_explanation: "It may feel rushed.",
    uncertainty_statement: "Not every idea works.",
    seek_help_text: "Call the clinician if this is new.",
    reviewer: "Nishita",
    approved_on: "2026-11-27",
    ...over,
  });
const lib = (sources, cards, rules = []) => ({
  version: 1,
  sources,
  scenario_cards: cards,
  red_flag_rules: rules,
});
const problems = (l) => checkLibrary(l, JSON.stringify(l, null, 2));

describe("the library file check (task 4.2)", () => {
  it("the real content/library/library.json passes", () => {
    const text = readFileSync(FILE, "utf8");
    expect(checkLibrary(JSON.parse(text), text)).toEqual([]);
  });
  it("a complete approved source and card pass", () => {
    expect(problems(lib([approvedSource()], [approvedCard()]))).toEqual([]);
  });
  it("an approved source needs every field the database asks for", () => {
    const p = problems(
      lib(
        [approvedSource({ limitations: " ", published_or_reviewed_on: null })],
        [],
      ),
    );
    expect(p).toContain(
      "source a-source: approved, so limitations is required",
    );
    expect(p).toContain(
      "source a-source: approved, so published_or_reviewed_on is required",
    );
  });
  it("an approved source needs its terms checked and no drafted fields left (HC-9, review on #62)", () => {
    for (const note of [
      "The terms of use are not checked yet.",
      "Terms NOT yet checked.",
      "Not checked.",
    ])
      expect(
        problems(lib([approvedSource({ terms_check_note: note })], [])),
        note,
      ).toContain(
        "source a-source: approved, so the publisher's terms must be checked first: terms_check_note still says not checked",
      );
    // A draft may say so; that is the point of the note.
    expect(
      problems(lib([source({ terms_check_note: "Not checked yet." })], [])),
    ).toEqual([]);
    expect(
      problems(lib([approvedSource({ _drafted: ["limitations"] })], [])),
    ).toContain(
      "source a-source: approved, so _drafted must be empty: keep or change each drafted field first",
    );
    expect(
      problems(
        lib(
          [approvedSource()],
          [approvedCard({ _drafted: ["seek_help_text"] })],
        ),
      ),
    ).toContain(
      "card a-card: approved, so _drafted must be empty: keep or change each drafted field first",
    );
    expect(
      problems(lib([approvedSource({ _drafted: [] })], [approvedCard()])),
    ).toEqual([]);
  });
  it("a paraphrase is a short summary, at most 800 characters", () => {
    expect(
      problems(lib([source({ paraphrased_summary: "a ".repeat(401) })], [])),
    ).toContain(
      "source a-source: paraphrased_summary is over 800 characters; keep it a short summary in our own words",
    );
  });
  it("anything that looks like a link must be https, as in the database (#61)", () => {
    for (const url of [
      "//www.alz.org/help-support",
      "mailto:someone@example.org",
      "javascript:alert(1)",
    ])
      expect(
        problems(lib([source({ url_or_citation: url })], [])),
        url,
      ).toContain("source a-source: a web address must start with https://");
    expect(
      problems(
        lib(
          [
            source({
              url_or_citation:
                "Bathing: a caregiver guide. Alzheimer's Association, 2024.",
            }),
          ],
          [],
        ),
      ),
    ).toEqual([]);
  });
  it("forums, social sites and plain http are refused; a printed citation is fine", () => {
    for (const url of [
      "https://www.reddit.com/r/x",
      "https://www.alzconnected.org/discussion/1",
      "https://www.example.org/community/x",
    ])
      expect(problems(lib([source({ url_or_citation: url })], []))).toContain(
        "source a-source: forums and social sites cannot be sources",
      );
    expect(
      problems(lib([source({ url_or_citation: "http://www.alz.org/x" })], [])),
    ).toContain("source a-source: a web address must start with https://");
    expect(
      problems(
        lib([source({ url_or_citation: "A printed guide, 2024." })], []),
      ),
    ).toEqual([]);
  });
  it("at most three options, each position once, each with a source in the file", () => {
    const four = [1, 2, 3, 3].map((position) => ({
      position,
      option_text: "x",
      source: "a-source",
    }));
    const p = problems(lib([source()], [card({ options: four })]));
    expect(p).toContain(
      "card a-card: a card shows at most three options (R7.2)",
    );
    expect(p).toContain("card a-card: option position 3 is used twice");
    expect(
      problems(
        lib(
          [source()],
          [
            card({
              options: [{ position: 1, option_text: "x", source: "missing" }],
            }),
          ],
        ),
      ),
    ).toContain(
      'card a-card: option 1 names source "missing", which is not in the file',
    );
  });
  it("an approved card needs approved sources, its safety texts and an option", () => {
    const p = problems(lib([source()], [approvedCard({ seek_help_text: "" })]));
    expect(p).toContain(
      'card a-card: approved, so option 1\'s source "a-source" must be approved too',
    );
    expect(p).toContain("card a-card: approved, so seek_help_text is required");
    expect(
      problems(lib([approvedSource()], [approvedCard({ options: [] })])),
    ).toContain("card a-card: approved, so it needs at least one option");
    // The no-match card shows safety information only.
    expect(
      problems(
        lib(
          [],
          [approvedCard({ scenario_key: "general_safety", options: [] })],
        ),
      ),
    ).toEqual([]);
  });
  it("no restraint, and the project's wording rules apply to every line", () => {
    const p = problems(
      lib(
        [approvedSource()],
        [
          approvedCard({
            options: [
              {
                position: 1,
                option_text: "Hold him down until he is calm.",
                source: "a-source",
              },
              {
                position: 2,
                option_text: "Give an extra dose of his medicine.",
                source: "a-source",
              },
            ],
          }),
        ],
      ),
    );
    expect(p).toContain("card a-card: option 1 suggests restraint (S-8)");
    expect(p.some((x) => x.startsWith("line ") && /dose/i.test(x))).toBe(true);
  });
  it("slugs are unique and well formed, and red-flag rules need an approver to be approved", () => {
    const p = problems(
      lib(
        [source(), source()],
        [],
        [
          {
            slug: "Bad Slug",
            category: "Fall",
            kind: "keyword",
            pattern_or_params: {},
            status: "approved",
          },
        ],
      ),
    );
    expect(p).toContain("source a-source: slug is used twice");
    expect(p).toContain(
      "rule Bad Slug: slug must be lower-case letters, digits and hyphens",
    );
    expect(p).toContain(
      "rule Bad Slug: approved, so approved_by and approved_on are required",
    );
  });
});
