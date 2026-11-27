import { describe, expect, it } from "vitest";
import { checkHealth } from "./health";

describe("health check (task 0.12)", () => {
  it("reports DB_UNAVAILABLE, with no detail, when the database settings are empty (not read from the environment)", async () => {
    const stderr = process.stderr.write.bind(process.stderr);
    const out: string[] = [];
    process.stderr.write = ((c: string) => (
      out.push(String(c)),
      true
    )) as never;
    try {
      expect(await checkHealth("", "")).toEqual({
        status: "error",
        code: "DB_UNAVAILABLE",
      });
      expect(await checkHealth("http://127.0.0.1:9", "not-a-key")).toEqual({
        status: "error",
        code: "DB_UNAVAILABLE",
      });
    } finally {
      process.stderr.write = stderr;
    }
    expect(out.join("")).not.toContain("not-a-key");
  });
});
