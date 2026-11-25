import { describe, expect, it } from "vitest";
import { buildLogLine, safeLog } from "./safe-log";
import { newReference, reportError } from "./report-error";

// design.md, Correctness Properties, Property 12 (short name Property L): no patient identifiers
// in logs. Each sentinel carries the distinctive token ZQXSENTINEL, so a leak cannot be missed and
// a future field name cannot cause a false alarm.
const TOKEN = "ZQXSENTINEL";
const NOTE = `Margaret ${TOKEN} refused her bath and said her daughter stole the blue ring`;
// Space-free variants that look like a route, a code, an event or an id (review on PR #9).
const SPACE_FREE = [
  `/api/Margaret_${TOKEN}_refused_bath`,
  `/people/margaret-${TOKEN.toLowerCase()}-bath-ring`,
  `MARGARET_${TOKEN}`,
  `margaret_${TOKEN.toLowerCase()}_bath`,
];
const leaks = (line: string) => line.toUpperCase().includes(TOKEN);

const FIELDS = [
  "route",
  "code",
  "requestId",
  "userId",
  "circleId",
  "recordId",
  "errorRef",
  "status",
  "latencyMs",
  "note",
  "message",
  "detail",
  "stack",
];

describe("Property 12 (L): safe logger keeps patient text out of logs (P-4)", () => {
  it("keeps allow-listed fields with valid values", () => {
    const line = JSON.parse(
      buildLogLine("info", "request_done", {
        route: "/api/health",
        code: "OK",
        status: 200,
        latencyMs: 42,
        circleId: "123e4567-e89b-42d3-a456-426614174000",
      }),
    );
    expect(line).toMatchObject({
      event: "request_done",
      route: "/api/health",
      code: "OK",
      status: 200,
      latencyMs: 42,
    });
  });

  it("finds none of a note's text, in any field, with or without spaces", () => {
    for (const value of [NOTE, ...SPACE_FREE]) {
      const fields = Object.fromEntries(FIELDS.map((f) => [f, value]));
      const line = buildLogLine("error", "request_done", fields as never);
      expect(leaks(line), `leaked: ${value}`).toBe(false);
      expect(line.toLowerCase()).not.toContain("margaret");
    }
  });

  it("redacts a real pathname passed as the route", () => {
    const line = JSON.parse(
      buildLogLine("info", "request_done", { route: SPACE_FREE[1] } as never),
    );
    expect(line.route).toBe("[redacted]");
  });

  it("redacts a note or a space-free name passed as the event", () => {
    for (const value of [NOTE, ...SPACE_FREE]) {
      expect(leaks(buildLogLine("info", value as never))).toBe(false);
    }
  });

  it("drops fields that are not on the list", () => {
    const line = JSON.parse(
      buildLogLine("info", "request_done", { email: "a@b.c" } as never),
    );
    expect(Object.keys(line).sort()).toEqual(["event", "level", "time"]);
  });

  it("writes one JSON line to standard output", () => {
    const chunks: string[] = [];
    const original = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((c: string) => (
      chunks.push(String(c)),
      true
    )) as never;
    try {
      safeLog("health_check", { status: 200 });
    } finally {
      process.stdout.write = original;
    }
    expect(chunks).toHaveLength(1);
    expect(chunks[0].endsWith("\n")).toBe(true);
    expect(() => JSON.parse(chunks[0])).not.toThrow();
  });
});

describe("Property 12 (L): unexpected errors show a reference, not the error (E-8, P-4)", () => {
  it("returns a reference and logs nothing from the error or a caller's bad code", () => {
    const chunks: string[] = [];
    const original = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((c: string) => (
      chunks.push(String(c)),
      true
    )) as never;
    let ref: string;
    try {
      const error = Object.assign(new Error(NOTE), {
        detail: NOTE,
        stack: NOTE,
      });
      ref = reportError(error, {
        route: "/api/health",
        code: SPACE_FREE[2] as never,
      });
    } finally {
      process.stderr.write = original;
    }
    expect(ref).toMatch(/^RES-[A-Z0-9]{8}$/);
    const out = chunks.join("");
    expect(out).toContain(ref);
    expect(leaks(out)).toBe(false);
    expect(JSON.parse(out).code).toBe("[redacted]");
  });

  it("makes different references", () => {
    expect(newReference()).not.toBe(newReference());
  });
});
