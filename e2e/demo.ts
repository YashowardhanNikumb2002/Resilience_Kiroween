import { expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

type SeedShift = {
  caregiver: SeedKey;
  label: string;
  start: string;
  end: string;
  isodow: number[];
};
type SeedKey = "owner" | "caregiver_a" | "caregiver_b" | "helper";
const seed = JSON.parse(readFileSync("seed/demo-v1.json", "utf8")) as {
  circle: { time_zone: string };
  members: {
    email: string;
    display_name: string;
    password_env: string;
    role: string;
  }[];
  schedule: { shifts: SeedShift[] };
};
const KEYS: SeedKey[] = ["owner", "caregiver_a", "caregiver_b", "helper"];

export type Persona = {
  key: SeedKey;
  name: string;
  email: string;
  password: string;
  initials: string;
};
export function persona(key: SeedKey): Persona {
  const m = seed.members[KEYS.indexOf(key)];
  const password = process.env[m.password_env];
  if (!password)
    throw new Error(`${m.password_env} is not set (E2E_ENV_FILE).`);
  return {
    key,
    name: m.display_name,
    email: m.email,
    password,
    initials: m.display_name.slice(0, 2).toUpperCase(),
  };
}
/** True for the professional helper, who sees the handoff's task table only if the owner allows it. */
export function isHelper(who: Persona): boolean {
  return (
    seed.members.find((m) => m.display_name === who.name)?.role ===
    "professional_helper"
  );
}
export function personaByName(name: string): Persona {
  const key = KEYS[seed.members.findIndex((m) => m.display_name === name)];
  if (!key) throw new Error(`No seeded person called ${name}.`);
  return persona(key);
}

/**
 * The same scripts as `npm run demo:reset` and `npm run library:import`, with the environment the
 * config loaded. Both refuse a host that is not on DEMO_RESET_ALLOWED_HOSTS. Output is not shown.
 */
export async function resetDemoData(): Promise<void> {
  for (const script of ["scripts/demo-reset.mjs", "scripts/library-import.mjs"])
    execFileSync(
      process.execPath,
      ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", script],
      { env: process.env, stdio: "pipe" },
    );
}

/** Minutes since midnight and the ISO weekday (1 = Monday) in the circle's time zone. */
function circleNow(now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: seed.circle.time_zone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const dow =
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(parts.weekday) +
    1;
  return { minutes: Number(parts.hour) * 60 + Number(parts.minute), dow };
}
const toMinutes = (t: string) =>
  Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/**
 * Who can work a seeded shift right now: a shift opens two hours before it begins and closes when
 * it ends (start_shift()). Ruth is preferred, as in the J1 script, then Noah, Denise and Maria. A
 * shift with less than 10 minutes left is skipped, so a run does not cross its end.
 */
export function onShiftNow(now = new Date()): Persona {
  const { minutes, dow } = circleNow(now);
  const open = (s: SeedShift) => {
    const start = toMinutes(s.start);
    let end = toMinutes(s.end);
    if (end <= start) end += 24 * 60; // overnight
    // Today's shift, or yesterday's overnight shift that is still running.
    for (const [day, at] of [
      [dow, minutes],
      [dow === 1 ? 7 : dow - 1, minutes + 24 * 60],
    ] as const) {
      if (s.isodow.includes(day) && at >= start - 120 && at < end - 10)
        return true;
    }
    return false;
  };
  for (const key of [
    "caregiver_a",
    "caregiver_b",
    "helper",
    "owner",
  ] as SeedKey[]) {
    if (seed.schedule.shifts.some((s) => s.caregiver === key && open(s)))
      return persona(key);
  }
  throw new Error("No seeded shift is open now. Check the seed schedule.");
}

/** Signs in, and goes through the two orientation steps when they show (R1). */
export async function signIn(page: Page, who: Persona): Promise<void> {
  await page.context().clearCookies();
  await page.goto("/sign-in");
  await page.getByRole("textbox", { name: /email/i }).fill(who.email);
  await page.getByRole("textbox", { name: /password/i }).fill(who.password);
  await page.getByRole("button", { name: /^sign in$/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  if (new URL(page.url()).pathname.startsWith("/onboarding")) {
    await page.goto("/onboarding/your-role");
    await page.getByRole("button", { name: "Continue to step 2" }).click();
    await page.waitForURL(/\/onboarding\/how-to-use/);
    await page.getByRole("button", { name: "Finish" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/onboarding"));
  }
  // Straight after onboarding a person with no availability is asked for it; it can be skipped.
  if (new URL(page.url()).pathname.startsWith("/more/availability"))
    await page.goto("/today");
}

/** Starts the person's shift on Today if it is not started yet (R5.2). */
export async function startShift(page: Page): Promise<void> {
  await page.goto("/today");
  const start = page.getByRole("button", { name: "Start shift" });
  if (await start.isVisible()) await start.click();
  await expect(page.getByText(/^Started at /)).toBeVisible();
}

export const SAFETY_LINE = "In danger or badly hurt? Call 911 now.";
