import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// End-to-end flows at 360 px (task 6.4, NFR-12, HC-5): J1, J2 and J7. They run against the
// seeded demo and change its data, so every spec resets the demo first, and the files run one
// at a time. The environment (Supabase URL, service-role key for the reset, demo passwords)
// comes from E2E_ENV_FILE, default .env.local. Never commit that file.
//   Local:  npm run test:e2e              (starts `next dev` on port 3100)
//   Hosted: E2E_BASE_URL=https://... E2E_ENV_FILE=<hosted env file> npm run test:e2e -- e2e/j1-golden-path.spec.ts
const envFile = process.env.E2E_ENV_FILE ?? ".env.local";
if (existsSync(envFile)) process.loadEnvFile(envFile);

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3100";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    viewport: { width: 360, height: 780 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run dev -- -p 3100",
        url: "http://localhost:3100/sign-in",
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
