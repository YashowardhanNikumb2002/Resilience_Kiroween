/**
 * The guidance response as the screen receives it from POST /api/guidance (task 4.4). This is the
 * shape of `GuidanceResponse` in src/server/guidance/engine.ts, copied because Client Components
 * do not import from src/server. Keep the two in step.
 */
export type GuidanceSource = {
  id: string;
  title: string;
  publisher: string;
  url_or_citation: string;
  published_or_reviewed_on: string | null;
};
export type GuidanceItem =
  | { kind: "escalation"; lines: [string, string] }
  | { kind: "title"; text: string }
  | { kind: "no_match"; text: string }
  | { kind: "explanation"; text: string }
  | {
      kind: "option";
      label: "Suggestion";
      optionId: string;
      position: number;
      text: string;
      source: GuidanceSource;
      personal?: { text: string; label: "Recorded"; fieldIds: string[] };
    }
  | { kind: "general_only"; text: string }
  | { kind: "uncertainty"; text: string }
  | { kind: "seek_help"; text: string }
  | { kind: "disclaimer"; text: string };
export type GuidanceAnswer = {
  items: GuidanceItem[];
  responseMode: "card" | "no_match";
  escalationFirst: boolean;
  contextRefs: { table: "profile_fields"; id: string; field: string }[];
};
/** A scenario card the caregiver can pick (approved cards only, read under row-level security). */
export type PickCard = {
  scenarioKey: "outing_conflict" | "declined_task";
  title: string;
};
