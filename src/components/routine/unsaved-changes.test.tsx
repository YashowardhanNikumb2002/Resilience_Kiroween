// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ROUTINE_LABELS as L } from "@/content/routine-labels";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push,
    back: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

import {
  GuardedBackLink,
  UnsavedChangesProvider,
  hasUnsavedChanges,
  useBeforeUnloadWarning,
  useUnsavedChanges,
} from "./unsaved-changes";

afterEach(() => {
  cleanup();
  push.mockClear();
});

function Editor({ edited }: { edited: boolean }) {
  const { setDirty } = useUnsavedChanges();
  useBeforeUnloadWarning(edited);
  return (
    <button type="button" onClick={() => setDirty(edited)}>
      Edit
    </button>
  );
}
function Harness({ edited }: { edited: boolean }) {
  return (
    <UnsavedChangesProvider>
      <GuardedBackLink href="/tasks" label="Back to Tasks" />
      <Editor edited={edited} />
    </UnsavedChangesProvider>
  );
}

describe("hasUnsavedChanges", () => {
  it("is false for equal content and true after a change", () => {
    expect(hasUnsavedChanges({ n: "a", r: [1] }, { n: "a", r: [1] })).toBe(
      false,
    );
    expect(hasUnsavedChanges({ n: "a", r: [1] }, { n: "b", r: [1] })).toBe(
      true,
    );
  });
});

describe("beforeunload warning", () => {
  it("asks the browser to confirm only while there are unsaved edits", () => {
    const { unmount } = render(<Harness edited />);
    const on = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(on);
    expect(on.defaultPrevented).toBe(true);
    unmount();
    render(<Harness edited={false} />);
    const off = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(off);
    expect(off.defaultPrevented).toBe(false);
  });
});

describe("Back to Tasks with a confirm step", () => {
  it("opens the confirm dialog when there are unsaved edits, and stays on Keep editing", async () => {
    const user = userEvent.setup();
    render(<Harness edited />);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("link", { name: "Back to Tasks" }));
    expect(screen.getByText(L.leaveTitle)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: L.leaveStay }));
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByText(L.leaveTitle)).toBeNull();
  });

  it("leaves to /tasks only after Leave without saving", async () => {
    const user = userEvent.setup();
    render(<Harness edited />);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("link", { name: "Back to Tasks" }));
    await user.click(screen.getByRole("button", { name: L.leaveGo }));
    expect(push).toHaveBeenCalledWith("/tasks");
  });

  it("does not ask when nothing was changed", () => {
    render(<Harness edited={false} />);
    const link = screen.getByRole("link", { name: "Back to Tasks" });
    expect(fireEvent.click(link)).toBe(true);
    expect(screen.queryByText(L.leaveTitle)).toBeNull();
  });
});
