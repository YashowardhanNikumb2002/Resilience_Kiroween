import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { THOUGHTS, type Thought } from "@/content/thoughts";
import {
  EMPTY_DECK,
  dismissForShift,
  isDismissed,
  parseDeck,
  thoughtForShift,
  type DeckState,
} from "./thought-deck";

const bank = (n: number, status: Thought["status"] = "approved"): Thought[] =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    text: `Line ${i + 1}`,
    status,
  }));
/** A simple seeded generator, so a failing run can be repeated. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
function run(b: Thought[], shifts: number, random: () => number) {
  let state: DeckState = EMPTY_DECK;
  const ids: number[] = [];
  for (let i = 0; i < shifts; i++) {
    const r = thoughtForShift(b, state, `shift-${i}`, random);
    state = r.state;
    ids.push(r.thought!.id);
  }
  return ids;
}

describe("the bank (R5.17)", () => {
  it("holds the 56 approved lines, all different, none draft", () => {
    expect(THOUGHTS).toHaveLength(56);
    expect(new Set(THOUGHTS.map((t) => t.id)).size).toBe(56);
    expect(new Set(THOUGHTS.map((t) => t.text)).size).toBe(56);
    expect(THOUGHTS.every((t) => t.status === "approved")).toBe(true);
    expect(
      THOUGHTS.every((t) => t.text.length > 0 && t.text.length <= 100),
    ).toBe(true);
  });
  it("leaves out the three lines Nishita set aside", () => {
    const texts = THOUGHTS.map((t) => t.text);
    for (const aside of [
      "Take a quiet moment for yourself before you begin.",
      "Heavy day? Choose one small thing. That is enough.",
      "You do not have to do it all alone.",
    ])
      expect(texts).not.toContain(aside);
  });
});

describe("the deck (R5.18)", () => {
  it("shows no repeat until every line has been shown, then starts a new deck", () => {
    const b = bank(7);
    const ids = run(b, 21, seeded(7));
    for (const start of [0, 7, 14])
      expect(new Set(ids.slice(start, start + 7)).size).toBe(7);
    // A new deck does not open with the line that closed the last one.
    expect(ids[7]).not.toBe(ids[6]);
    expect(ids[14]).not.toBe(ids[13]);
  });
  it("holds for any random source and any bank size (property)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 30 }),
        fc.integer({ min: 1, max: 4 }),
        fc.integer(),
        (size, decks, seed) => {
          const ids = run(bank(size), size * decks, seeded(Math.abs(seed)));
          for (let d = 0; d < decks; d++)
            expect(new Set(ids.slice(d * size, (d + 1) * size)).size).toBe(
              size,
            );
        },
      ),
    );
  });
  it("gives the same shift the same line after a reload", () => {
    const b = bank(10);
    const first = thoughtForShift(b, EMPTY_DECK, "s1", seeded(1));
    const again = thoughtForShift(b, first.state, "s1", seeded(99));
    expect(again.thought).toEqual(first.thought);
    expect(again.state.shown).toEqual(first.state.shown);
  });
  it("never draws a draft line, and shows nothing with no approved line", () => {
    const mixed = [
      ...bank(3, "draft"),
      { id: 9, text: "Only one", status: "approved" } as Thought,
    ];
    for (let i = 0; i < 5; i++)
      expect(
        thoughtForShift(mixed, EMPTY_DECK, `s${i}`, seeded(i)).thought?.id,
      ).toBe(9);
    expect(
      thoughtForShift(bank(4, "draft"), EMPTY_DECK, "s", seeded(1)).thought,
    ).toBeNull();
    expect(thoughtForShift([], EMPTY_DECK, "s", seeded(1)).thought).toBeNull();
  });
  it("works with a single approved line", () => {
    const b = bank(1);
    expect(run(b, 3, seeded(1))).toEqual([1, 1, 1]);
  });
});

describe("dismissing and reading what was stored", () => {
  it("remembers a hidden shift, and only that shift", () => {
    const s = dismissForShift(EMPTY_DECK, "a");
    expect(isDismissed(s, "a")).toBe(true);
    expect(isDismissed(s, "b")).toBe(false);
  });
  it("keeps the list of hidden shifts short", () => {
    let s = EMPTY_DECK;
    for (let i = 0; i < 200; i++) s = dismissForShift(s, `s${i}`);
    expect(s.dismissed).toHaveLength(60);
    expect(isDismissed(s, "s199")).toBe(true);
  });
  it("treats unreadable storage as an empty deck", () => {
    for (const raw of [null, "", "not json", "42", '{"shown":"x","current":5}'])
      expect(parseDeck(raw)).toEqual(EMPTY_DECK);
    expect(
      parseDeck(
        '{"shown":[1,2,"x"],"current":{"shiftId":"s","id":2},"dismissed":["a",3]}',
      ),
    ).toEqual({
      shown: [1, 2],
      current: { shiftId: "s", id: 2 },
      dismissed: ["a"],
    });
  });
});
