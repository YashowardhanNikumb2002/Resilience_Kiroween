import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildResponse,
  evaluateRedFlags,
  matchScenario,
  type Card,
  type ContextField,
  type GuidanceResponse,
  type RedFlagRule,
  type Signals,
} from "./engine";

/**
 * The guidance service (task 4.3; design "Guidance request flow"). Everything is read with the
 * caregiver's own client, so row-level security decides what comes back: only approved library
 * entries, and only profile fields this person may read. Every response is recorded through
 * record_guidance_request(), which checks the same rules again (R7.12, property H).
 *
 * Reads only the approved library, profile fields and the guidance log, and calls only the
 * functions listed in scripts/lib/guidance-sources-guard.mjs. No network call, no model.
 */

export type GuidanceInput = {
  circleId: string;
  /**
   * "moment" is Log a moment (task 3.3): a tapped tag, a few typed words, or both. It is recorded
   * as free text when there are words, otherwise as a card pick, so the provenance row keeps the
   * same two input modes.
   */
  mode: "free_text" | "scenario_card" | "moment";
  text?: string;
  scenarioKey?: Card["scenario_key"];
  /** The tapped moment button (a behavior tag key), for mode "moment". */
  tagKey?: string;
  /** "Yes" to the danger question (`dangerQuestion`) in Log a moment (R14.6). */
  safetyYes?: boolean;
};
/** The words the rules and the matcher read: typed text only, never a tag. */
const typedText = (input: GuidanceInput) =>
  input.mode === "free_text" || input.mode === "moment"
    ? (input.text ?? "")
    : "";
/** The input mode stored on the provenance row (the database knows two). */
const recordedMode = (input: GuidanceInput, text: string) =>
  input.mode === "moment"
    ? text.trim()
      ? "free_text"
      : "scenario_card"
    : input.mode;
export type GuidanceResult =
  | { ok: true; requestId: string; response: GuidanceResponse }
  | {
      ok: false;
      reason: "not_allowed" | "unavailable";
      response: GuidanceResponse;
    };

type Db = SupabaseClient;

async function loadCards(db: Db): Promise<Card[]> {
  const { data: cards, error } = await db
    .from("scenario_cards")
    .select(
      "id, slug, scenario_key, title, plain_explanation, uncertainty_statement, seek_help_text, match_keywords, match_tags, priority",
    );
  if (error) throw error;
  const { data: options, error: e2 } = await db
    .from("scenario_card_options")
    .select(
      "id, card_id, position, option_text, preference_template, source_id",
    );
  if (e2) throw e2;
  const { data: sources, error: e3 } = await db
    .from("knowledge_sources")
    .select("id, title, publisher, url_or_citation, published_or_reviewed_on");
  if (e3) throw e3;
  const byId = new Map((sources ?? []).map((s) => [s.id as string, s]));
  return (cards ?? []).map((c) => ({
    ...(c as Omit<Card, "options">),
    // An option whose source is not readable (not approved) is never shown.
    options: (options ?? [])
      .filter((o) => o.card_id === c.id && byId.has(o.source_id as string))
      .map((o) => ({
        id: o.id as string,
        position: o.position as number,
        option_text: o.option_text as string,
        preference_template: (o.preference_template as string | null) ?? null,
        source: byId.get(
          o.source_id as string,
        ) as Card["options"][number]["source"],
      })),
  }));
}

/** The response when nothing can be checked: safety information with the urgent notice first. */
export function failClosedResponse(): GuidanceResponse {
  return buildResponse({
    card: null,
    fallback: null,
    redFlags: { matched: [], builtIn: [], failed: true },
    consentPersonalized: false,
    fields: [],
    preferredName: null,
  });
}
/**
 * Runs one guidance request for the signed-in caregiver. If the library or the signals cannot be
 * read, the caller still gets the "no approved match" safety response with the urgent notice
 * first (fail closed), marked unavailable.
 */
export async function runGuidance(
  db: Db,
  input: GuidanceInput,
  now = () => Date.now(),
): Promise<GuidanceResult> {
  const started = now();
  const text = typedText(input);
  let response: GuidanceResponse;
  try {
    const [cards, rulesRes, signalsRes, consentRes] = await Promise.all([
      loadCards(db),
      db
        .from("red_flag_rules")
        .select("id, slug, category, kind, pattern_or_params"),
      db.rpc("guidance_record_signals", { p_circle_id: input.circleId }),
      db.rpc("guidance_consent", { p_circle_id: input.circleId }),
    ]);
    if (
      signalsRes.error?.code === "42501" ||
      consentRes.error?.code === "42501"
    )
      return {
        ok: false,
        reason: "not_allowed",
        response: buildResponse({
          card: null,
          fallback: null,
          redFlags: { matched: [], builtIn: [], failed: true },
          consentPersonalized: false,
          fields: [],
          preferredName: null,
        }),
      };
    if (rulesRes.error || signalsRes.error || consentRes.error)
      throw new Error("guidance data unavailable");
    const consent = (
      consentRes.data as { personalized_guidance: boolean }[] | null
    )?.[0];
    const personalized = consent?.personalized_guidance === true;
    let fields: ContextField[] = [];
    let preferredName: string | null = null;
    if (personalized) {
      const { data, error } = await db
        .from("profile_fields")
        .select("id, field_key, value_text, updated_by")
        .eq("circle_id", input.circleId)
        .eq("review_status", "confirmed")
        .eq("usable_for_guidance", true);
      if (error) throw error;
      fields = (data ?? []).map((f) => ({
        id: f.id as string,
        field_key: f.field_key as string,
        value_text: f.value_text as string,
        recorded_by: f.updated_by as string,
      }));
      const person = await db
        .from("person_profiles")
        .select("preferred_name")
        .eq("circle_id", input.circleId)
        .maybeSingle();
      preferredName =
        (person.data?.preferred_name as string | undefined) ?? null;
    }
    // A missing or malformed signals result fails closed inside evaluateRedFlags (review on #63).
    const raw = signalsRes.data as Record<string, unknown> | null;
    const signals = (
      raw && typeof raw === "object"
        ? { ...raw, safety_yes: input.safetyYes === true }
        : null
    ) as Signals | null;
    const redFlags = evaluateRedFlags(
      text,
      signals,
      (rulesRes.data ?? null) as RedFlagRule[] | null,
    );
    response = buildResponse({
      card: matchScenario(
        {
          text,
          scenarioKey:
            input.mode === "scenario_card" ? input.scenarioKey : undefined,
          tagKey: input.mode === "moment" ? input.tagKey : undefined,
        },
        cards,
      ),
      fallback: cards.find((c) => c.scenario_key === "general_safety") ?? null,
      redFlags,
      consentPersonalized: personalized,
      fields,
      preferredName,
    });
  } catch {
    // Fail closed: safety information and the urgent notice, nothing from the library. The
    // response is still recorded if the database takes it (review on #63), best effort.
    const failed = buildResponse({
      card: null,
      fallback: null,
      redFlags: { matched: [], builtIn: [], failed: true },
      consentPersonalized: false,
      fields: [],
      preferredName: null,
    });
    try {
      await record(db, input, text, failed, started, now);
    } catch {
      // Best effort: the database may be the thing that failed.
    }
    return { ok: false, reason: "unavailable", response: failed };
  }
  const { data: requestId, error } = await record(
    db,
    input,
    text,
    response,
    started,
    now,
  );
  if (error)
    return {
      ok: false,
      reason: error.code === "42501" ? "not_allowed" : "unavailable",
      response,
    };
  return { ok: true, requestId: requestId as string, response };
}

/**
 * Records a response that was shown without running the service, for the route's last-resort
 * catch (review on #63), so even that path leaves a provenance row (property H). Best effort.
 */
export async function recordShown(
  db: Db,
  input: GuidanceInput,
  response: GuidanceResponse,
): Promise<void> {
  const text = typedText(input);
  const now = () => Date.now();
  try {
    await record(db, input, text, response, now(), now);
  } catch {
    // The database may be what failed.
  }
}
/** Writes the provenance row through record_guidance_request() (R7.12, property H). */
function record(
  db: Db,
  input: GuidanceInput,
  text: string,
  response: GuidanceResponse,
  started: number,
  now: () => number,
) {
  return db.rpc("record_guidance_request", {
    p_circle_id: input.circleId,
    p_input_mode: recordedMode(input, text),
    p_response_mode: response.responseMode,
    p_output_snapshot: {
      items: response.items,
      escalation_first: response.escalationFirst,
      red_flag_check_failed: response.redFlagCheckFailed,
      built_in_flags: response.builtInFlags,
    },
    p_uncertainty_statement: response.uncertaintyStatement,
    p_disclaimer_version: response.disclaimerVersion,
    p_question_text: recordedMode(input, text) === "free_text" ? text : null,
    p_matched_card_id: response.matchedCardId,
    p_red_flag_rule_ids: response.redFlagRuleIds,
    p_source_ids: response.sourceIds,
    p_context_refs: response.contextRefs,
    p_latency_ms: Math.max(0, Math.round(now() - started)),
  });
}
