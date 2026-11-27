import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Security-rule tests (task 0.11 and later). They need the local Supabase stack, so they run
// with `npm run db:test:rls` and in the CI "Database" job, not with `npm test`.
export default defineConfig({
  // Same aliases as vitest.config.mjs, so database tests can run server modules (4.3).
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("./scripts/lib/server-only-stub.mjs", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["supabase/rls/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
