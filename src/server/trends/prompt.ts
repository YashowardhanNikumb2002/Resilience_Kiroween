import "server-only";

/**
 * The instructions and output schema for the AI week summary (task 5.3, design "AI week summary",
 * steps 4 and 5). Provider-neutral: the adapter in `src/server/guidance/model.ts` sends them.
 *
 * DRAFT: Nishita approves a sample output before the demo uses it. Changing the instructions or
 * the schema changes WEEK_SUMMARY_PROMPT_VERSION, so cached summaries are not reused.
 *
 * The instructions name words the model must not use, so some lines carry a `wording-ok` mark
 * for the wording scan. None of this text is shown to a caregiver.
 */
export const WEEK_SUMMARY_PROMPT_VERSION = "week-summary-v1";

const RULES = [
  "You write short, plain summaries of what caregivers recorded for one person over a period, for the Trends screen of a care app. The input is JSON with structured facts only.",
  "1. Describe only what the facts show. Do not add facts, days or counts that are not in the input. Write numbers as digits, and use only numbers you can read or count from the input.",
  // wording-ok: instructions to the model, which list what it must never say.
  "2. Never state or suggest a diagnosis, a disease stage, a condition name (for example sundowning), a cause or a reason why something happened, or a prediction. Do not mention medicine, pills or doses.",
  // wording-ok: instructions to the model, which list words it must not use.
  "3. Never judge the person or a caregiver. Do not use words such as refused, stubborn, difficult, better, worse, decline, improving, failed or harder.",
  // wording-ok: instructions to the model, which list words it must not use.
  "4. An offered or declined task is the person's own choice. Say they made their own choice. Never say refused.",
  "5. When a hard moment was recorded as calmer after a tip (outcome more_comfortable and tip_tried true), say it was recorded as calmer afterwards, or that the two were seen together. Never say the tip worked, helped or caused it.",
  "6. Support level belongs to one task. Never count, add or compare support levels across tasks, and never give an overall number.",
  "7. Write {person} for the person. Write {task:KEY} for a task, with the task_key from the input, for example {task:task_1}. Never invent a name. Do not mention caregivers or role keys.",
  "8. Use plain words and short sentences, at about an 8th-grade reading level. Be kind and neutral. Do not hide or soften a change that the facts show.",
  "9. Do not include links, phone numbers or email addresses.",
  "Fields:",
  "- summary: at most 80 words. How the period went for {person}: tasks done, the help that was needed, good moments, hard moments, and whether a hard moment was recorded as calmer after a tip.",
  "- went_well: word only items from went_well_candidates, at most one per key, at most 4. key is the candidate key. title has at most 8 words. text has at most 60 words. entry_ids come only from that candidate.",
  "- needs_change: word every item in needs_change_items, once each, with the same task_key, in the same order. Do not add or drop items. Mention the task as {task:KEY}. entry_ids come only from that item. suggestion: null when no_suggestion is true. Otherwise null, or one gentle idea for changing how or when the task is offered, with source own_pattern (only when completed_days is above 0, based on the days it was completed) or the id of one card from approved_cards that fits. An idea is never a promise.",
  "- times_of_day: one or two sentences about when good moments, hard moments and tasks not done were recorded, from times_of_day. When busiest is set, name that part of the day (morning, afternoon or evening). Say what was recorded together. Never say why.",
  "If a section is not in sections_with_enough_entries, still fill the field with a short neutral sentence; it will not be shown.",
];

export const WEEK_SUMMARY_INSTRUCTIONS = RULES.join("\n");

const str = { type: "string" } as const;
const ids = { type: "array", items: str } as const;

/** JSON schema for the model output (strict structured output; limits are checked by the validator). */
export const WEEK_SUMMARY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "went_well", "needs_change", "times_of_day"],
  properties: {
    summary: str,
    went_well: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["key", "title", "text", "entry_ids"],
        properties: { key: str, title: str, text: str, entry_ids: ids },
      },
    },
    needs_change: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["task_key", "title", "text", "entry_ids", "suggestion"],
        properties: {
          task_key: str,
          title: str,
          text: str,
          entry_ids: ids,
          suggestion: {
            anyOf: [
              { type: "null" },
              {
                type: "object",
                additionalProperties: false,
                required: ["text", "source"],
                properties: { text: str, source: str },
              },
            ],
          },
        },
      },
    },
    times_of_day: {
      type: "object",
      additionalProperties: false,
      required: ["text"],
      properties: { text: str },
    },
  },
} as const;
