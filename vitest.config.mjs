import { defineConfig } from "vitest/config";

// Unit tests for scripts (task 0.9) and, later, for app code under src/ (property tests, task 1.9).
// Database security tests run separately with `npm run db:test`.
export default defineConfig({
  test: {
    environment: "node",
    include: ["scripts/**/*.test.mjs", "src/**/*.test.{ts,tsx}"],
  },
});
