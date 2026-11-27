/**
 * Property 12 (short name L): no patient identifiers in logs (P-4, E-8). Task 1.9.
 *
 * For any text a caller might pass, in any field or as the event name, the log line contains it
 * only if the field's own rule accepts it, and free text never gets through. fast-check generates
 * the inputs; a distinctive token in every generated note makes a leak easy to see.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  buildLogLine,
  ERROR_CODES,
  FIELD_RULES,
  LOG_EVENTS,
  LOG_ROUTES,
  REDACTED,
} from "./safe-log";
import { reportError } from "./report-error";

const TOKEN = "ZQXSENTINEL";
const FIELD_NAMES = Object.keys(FIELD_RULES) as (keyof typeof FIELD_RULES)[];

// A note with the token somewhere inside. Free-form text alone almost never looks like a path or
// a code, and the first version of this test missed a planted path-pattern fault for that reason.
// So the note also comes in the shapes the field rules check: a path, a code, an event name, a
// reference, and text with no spaces.
const freeText = fc
  .tuple(
    fc.string({ maxLength: 40 }),
    fc.constantFrom(
      TOKEN,
      TOKEN.toLowerCase(),
      `/${TOKEN}/`,
      `${TOKEN}_X`,
      `-${TOKEN}-`,
    ),
    fc.string({ unit: "grapheme", maxLength: 40 }),
  )
  .map(([a, t, b]) => `${a}${t}${b}`);
const note = fc.oneof(
  freeText,
  fc.stringMatching(
    /^\/[a-z0-9_\-/[\]]{0,20}zqxsentinel[a-z0-9_\-/[\]]{0,20}$/,
  ), // path
  fc.stringMatching(/^\/api\/[A-Za-z]{1,10}_ZQXSENTINEL(_[a-z]{1,8}){0,3}$/), // path
  fc.stringMatching(/^[A-Z0-9_]{0,10}ZQXSENTINEL[A-Z0-9_]{0,10}$/), // code
  fc.stringMatching(/^[a-z0-9_.]{0,10}zqxsentinel[a-z0-9_.]{0,10}$/), // event
  fc.stringMatching(/^RES-ZQX[A-Z0-9]{0,8}$/).map((r) => r + "SENTINEL"), // reference-like
  fc.stringMatching(/^[^\s]{0,10}ZQXSENTINEL[^\s]{0,10}$/), // no spaces
);

// Anything at all a caller might pass as a field value.
const anyValue = fc.oneof(
  note,
  fc.string(),
  fc.integer(),
  fc.double(),
  fc.boolean(),
  fc.constant(null),
  fc.array(note, { maxLength: 3 }),
  fc.dictionary(fc.string({ maxLength: 8 }), note, { maxKeys: 3 }),
);

// Field names: the real ones plus anything else (message, detail, stack, email...).
const fieldName = fc.oneof(
  fc.constantFrom(...FIELD_NAMES),
  fc.string({ minLength: 1, maxLength: 12 }),
);

const leaks = (line: string) => line.toUpperCase().includes(TOKEN);

describe("Property 12 (L): no patient text reaches the log (P-4)", () => {
  it("for any fields and any event name, no generated note appears in the line", () => {
    fc.assert(
      fc.property(
        fc.oneof(note, fc.constantFrom(...LOG_EVENTS)),
        fc.dictionary(fieldName, anyValue, { maxKeys: 12 }),
        (event, fields) => {
          const line = buildLogLine("error", event as never, fields as never);
          expect(leaks(line)).toBe(false);
        },
      ),
      { numRuns: 2000 },
    );
  });

  it("every value in the line passed its field's rule; anything else is redacted or dropped", () => {
    fc.assert(
      fc.property(
        fc.dictionary(fieldName, anyValue, { maxKeys: 12 }),
        (fields) => {
          const out = JSON.parse(
            buildLogLine("info", "request_done", fields as never),
          );
          for (const [key, value] of Object.entries(out)) {
            if (key === "time" || key === "level" || key === "event") continue;
            expect(FIELD_NAMES).toContain(key);
            if (value !== REDACTED) {
              expect(
                FIELD_RULES[key as keyof typeof FIELD_RULES](value),
                key,
              ).toBe(true);
            }
          }
          // Unknown field names never appear.
          expect(
            Object.keys(out).every((k) =>
              ["time", "level", "event", ...FIELD_NAMES].includes(k),
            ),
          ).toBe(true);
        },
      ),
      { numRuns: 2000 },
    );
  });

  it("valid values from the fixed lists always pass unchanged", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...LOG_ROUTES),
        fc.constantFrom(...ERROR_CODES),
        fc.uuid(),
        fc.integer({ min: 100, max: 599 }),
        (route, code, id, status) => {
          const out = JSON.parse(
            buildLogLine("info", "request_done", {
              route,
              code,
              circleId: id,
              status,
            }),
          );
          expect(out).toMatchObject({ route, code, circleId: id, status });
        },
      ),
    );
  });

  it("for any thrown value, reportError logs nothing from it (E-8)", () => {
    fc.assert(
      fc.property(note, anyValue, (message, extra) => {
        const chunks: string[] = [];
        const original = process.stderr.write.bind(process.stderr);
        process.stderr.write = ((c: string) => (
          chunks.push(String(c)),
          true
        )) as never;
        try {
          const error = Object.assign(new Error(message), {
            detail: extra,
            stack: message,
            hint: extra,
          });
          reportError(error, { route: "/api/health" });
          reportError(message);
          reportError({ message, extra });
        } finally {
          process.stderr.write = original;
        }
        expect(leaks(chunks.join(""))).toBe(false);
      }),
      { numRuns: 500 },
    );
  });
});
