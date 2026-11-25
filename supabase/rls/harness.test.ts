import { describe, expect, it } from "vitest";
import { assertLocal, parseStatusEnv } from "./harness";

describe("harness guards", () => {
  it("refuses a hosted project URL", () => {
    expect(() => assertLocal("https://abcd.supabase.co")).toThrow(
      /only runs against a local/,
    );
    expect(() => assertLocal("http://127.0.0.1:54321")).not.toThrow();
    expect(() =>
      assertLocal("postgresql://postgres:postgres@127.0.0.1:54322/postgres"),
    ).not.toThrow();
  });

  it("reads `supabase status -o env` output", () => {
    expect(
      parseStatusEnv('API_URL="http://127.0.0.1:54321"\nANON_KEY="k"\n'),
    ).toEqual({
      API_URL: "http://127.0.0.1:54321",
      ANON_KEY: "k",
    });
  });
});
