import { describe, expect, it } from "vitest";
import { checkPasswords, checkTarget, resetDemo } from "./demo-reset.mjs";

describe("demo reset guards (task 1.10)", () => {
  it("refuses any host not on the allow-list, and an empty list", () => {
    expect(checkTarget("http://127.0.0.1:54321", "127.0.0.1:54321")).toBeNull();
    expect(checkTarget("https://abcd.supabase.co", "127.0.0.1:54321")).toMatch(
      /Refused: abcd\.supabase\.co/,
    );
    expect(
      checkTarget("https://abcd.supabase.co", "abcd.supabase.co.evil.com"),
    ).toMatch(/Refused/);
    expect(checkTarget("http://127.0.0.1:54321", "")).toMatch(/empty/);
    expect(checkTarget("http://127.0.0.1:54321", undefined)).toMatch(/empty/);
    expect(checkTarget(undefined, "127.0.0.1:54321")).toMatch(/not a URL/);
  });

  it("names missing or short passwords, never their values", () => {
    const seed = {
      members: [
        { password_env: "DEMO_A" },
        { password_env: "DEMO_B" },
        { password_env: "DEMO_C" },
      ],
    };
    const problems = checkPasswords(seed, {
      DEMO_A: "short-pw",
      DEMO_C: "long-enough-password",
    }).join(" ");
    expect(problems).toMatch(/DEMO_A must be at least 12/);
    expect(problems).toMatch(/DEMO_B is not set/);
    expect(problems).not.toMatch(/DEMO_C/);
    expect(problems).not.toContain("short-pw");
  });

  it("stops before any request when the host is not allowed", async () => {
    await expect(
      resetDemo({
        NEXT_PUBLIC_SUPABASE_URL: "https://real-project.supabase.co",
        DEMO_RESET_ALLOWED_HOSTS: "127.0.0.1:54321",
        SUPABASE_SERVICE_ROLE_KEY: "not-used",
      }),
    ).rejects.toThrow(
      /Refused: real-project\.supabase\.co .* Nothing was changed/,
    );
  });
});
