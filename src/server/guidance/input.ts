import "server-only";
import { BEHAVIOR_TAGS } from "@/content/standard-texts";
import type { GuidanceInput } from "./respond";

/** Checks the body of POST /api/guidance (task 4.3). Returns null for anything not allowed. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCENARIOS = ["outing_conflict", "declined_task"] as const;
const TAG_KEYS: readonly string[] = Object.keys(BEHAVIOR_TAGS);

export function parseGuidanceInput(body: unknown): GuidanceInput | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.circleId !== "string" || !UUID.test(b.circleId)) return null;
  if (b.safetyYes !== undefined && typeof b.safetyYes !== "boolean")
    return null;
  if (b.mode === "free_text") {
    const text = typeof b.text === "string" ? b.text.trim() : "";
    if (text.length < 1 || text.length > 2000) return null;
    return {
      circleId: b.circleId,
      mode: "free_text",
      text,
      safetyYes: b.safetyYes === true,
    };
  }
  // Log a moment (task 3.3): a tapped tag, a few words, or both. The tag must be on the list.
  if (b.mode === "moment") {
    const tagKey =
      typeof b.tagKey === "string" && TAG_KEYS.includes(b.tagKey)
        ? b.tagKey
        : undefined;
    if (b.tagKey !== undefined && b.tagKey !== null && !tagKey) return null;
    if (b.text !== undefined && b.text !== null && typeof b.text !== "string")
      return null;
    const text = typeof b.text === "string" ? b.text.trim() : "";
    if (text.length > 2000) return null;
    if (!tagKey && text.length === 0) return null;
    return {
      circleId: b.circleId,
      mode: "moment",
      ...(text ? { text } : {}),
      ...(tagKey ? { tagKey } : {}),
      safetyYes: b.safetyYes === true,
    };
  }
  if (b.mode === "scenario_card") {
    if (!(SCENARIOS as readonly unknown[]).includes(b.scenarioKey)) return null;
    return {
      circleId: b.circleId,
      mode: "scenario_card",
      scenarioKey: b.scenarioKey as GuidanceInput["scenarioKey"],
      safetyYes: b.safetyYes === true,
    };
  }
  return null;
}
