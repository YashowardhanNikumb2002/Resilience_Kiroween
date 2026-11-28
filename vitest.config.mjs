import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for scripts (task 0.9) and, later, for app code under src/ (property tests, task 1.9).
// Database security tests run separately with `npm run db:test`.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` throws outside the Next.js server build, so tests use a no-op stand-in.
      // Same as "@/*" in tsconfig.json, so app modules that import "@/..." can be tested.
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("./scripts/lib/server-only-stub.mjs", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    testTimeout: 30000, // the hook tests start git and gitleaks
    include: ["scripts/**/*.test.mjs", "src/**/*.test.{ts,tsx}"],
  },
});
