// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  CARE_CIRCLE_INFO,
  INVITE_LINK_INFO,
  WHAT_YOU_WRITE_INFO,
  YOUR_ROLE_INFO,
} from "@/content/ui-labels";
import { JoinInfoPoints } from "./JoinInfoPoints";
afterEach(cleanup);
const CASES = [
  ["More about the care circle", CARE_CIRCLE_INFO],
  ["More about your role", YOUR_ROLE_INFO],
  ["More about what you write", WHAT_YOU_WRITE_INFO],
  ["More about the invite link", INVITE_LINK_INFO],
] as const;
describe("join info points (task 1.11)", () => {
  it("shows four closed info points", () => {
    render(<JoinInfoPoints />);
    for (const [name] of CASES) {
      const button = screen.getByRole("button", { name });
      expect(button.getAttribute("aria-expanded")).toBe("false");
    }
  });
  it.each(CASES)(
    "%s opens with its text on Enter and on Space, not on hover or focus",
    async (name, text) => {
      const user = userEvent.setup();
      render(<JoinInfoPoints />);
      const button = screen.getByRole("button", { name });
      const panel = () =>
        document.getElementById(button.getAttribute("aria-controls")!)!;
      await user.hover(button);
      button.focus();
      expect(button.getAttribute("aria-expanded")).toBe("false");
      await user.keyboard("{Enter}");
      expect(button.getAttribute("aria-expanded")).toBe("true");
      expect(panel().textContent).toContain(text);
      await user.keyboard("{Enter}");
      expect(button.getAttribute("aria-expanded")).toBe("false");
      await user.keyboard(" ");
      expect(button.getAttribute("aria-expanded")).toBe("true");
    },
  );
});
