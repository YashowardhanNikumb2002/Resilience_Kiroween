import { defineConfig } from "vitest/config";

// Security-rule tests (task 0.11 and later). They need the local Supabase stack, so they run
// with `npm run db:test:rls` and in the CI "Database" job, not with `npm test`.
export default defineConfig({
  test: {
    environment: "node",
    include: ["supabase/rls/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
