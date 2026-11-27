/**
 * Task 0.12: the health check's database ping works for a signed-out visitor, which is how
 * /api/health calls it. The failure path is unit-tested in src/server/health.test.ts.
 */
import { describe, expect, it } from "vitest";
import { anonClient, readLocalStack } from "./harness";

describe("health_ping (task 0.12)", () => {
  it("a signed-out visitor gets 'ok' and nothing else", async () => {
    const { data, error } =
      await anonClient(readLocalStack()).rpc("health_ping");
    expect(error).toBeNull();
    expect(data).toBe("ok");
  });
});
