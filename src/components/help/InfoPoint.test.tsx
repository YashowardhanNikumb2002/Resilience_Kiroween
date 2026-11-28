// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InfoPoint } from "./InfoPoint";

afterEach(cleanup);

function setup() {
  const user = userEvent.setup();
  render(
    <div>
      <button type="button">Elsewhere</button>
      <p>Plain page text</p>
      <InfoPoint topic="behaviorBar">Explains the behavior bar.</InfoPoint>
      <input aria-label="Other field" />
    </div>,
  );
  const button = screen.getByRole("button", {
    name: "More about the behavior bar",
  });
  const panel = () =>
    document.getElementById(button.getAttribute("aria-controls")!)!;
  return { user, button, panel };
}

describe("InfoPoint, keyboard only", () => {
  it("starts closed and links the button to its panel", () => {
    const { button, panel } = setup();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(panel()).not.toBeNull();
    expect(panel().hidden).toBe(true);
  });

  it("does not open on bare focus", async () => {
    const { user, button } = setup();
    await user.tab(); // Elsewhere
    await user.tab(); // the info point button
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens with Enter and with Space", async () => {
    const { user, button, panel } = setup();
    button.focus();
    await user.keyboard("{Enter}");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(panel().hidden).toBe(false);
    await user.keyboard("{Enter}");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    await user.keyboard(" ");
    expect(button.getAttribute("aria-expanded")).toBe("true");
  });

  it("stays open while focus moves on, then closes with Escape and returns focus", async () => {
    const { user, button, panel } = setup();
    button.focus();
    await user.keyboard("{Enter}");
    await user.tab(); // into the panel: close button
    expect(panel().hidden).toBe(false);
    await user.keyboard("{Escape}");
    expect(panel().hidden).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(button));
  });

  it("leaves Escape alone while focus is in another field", async () => {
    const { user, button, panel } = setup();
    await user.click(button);
    const field = screen.getByLabelText("Other field");
    field.focus();
    await user.keyboard("{Escape}");
    expect(panel().hidden).toBe(false);
    expect(document.activeElement).toBe(field);
  });
  it("closes with Escape after the explanation text was tapped", async () => {
    const { user, button, panel } = setup();
    await user.click(button);
    await user.click(screen.getByText("Explains the behavior bar."));
    await user.keyboard("{Escape}");
    expect(panel().hidden).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(button));
  });
  it("closes with the close button and returns focus to the info button", async () => {
    const { user, button, panel } = setup();
    button.focus();
    await user.keyboard("{Enter}");
    await user.tab();
    expect((document.activeElement as HTMLElement).textContent).toBe("Close");
    await user.keyboard("{Enter}");
    expect(panel().hidden).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(button));
  });
});

describe("InfoPoint, touch", () => {
  it("opens on tap and stays open", async () => {
    const { user, button, panel } = setup();
    await user.pointer([
      { keys: "[TouchA>]", target: button },
      { keys: "[/TouchA]" },
    ]);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(panel().hidden).toBe(false);
  });

  it("does not open on hover", async () => {
    const { user, button } = setup();
    await user.hover(button);
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("closes on a tap outside", async () => {
    const { user, button, panel } = setup();
    await user.click(button);
    expect(panel().hidden).toBe(false);
    await user.pointer([
      { keys: "[TouchA>]", target: screen.getByText("Elsewhere") },
      { keys: "[/TouchA]" },
    ]);
    expect(panel().hidden).toBe(true);
  });

  it("returns focus to the info button after a tap on page text outside", async () => {
    const { user, button, panel } = setup();
    await user.click(button);
    await user.tab();
    expect(document.activeElement?.textContent).toBe("Close");
    await user.pointer([
      { keys: "[TouchA>]", target: screen.getByText("Plain page text") },
      { keys: "[/TouchA]" },
    ]);
    expect(panel().hidden).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(button));
  });
  it("keeps focus on another control that was tapped outside", async () => {
    const { user, button, panel } = setup();
    await user.click(button);
    const field = screen.getByLabelText("Other field");
    await user.pointer([
      { keys: "[TouchA>]", target: field },
      { keys: "[/TouchA]" },
    ]);
    expect(panel().hidden).toBe(true);
    // Wait a tick, so a late focus move would show up.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.activeElement).toBe(field);
  });
  it("stays open when a finger goes down outside and no release follows (a scroll)", async () => {
    const { user, button, panel } = setup();
    await user.click(button);
    await user.pointer({
      keys: "[TouchA>]",
      target: screen.getByText("Elsewhere"),
    });
    expect(panel().hidden).toBe(false);
  });
  it("stays open when a press starts inside the explanation and ends outside", async () => {
    const { user, button, panel } = setup();
    await user.click(button);
    await user.pointer([
      {
        keys: "[MouseLeft>]",
        target: screen.getByText("Explains the behavior bar."),
      },
      { target: screen.getByText("Elsewhere") },
      { keys: "[/MouseLeft]" },
    ]);
    expect(panel().hidden).toBe(false);
  });
  it("closes on a tap in the empty space beside the button", async () => {
    const { user, button, panel } = setup();
    await user.click(button);
    // The wrapper is wider than the button, so its empty area is outside the button and panel.
    await user.click(button.parentElement as HTMLElement);
    expect(panel().hidden).toBe(true);
  });

  it("closes on the close button with a tap", async () => {
    const { user, button, panel } = setup();
    await user.click(button);
    await user.pointer([
      {
        keys: "[TouchA>]",
        target: screen.getByRole("button", { name: "Close" }),
      },
      { keys: "[/TouchA]" },
    ]);
    expect(panel().hidden).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(button));
  });

  it("stays open when the explanation text is tapped", async () => {
    const { user, button, panel } = setup();
    await user.click(button);
    await user.click(screen.getByText("Explains the behavior bar."));
    expect(panel().hidden).toBe(false);
  });
});
