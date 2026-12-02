import "server-only";
import {
  WEEK_SUMMARY_INSTRUCTIONS,
  WEEK_SUMMARY_REPAIR_INSTRUCTIONS,
  WEEK_SUMMARY_REPAIR_SCHEMA,
  WEEK_SUMMARY_SCHEMA,
} from "@/server/trends/prompt";
import type { WeekSummaryRepair } from "@/server/trends/repair";
import type {
  ApprovedCardRef,
  WeekSummaryFacts,
} from "@/server/trends/request";

/**
 * The AI model adapter (OD-43; started in task 5.3, extended by task 4.10 for card matching).
 *
 * The only file that talks to an AI provider and the only file that reads OPENAI_API_KEY. To
 * switch provider (the OD-43 backup is Claude Haiku 5.5, not built), change this file only.
 *
 * - One method for now: `summarizeWeek(facts, approvedCards, options)` for the Trends screen
 *   (task 5.3). With `options.repair`, it is the one repair call (design step 6): the same input
 *   plus `repair`, the repair instructions and the smaller repair schema. `options.timeoutMs`
 *   is the time left of the shared AI_TIMEOUT_MS budget. Task 4.10 adds card matching here.
 * - OpenAI Responses API with `store: false`, low reasoning effort, a strict JSON schema, a timeout
 *   (AI_TIMEOUT_MS, default 8000 ms) and the model from AI_MODEL_ID (default `gpt-6-luna`).
 * - The result is the parsed JSON or a short failure code. It is not checked here: the caller
 *   runs its own validator (for the week summary, `validateTrendOutput`). An unusable answer has
 *   its own code, so a live run explains itself: `incomplete_max_tokens` (cut off at
 *   MAX_OUTPUT_TOKENS), `incomplete_other`, `refusal`, `no_text` or `bad_json`.
 * - The result also carries the response's token counts (input, output, reasoning) when the
 *   response had them, on success and on failure. Numbers only.
 * - Nothing here logs. Facts, prompts and outputs never reach a log (S-8); the caller logs only
 *   the failure code.
 *
 * Callers decide whether AI may run at all (the circle's opt-in and the feature flag). Without a
 * key, `guidanceModelFromEnv()` returns null and no request can be made.
 */
export type ModelFailureCode =
  | "timeout"
  | "network"
  | "incomplete_max_tokens"
  | "incomplete_other"
  // wording-ok: a log code for the API's refusal answer type, never shown to anyone.
  | "refusal"
  | "no_text"
  | "bad_json"
  | `http_${number}`;
/** Token counts from the response's `usage`; null when the response did not give one. */
export type ModelUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
  reasoningTokens: number | null;
};
export type WeekSummaryResult = (
  { ok: true; output: unknown } | { ok: false; code: ModelFailureCode }
) & { usage?: ModelUsage };

export type SummarizeWeekOptions = {
  /** The failed parts for the one repair call; nothing else is added to the input. */
  repair?: WeekSummaryRepair;
  /** This call's timeout, when it must fit in what is left of the budget. */
  timeoutMs?: number;
};

export interface GuidanceModel {
  readonly provider: "openai";
  readonly modelId: string;
  /** AI_TIMEOUT_MS: the budget for the first call and the repair call together. */
  readonly timeoutMs: number;
  summarizeWeek(
    facts: WeekSummaryFacts,
    approvedCards: ApprovedCardRef[],
    options?: SummarizeWeekOptions,
  ): Promise<WeekSummaryResult>;
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
/** OD-43. */
export const DEFAULT_MODEL_ID = "gpt-6-luna";
export const DEFAULT_TIMEOUT_MS = 8000;
/**
 * Reasoning tokens count against this cap. At 1500 the live answers of 2026-12-02 (with
 * inferences, claims and entry ids) were cut off and failed; 6000 leaves room for low reasoning
 * plus the full JSON answer.
 */
export const MAX_OUTPUT_TOKENS = 6000;
/**
 * The model's default is "medium". The first live call (2026-12-02) timed out at 8 s with it, and
 * reasoning tokens count against MAX_OUTPUT_TOKENS. The design asks for reasoning as low as the
 * task allows; "low" keeps some room for the wording rules.
 */
export const REASONING_EFFORT = "low";

const count = (v: unknown): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null;
/** The response's token counts, or undefined when it has none. Numbers only. */
function usageOf(body: unknown): ModelUsage | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const u = (body as { usage?: unknown }).usage;
  if (typeof u !== "object" || u === null) return undefined;
  const usage = u as {
    input_tokens?: unknown;
    output_tokens?: unknown;
    output_tokens_details?: { reasoning_tokens?: unknown } | null;
  };
  const out: ModelUsage = {
    inputTokens: count(usage.input_tokens),
    outputTokens: count(usage.output_tokens),
    reasoningTokens: count(usage.output_tokens_details?.reasoning_tokens),
  };
  return Object.values(out).some((v) => v !== null) ? out : undefined;
}

/** The text of the first output message, or the code that says why there is none. */
function outputText(
  body: unknown,
): { text: string } | { code: ModelFailureCode } {
  if (typeof body !== "object" || body === null) return { code: "bad_json" };
  const b = body as {
    status?: unknown;
    incomplete_details?: { reason?: unknown } | null;
    output?: unknown;
  };
  if (b.status !== undefined && b.status !== "completed")
    return {
      code:
        b.status === "incomplete" &&
        b.incomplete_details?.reason === "max_output_tokens"
          ? "incomplete_max_tokens"
          : "incomplete_other",
    };
  if (!Array.isArray(b.output)) return { code: "no_text" };
  for (const item of b.output) {
    if (typeof item !== "object" || item === null) continue;
    const it = item as { type?: unknown; content?: unknown };
    if (it.type !== "message" || !Array.isArray(it.content)) continue;
    for (const part of it.content) {
      const p = part as { type?: unknown; text?: unknown };
      // wording-ok: the API's content type name, never shown to anyone.
      if (p?.type === "refusal") return { code: "refusal" };
      if (p?.type === "output_text" && typeof p.text === "string")
        return { text: p.text };
    }
  }
  return { code: "no_text" };
}

export function openAiModel(options: {
  apiKey: string;
  modelId?: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}): GuidanceModel {
  const modelId = options.modelId || DEFAULT_MODEL_ID;
  const timeoutMs =
    options.timeoutMs && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_TIMEOUT_MS;
  // Every request goes to OPENAI_RESPONSES_URL; the guidance guard allows no other address here.
  const send: FetchLike = options.fetchImpl ?? fetch;
  return {
    provider: "openai",
    modelId,
    timeoutMs,
    async summarizeWeek(facts, approvedCards, call = {}) {
      const repair = call.repair;
      const limit =
        call.timeoutMs !== undefined && call.timeoutMs > 0
          ? Math.min(call.timeoutMs, timeoutMs)
          : timeoutMs;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), limit);
      try {
        const res = await send(OPENAI_RESPONSES_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${options.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: modelId,
            store: false,
            instructions: repair
              ? WEEK_SUMMARY_REPAIR_INSTRUCTIONS
              : WEEK_SUMMARY_INSTRUCTIONS,
            input: JSON.stringify(
              repair
                ? { ...facts, approved_cards: approvedCards, repair }
                : { ...facts, approved_cards: approvedCards },
            ),
            max_output_tokens: MAX_OUTPUT_TOKENS,
            reasoning: { effort: REASONING_EFFORT },
            text: {
              format: {
                type: "json_schema",
                name: repair ? "week_summary_repair" : "week_summary",
                strict: true,
                schema: repair
                  ? WEEK_SUMMARY_REPAIR_SCHEMA
                  : WEEK_SUMMARY_SCHEMA,
              },
            },
          }),
          signal: controller.signal,
        });
        if (!res.ok) return { ok: false, code: `http_${res.status}` };
        let body: unknown;
        try {
          body = await res.json();
        } catch {
          return { ok: false, code: "bad_json" };
        }
        const usage = usageOf(body);
        const read = outputText(body);
        if ("code" in read) return { ok: false, code: read.code, usage };
        try {
          return { ok: true, output: JSON.parse(read.text) as unknown, usage };
        } catch {
          return { ok: false, code: "bad_json", usage };
        }
      } catch {
        return {
          ok: false,
          code: controller.signal.aborted ? "timeout" : "network",
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** The configured model, or null when no key is set (then no request can leave the app). */
export function guidanceModelFromEnv(
  env: Record<string, string | undefined> = process.env,
  fetchImpl?: FetchLike,
): GuidanceModel | null {
  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  const timeout = Number(env.AI_TIMEOUT_MS);
  return openAiModel({
    apiKey,
    modelId: env.AI_MODEL_ID?.trim() || DEFAULT_MODEL_ID,
    timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : undefined,
    fetchImpl,
  });
}
