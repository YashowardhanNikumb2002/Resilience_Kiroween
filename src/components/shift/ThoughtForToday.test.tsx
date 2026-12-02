// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { THOUGHTS, THOUGHT_LABELS } from "@/content/thoughts";
import { ThoughtForToday } from "./ThoughtForToday";

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);
const lineShown = () =>
  THOUGHTS.find((t) => screen.queryByText(t.text) !== null)?.text;

describe("thought for today (task 3.13)", () => {
  it("shows one approved line with a heading and no information label", async () => {
    render(<ThoughtForToday shiftId="s1" />);
    expect(
      await screen.findByRole("heading", { name: THOUGHT_LABELS.heading }),
    ).toBeTruthy();
    expect(lineShown()).toBeTruthy();
    expect(
      screen.queryByText(/Recorded|Pattern noticed|Suggestion/),
    ).toBeNull();
  });
  it("shows the same line for the same shift after a reload", async () => {
    const { unmount } = render(<ThoughtForToday shiftId="s1" />);
    await screen.findByText(THOUGHT_LABELS.heading);
    const first = lineShown();
    unmount();
    render(<ThoughtForToday shiftId="s1" />);
    await screen.findByText(THOUGHT_LABELS.heading);
    expect(lineShown()).toBe(first);
  });
  it("can be hidden for this shift, stays hidden on a reload, and shows again for the next shift", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ThoughtForToday shiftId="s1" />);
    await user.click(
      await screen.findByRole("button", { name: THOUGHT_LABELS.dismiss }),
    );
    expect(screen.queryByText(THOUGHT_LABELS.heading)).toBeNull();
    unmount();
    render(<ThoughtForToday shiftId="s1" />);
    await Promise.resolve();
    expect(screen.queryByText(THOUGHT_LABELS.heading)).toBeNull();
    cleanup();
    render(<ThoughtForToday shiftId="s2" />);
    expect(await screen.findByText(THOUGHT_LABELS.heading)).toBeTruthy();
  });
  it("still shows a line when the browser cannot store anything", async () => {
    const real = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error("blocked");
    };
    try {
      render(<ThoughtForToday shiftId="s1" />);
      expect(await screen.findByText(THOUGHT_LABELS.heading)).toBeTruthy();
    } finally {
      Storage.prototype.getItem = real;
    }
  });
  it("the hide button is a real button with a touch-sized target", async () => {
    render(<ThoughtForToday shiftId="s1" />);
    const b = await screen.findByRole("button", {
      name: THOUGHT_LABELS.dismiss,
    });
    expect(b.className).toContain("min-h-11");
  });
});
