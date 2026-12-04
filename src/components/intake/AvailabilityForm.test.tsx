// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { INTAKE_LABELS as L } from "@/content/intake-labels";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}));
vi.mock("@/server/my-circle", () => ({
  loadMyCircle: async () => ({
    status: "ok",
    supabase: {},
    circleId: "circle-1",
    userId: "user-1",
  }),
}));
vi.mock("@/server/intake", () => ({
  loadMyAvailability: async () => ({
    status: "ok",
    value: { slots: [], limits: "", version: null },
  }),
}));

import { AvailabilityForm } from "./AvailabilityForm";
import AvailabilityPage from "@/app/more/availability/page";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(fetchImpl = vi.fn()) {
  vi.stubGlobal("fetch", fetchImpl);
  render(
    <AvailabilityForm
      circleId="circle-1"
      initialSlots={[]}
      initialLimits=""
      initialVersion={null}
    />,
  );
  return { user: userEvent.setup(), fetchImpl };
}

describe("AvailabilityForm for a newly joined helper", () => {
  it("shows the limits field with the note not to enter health details", () => {
    setup();
    const limits = screen.getByLabelText(L.limitsLabel);
    const help = document.getElementById(
      limits.getAttribute("aria-describedby")!,
    )!;
    expect(help.textContent).toContain("Do not add health details");
  });

  it("saves the entered days, hours and limits to /api/availability", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: "ok", version: 1 }),
    });
    const { user } = setup(fetchImpl);
    await user.click(screen.getByRole("button", { name: L.availabilityAdd }));
    await user.click(screen.getByRole("checkbox", { name: L.days.mon }));
    await user.click(screen.getByRole("checkbox", { name: L.days.wed }));
    await user.type(screen.getByLabelText(L.availabilityFrom), "09:00");
    await user.type(screen.getByLabelText(L.availabilityTo), "12:30");
    await user.type(screen.getByLabelText(L.limitsLabel), "No lifting");
    await user.click(screen.getByRole("button", { name: L.availabilitySave }));
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/availability");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      circleId: "circle-1",
      daysAndHours: [{ days: ["mon", "wed"], from: "09:00", to: "12:30" }],
      limits: "No lifting",
      expectedVersion: null,
    });
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: L.availabilityDone })
        .getAttribute("href"),
    ).toBe("/today");
  });

  it("does not post when a slot has no day or time, and keeps the entered limits", async () => {
    const { user, fetchImpl } = setup();
    await user.click(screen.getByRole("button", { name: L.availabilityAdd }));
    await user.type(screen.getByLabelText(L.limitsLabel), "No lifting");
    await user.click(screen.getByRole("button", { name: L.availabilitySave }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      L.availabilityFix,
    );
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(
      (screen.getByLabelText(L.limitsLabel) as HTMLTextAreaElement).value,
    ).toBe("No lifting");
  });
});

describe("welcome page after onboarding", () => {
  it("offers Skip for now, which goes to /today, and no back link", async () => {
    render(
      await AvailabilityPage({
        searchParams: Promise.resolve({ welcome: "1" }),
      }),
    );
    expect(
      screen
        .getByRole("link", { name: L.availabilitySkip })
        .getAttribute("href"),
    ).toBe("/today");
    expect(screen.queryByRole("link", { name: /back/i })).toBeNull();
  });
});
