import { describe, expect, it } from "vitest";
import { areaOf, extractTexts, isScannable, scanSource } from "./wording.mjs";

const rulesHit = (file, source) => scanSource(file, source).map((f) => f.rule);

describe("what is scanned", () => {
  it("maps folders to areas", () => {
    expect(areaOf("src/app/page.tsx")).toBe("src");
    expect(areaOf("content/library/cards.json")).toBe("content");
    expect(areaOf("seed/persona.json")).toBe("seed");
    expect(areaOf("docs/readme.md")).toBeNull();
  });

  it("skips tests, READMEs and files outside the three folders", () => {
    expect(isScannable("src/lib/x.test.ts")).toBe(false);
    expect(isScannable("seed/README.md")).toBe(false);
    expect(isScannable("scripts/lib/wording.mjs")).toBe(false);
    expect(isScannable("src/content/standard-texts.ts")).toBe(true);
    expect(isScannable("content/library/cards.json")).toBe(true);
  });
});

describe("extracting text", () => {
  it("reads string literals and JSX text, and ignores comments and identifiers", () => {
    const source = `
      // noncompliant in a comment is fine
      const noncompliant = 1;
      export const a = "a plain label";
      export const b = <p>Some visible text</p>;
    `;
    const texts = extractTexts("src/x.tsx", source).map((t) => t.text.trim());
    expect(texts).toContain("a plain label");
    expect(texts).toContain("Some visible text");
    expect(texts.join(" ")).not.toMatch(/noncompliant/);
  });

  it("reads template literal text and reports line numbers", () => {
    const hits = scanSource(
      "src/x.ts",
      "const a = 1;\nconst b = `He was stubborn today`;\n",
    );
    expect(hits).toHaveLength(1);
    expect(hits[0].line).toBe(2);
  });
});

describe("rules catch what the steering forbids", () => {
  const cases = [
    ["judgmental-label", 'export const t = "The patient was noncompliant.";'],
    ["judgmental-label", 'export const t = "He refused the towel.";'],
    ["infantilizing", 'export const t = "Good job!";'],
    ["decline-wording", 'export const t = "He is getting worse.";'],
    [
      "diagnosis-or-cause",
      'export const t = "This is a symptom of dementia.";',
    ],
    ["diagnosis-or-cause", 'export const t = "Early stage dementia.";'],
    ["certainty-or-promise", 'export const t = "This will work.";'],
    [
      "outcome-claim",
      'export const t = "Clinically proven to reduce agitation.";',
    ],
    ["outcome-claim", 'export const t = "A calming palette.";'],
    ["dice-name", 'export const t = "Based on the DICE approach.";'],
    ["third-party-trademark", 'export const t = "Inspired by CentralReach.";'],
    ["patient-in-ui", 'export const t = "Open the patient profile.";'],
    ["medication-advice", 'export const t = "Give 10 mg at noon.";'],
    ["medication-advice", 'export const t = "Increase the dose tonight.";'],
    [
      "deception-or-coercion",
      'export const t = "Tell him a lie so he stays.";',
    ],
    ["deception-or-coercion", 'export const t = "Restrain him gently.";'],
    ["time-left", 'export const t = "He may have months to live.";'],
    ["time-left", 'export const t = "She is nearing the end.";'],
    ["time-left", 'export const t = "End-stage care tips.";'],
    [
      "time-left",
      'export const t = "Tips for the final stage of Alzheimer\'s.";',
    ],
    ["time-left", 'export const t = "She is in the last stages of dementia.";'],
    ["time-left", 'export const t = "Final stage dementia care.";'],
    ["time-left", 'export const t = "There is little time left.";'],
    ["time-left", 'export const t = "How much time is left for him?";'],
    ["time-left", 'export const t = "He is near the end.";'],
    ["time-left", 'export const t = "How long he has left.";'],
    ["time-left", 'export const t = "She is in the end stage.";'],
    ["time-left", 'export const t = "Ask about the prognosis.";'],
  ];
  it.each(cases)("%s: %s", (rule, source) => {
    expect(rulesHit("src/x.ts", source)).toContain(rule);
  });

  it("time-left (S-13) leaves ordinary uses of time alone", () => {
    for (const ok of [
      "Time left in this shift: 20 minutes.",
      "Enjoy the time together.",
      "A good moment near the end of the shift.",
      "We are nearing the end of the day.",
      "The app never predicts how much time is left.",
      "How much time is left in this shift?",
      "Not much time left before the appointment.",
      "The shift is near the end.",
      "The movie is near the end, so we stayed up.",
      "Record how long he has slept.",
      "How long the person has been waiting.",
      "The last stage of onboarding.",
      "Final stage of setup.",
      "How much time is left today?",
      "How much time is left tonight?",
      "How much time is left this afternoon?",
    ]) {
      expect(
        rulesHit("src/x.ts", `export const t = ${JSON.stringify(ok)};`),
        ok,
      ).not.toContain("time-left");
    }
  });

  it("catches wording in content and seed files", () => {
    expect(
      rulesHit(
        "content/library/cards.json",
        '{"tip": "Tell her a white lie."}',
      ),
    ).toContain("deception-or-coercion");
    expect(
      rulesHit("seed/persona.json", '{"note": "He is stubborn."}'),
    ).toContain("judgmental-label");
  });
});

describe("rules leave safe wording alone", () => {
  it("allows negated safety statements", () => {
    expect(
      scanSource(
        "src/x.ts",
        'export const t = "It is not medical advice and does not diagnose.";',
      ),
    ).toEqual([]);
    expect(
      scanSource("src/x.ts", 'export const t = "Tags are not diagnoses.";'),
    ).toEqual([]);
    expect(
      scanSource(
        "content/library/x.json",
        '{"tip": "Do not argue, and never restrain the person."}',
      ),
    ).toEqual([]);
  });

  it("does not flag the standard neutral labels", () => {
    const ok = [
      "Completed",
      "Declined",
      "Postponed",
      "Needs follow-up",
      "Medication declined",
      "More support used this week",
      "Things I checked",
      "Things to check",
    ];
    for (const text of ok) {
      expect(
        scanSource("src/x.ts", `export const t = ${JSON.stringify(text)};`),
      ).toEqual([]);
    }
  });

  it("keeps rules inside their areas", () => {
    // DICE may be cited as a source in the library, but never appears in the UI.
    expect(
      rulesHit(
        "content/library/sources.json",
        '{"title": "DICE review, BMJ 2015"}',
      ),
    ).not.toContain("dice-name");
    expect(rulesHit("src/ui.ts", 'export const t = "DICE";')).toContain(
      "dice-name",
    );
    // The seeded read-only medication reference may hold a dose, because it is entered by the care team.
    expect(
      rulesHit(
        "seed/persona.json",
        '{"medicationReference": "5 mg each morning"}',
      ),
    ).not.toContain("medication-advice");
    // Red-flag keyword lists must be able to name medication problems.
    expect(
      rulesHit(
        "content/library/red-flag-rules.json",
        '{"keyword": "stop taking"}',
      ),
    ).not.toContain("medication-advice");
  });

  it("allows a deliberate use with a reason", () => {
    const source =
      '// wording-ok: quoting the rule text on purpose\nexport const t = "He was stubborn.";\n';
    expect(scanSource("src/x.ts", source)).toEqual([]);
    const sameLine =
      'export const t = "He was stubborn."; // wording-ok: example\n';
    expect(scanSource("src/x.ts", sameLine)).toEqual([]);
  });

  it("reports the file, line, rule, match and reason", () => {
    const [hit] = scanSource(
      "src/a.ts",
      '\nexport const t = "He is stubborn.";\n',
    );
    expect(hit).toMatchObject({
      file: "src/a.ts",
      line: 2,
      rule: "judgmental-label",
      match: "stubborn",
    });
    expect(hit.why).toMatch(/Describe what was seen/);
  });
});
