/**
 * Task 4.6: POST /api/guidance writes no patient text to the server logs (P-4, NFR-9), on every
 * path: success, no match, red flag, not a member, service unavailable and bad input. The
 * caregiver's words and the response go only to the browser and the guidance log under RLS.
 *
 * The sign-in check and the guidance service are replaced with stand-ins, so this test needs no
 * database. supabase/rls/guidance-provenance.test.ts covers the same request against the real one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GuidanceResult } from "@/server/guidance/respond";
import { buildResponse } from "@/server/guidance/engine";

const auth = vi.hoisted(() => ({ ok: true as boolean }));
const service = vi.hoisted(() => ({
  result: null as unknown as GuidanceResult,
  calls: [] as unknown[],
  recorded: [] as unknown[],
  throws: false,
}));
vi.mock("@/server/auth", () => ({
  requireUser: async () =>
    auth.ok
      ? { ok: true, userId: "u", email: null, supabase: {} }
      : {
          ok: false,
          response: Response.json(
            { status: "error", code: "SESSION_EXPIRED" },
            { status: 401 },
          ),
        },
}));
vi.mock("@/server/guidance/respond", async (importOriginal) => ({
  failClosedResponse: (
    await importOriginal<typeof import("@/server/guidance/respond")>()
  ).failClosedResponse,
  recordShown: async (_db: unknown, input: unknown, response: unknown) => {
    service.recorded.push({ input, response });
  },
  runGuidance: async (_db: unknown, input: unknown) => {
    service.calls.push(input);
    if (service.throws) throw new Error(`boom ${SECRET}`);
    return service.result;
  },
}));
const { POST } = await import("./route");

// Fictional, but shaped like what a caregiver would type: a name, a place, a medicine, a fall.
const SECRET =
  "Margaret Okafor fell near the bath at 14 Elm Street and refused her donepezil";
const PIECES = [
  "Margaret",
  "Okafor",
  "Elm Street",
  "donepezil",
  "fell",
  "bath",
];
const CIRCLE = "11111111-2222-4333-8444-555555555555";
const safety = (failed = false) =>
  buildResponse({
    card: null,
    fallback: null,
    redFlags: {
      matched: [],
      builtIn: failed ? [] : ["Fall or injury"],
      failed,
    },
    consentPersonalized: false,
    fields: [],
    preferredName: null,
  });
const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/guidance", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

let written: string[] = [];
beforeEach(() => {
  written = [];
  auth.ok = true;
  service.calls = [];
  service.recorded = [];
  service.throws = false;
  for (const stream of [process.stdout, process.stderr])
    vi.spyOn(stream, "write").mockImplementation((chunk: unknown) => {
      written.push(String(chunk));
      return true;
    });
  // Vitest routes console output around process.stdout, so watch the console too.
  for (const method of ["log", "info", "warn", "error", "debug"] as const)
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      written.push(args.map(String).join(" "));
    });
});
afterEach(() => vi.restoreAllMocks());

const logs = () => written.join("");
function expectRequestLine() {
  const lines = written.filter((l) => {
    try {
      return (JSON.parse(l) as { event?: string }).event === "request_done";
    } catch {
      return false;
    }
  });
  expect(lines).toHaveLength(1);
}
function expectNoPatientText() {
  for (const piece of PIECES) expect(logs(), piece).not.toContain(piece);
  // Only fixed fields reach the log: one JSON line per request, nothing else.
  // The request line has exactly the fixed fields. Other writes (none expected) are still checked
  // for patient text above, but are not parsed (review on #71).
  for (const line of written) {
    let entry: Record<string, unknown>;
    try {
      entry = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (entry.event !== "request_done") continue;
    expect(Object.keys(entry).sort()).toEqual(
      ["code", "event", "latencyMs", "level", "route", "status", "time"].sort(),
    );
  }
}

describe("POST /api/guidance keeps patient text out of the server logs (P-4)", () => {
  const body = { circleId: CIRCLE, mode: "free_text", text: SECRET };
  it("success with a red flag: the response reaches the caller, the log holds only fixed fields", async () => {
    service.result = {
      ok: true,
      requestId: "00000000-0000-4000-8000-000000000001",
      response: safety(),
    };
    const res = await post(body);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = await res.json();
    expect(json.response.items[0].kind).toBe("escalation");
    expect(service.calls).toEqual([
      { circleId: CIRCLE, mode: "free_text", text: SECRET, safetyYes: false },
    ]);
    expect(written).toHaveLength(1);
    expectRequestLine();
    expectNoPatientText();
    expect(JSON.parse(written[0])).toMatchObject({
      route: "/api/guidance",
      status: 200,
      code: "OK",
    });
  });
  it("not a member: 404 with no library content, and nothing personal logged", async () => {
    service.result = {
      ok: false,
      reason: "not_allowed",
      response: safety(true),
    };
    const res = await post(body);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ status: "error", code: "NOT_FOUND" });
    expectNoPatientText();
  });
  it("unavailable: 503 with the safety response (urgent notice first), logged as an error without text", async () => {
    service.result = {
      ok: false,
      reason: "unavailable",
      response: safety(true),
    };
    const res = await post(body);
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.code).toBe("GUIDANCE_UNAVAILABLE");
    expect(json.response.items[0].kind).toBe("escalation");
    expect(
      json.response.items.some((i: { kind: string }) => i.kind === "option"),
    ).toBe(false);
    expect(JSON.parse(written[0])).toMatchObject({
      level: "error",
      status: 503,
    });
    expectNoPatientText();
  });
  it("bad input is refused before the service runs, and the input is not echoed or logged", async () => {
    for (const bad of [
      `{"circleId": "${CIRCLE}", "text": "${SECRET}"`, // not JSON
      { circleId: "Margaret", mode: "free_text", text: SECRET },
      { circleId: CIRCLE, mode: "free_text", text: SECRET.repeat(30) },
      { circleId: CIRCLE, mode: "diagnose", text: SECRET },
    ]) {
      written = [];
      const res = await post(bad);
      expect(res.status).toBe(422);
      const text = await res.text();
      for (const piece of PIECES) expect(text).not.toContain(piece);
      expectNoPatientText();
    }
    expect(service.calls).toEqual([]);
  });
  it("if the service throws, the caller still gets the urgent notice, and the error text is not logged", async () => {
    service.throws = true;
    const res = await post(body);
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.code).toBe("GUIDANCE_UNAVAILABLE");
    expect(json.response.items[0].kind).toBe("escalation");
    // The safety response is still recorded (review on #63).
    expect(service.recorded).toHaveLength(1);
    const recorded = service.recorded[0] as {
      response: { items: { kind: string }[] };
    };
    expect(recorded.response.items[0].kind).toBe("escalation");
    expectRequestLine();
    expectNoPatientText();
  });
  it("a body that is not JSON, or too large, is refused before it is parsed", async () => {
    const plain = await POST(
      new Request("http://localhost/api/guidance", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify(body),
      }),
    );
    expect(plain.status).toBe(422);
    const big = await post({ ...body, extra: "x".repeat(20_000) });
    expect(big.status).toBe(422);
    // Streamed with no content-length (chunked) and no end: the read stops at 16 KB. Reading
    // the whole body first would never finish.
    const chunk = new TextEncoder().encode("x".repeat(4096));
    const stream = new ReadableStream<Uint8Array>({
      pull(c) {
        c.enqueue(chunk);
      },
    });
    const chunked = await POST(
      new Request("http://localhost/api/guidance", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: stream,
        duplex: "half",
      } as RequestInit),
    );
    expect(chunked.status).toBe(422);
    // Bytes, not characters: 6,000 three-byte characters in a field the parser ignores is 18 KB.
    const wide = await post({ ...body, note: "☃".repeat(6000) });
    expect(wide.status).toBe(422);
    expect(service.calls).toEqual([]);
    expectNoPatientText();
  });
  it("signed out: refused before the body is read, nothing logged", async () => {
    auth.ok = false;
    const res = await post(body);
    expect(res.status).toBe(401);
    expect(service.calls).toEqual([]);
    expect(logs()).toBe("");
  });
});
