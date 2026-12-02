import "server-only";
import {
  WEEK_SUMMARY_INSTRUCTIONS,
  WEEK_SUMMARY_SCHEMA,
} from "@/server/trends/prompt";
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
 * - One method for now: `summarizeWeek(facts, approvedCards)` for the Trends screen (task 5.3).
 *   Task 4.10 adds card matching here.
 * - OpenAI Responses API with `store: false`, low reasoning effort, a strict JSON schema, a timeout
 *   (AI_TIMEOUT_MS, default 8000 ms) and the model from AI_MODEL_ID (default `gpt-6-luna`).
 * - The result is the parsed JSON or a short failure code. It is not checked here: the caller
 *   runs its own validator (for the week summary, `validateTrendOutput`).
 * - Nothing here logs. Facts, prompts and outputs never reach a log (S-8); the caller logs only
 *   the failure code.
 *
 * Callers decide whether AI may run at all (the circle's opt-in and the feature flag). Without a
 * key, `guidanceModelFromEnv()` returns null and no request can be made.
 */
export type ModelFailureCode =
  "timeout" | "network" | "invalid_output" | `http_${number}`;
export type WeekSummaryResult =
  { ok: true; output: unknown } | { ok: false; code: ModelFailureCode };

export interface GuidanceModel {
  readonly provider: "openai";
  readonly modelId: string;
  summarizeWeek(
    facts: WeekSummaryFacts,
    approvedCards: ApprovedCardRef[],
  ): Promise<WeekSummaryResult>;
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
/** OD-43. */
export const DEFAULT_MODEL_ID = "gpt-6-luna";
export const DEFAULT_TIMEOUT_MS = 8000;
const MAX_OUTPUT_TOKENS = 1500;
/**
 * The model's default is "medium". The first live call (2026-12-02) timed out at 8 s with it, and
 * reasoning tokens count against MAX_OUTPUT_TOKENS. The design asks for reasoning as low as the
 * task allows; "low" keeps some room for the wording rules.
 */
export const REASONING_EFFORT = "low";

/** The text of the first output message, or null for a refusal, an incomplete answer or none. */
function outputText(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as {
    status?: unknown;
    output?: unknown;
  };
  if (b.status !== undefined && b.status !== "completed") return null;
  if (!Array.isArray(b.output)) return null;
  for (const item of b.output) {
    if (typeof item !== "object" || item === null) continue;
    const it = item as { type?: unknown; content?: unknown };
    if (it.type !== "message" || !Array.isArray(it.content)) continue;
    for (const part of it.content) {
      const p = part as { type?: unknown; text?: unknown };
      // wording-ok: the API's content type name, never shown to anyone.
      if (p?.type === "refusal") return null;
      if (p?.type === "output_text" && typeof p.text === "string")
        return p.text;
    }
  }
  return null;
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
    async summarizeWeek(facts, approvedCards) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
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
            instructions: WEEK_SUMMARY_INSTRUCTIONS,
            input: JSON.stringify({ ...facts, approved_cards: approvedCards }),
            max_output_tokens: MAX_OUTPUT_TOKENS,
            reasoning: { effort: REASONING_EFFORT },
            text: {
              format: {
                type: "json_schema",
                name: "week_summary",
                strict: true,
                schema: WEEK_SUMMARY_SCHEMA,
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
          return { ok: false, code: "invalid_output" };
        }
        const text = outputText(body);
        if (text === null) return { ok: false, code: "invalid_output" };
        try {
          return { ok: true, output: JSON.parse(text) as unknown };
        } catch {
          return { ok: false, code: "invalid_output" };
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
