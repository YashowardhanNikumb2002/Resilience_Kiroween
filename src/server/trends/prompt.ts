import "server-only";
import { LABELS } from "@/content/standard-texts";
import { CLAIM_SCHEMA } from "./claims";
import { INFERENCE_SECTIONS } from "./placement";
import { MOMENT_COLUMNS, TASK_DAY_COLUMNS } from "./request";

/**
 * The instructions and output schema for the AI week summary (task 5.3, design "AI week summary",
 * steps 4 and 5). Provider-neutral: the adapter in `src/server/guidance/model.ts` sends them.
 *
 * v6 (2026-12-02): the compact input (request.ts) is explained in an "Input format" line.
 * v7 (2026-12-02): "What went well" in groups, not lists (at most two task names in a sentence,
 * checked by the validator); "What might need a change" says what happened, when, and the
 * recorded "What got in the way" words, without counts such as "4 of 6"; the suggestion line no
 * longer says "offered" (a form word the validator rejects); at least one pattern for "What went
 * well" and one for "What might need a change" when the facts hold one, with example claims.
 *
 * DRAFT: Nishita approves a sample output before the demo uses it. Changing the instructions or
 * the schema changes WEEK_SUMMARY_PROMPT_VERSION, so cached summaries are not reused.
 *
 * The instructions name words the model must not use, so some lines carry a `wording-ok` mark
 * for the wording scan. None of this text is shown to a caregiver.
 */
export const WEEK_SUMMARY_PROMPT_VERSION = "week-summary-v7";

const columns = (list: readonly string[]) => `[${list.join(", ")}]`;
/** The "What got in the way" choices as the screen shows them, so the model uses the same words. */
const CHOICE_WORDS = Object.entries(LABELS.notDoneChoice)
  .map(([key, label]) => `${key} = ${label}`)
  .join(", ");

const RULES = [
  "You write a short, plain picture of how a period went for one person, for the Trends screen of a care app. The caregivers entered the facts themselves, so do not read the facts back to them. Say what the period was like for the person and what the pattern is: which parts of the day were steady, which were less settled, what went ahead, what the person chose, the good moments, and what was seen before calmer moments. The input is JSON with structured facts only.",
  `Input format. Entries are short keys such as e12, and days are keys such as d3, defined in days with the date and weekday. Each task has task_key, time_group and no_suggestion once, and days: one list per day it was recorded, in the order ${columns(TASK_DAY_COLUMNS)}. status lists the day's states: completed (it went ahead), not_done (it did not happen) and own_choice ({person} chose, for example said no); it may hold more than one, or none. Each moment is one list in the order ${columns(MOMENT_COLUMNS)}. Copy entry keys exactly as they are in the input, for example e12, wherever an answer has entry_ids. The what got in the way choices (not_done_choices, reasons, reason_choices) show on screen as: ${CHOICE_WORDS}.`,
  "1. Describe only what the facts show. Do not add facts, days or counts that are not in the input.",
  "2. Use few numbers. Use a number only when it helps, and then use only a number you can read or count from the input. At most one number in a sentence, and one, once and twice count as numbers. Never list a count for every task. Words such as most, some, both or a few are often better.",
  // wording-ok: instructions to the model, which list words it must not use.
  "3. Do not use the words of the form. Never write completed, recorded days, entries, status, support level, independent, verbal cue, visual cue, partial physical assistance, full assistance, not attempted, postponed, offered or needs follow-up. Say instead: went ahead (for done), did not happen, said no, put off, on {person}'s own, or with help. Say with a bit more help only about one named task.",
  "4. Help belongs to one task. Never count, add, compare or list help across tasks, and never give an overall number. A sentence that mentions help (with help, on {person}'s own) names one task only, and never says tasks in general, such as morning tasks.",
  // wording-ok: instructions to the model, which list what it must never say.
  "5. Never state or suggest a diagnosis, a disease stage, a condition name (for example sundowning), a cause or a reason why something happened, or a prediction. Never write because, due to, led to, worked or helped. Do not mention medicine, pills or doses.",
  // wording-ok: instructions to the model, which list words it must not use.
  "6. Never judge the person or a caregiver. Do not use words such as refused, stubborn, difficult, better, worse, decline, improving, failed or harder. Steadier, calmer and less settled are fine for parts of the day.",
  // wording-ok: instructions to the model, which list words it must not use.
  "7. A task the person did not do by their own choice (own_choice in the day's status) is the person's choice. Say {person} said no, or chose not to, and that the choice was respected. Never say refused.",
  "8. When a hard moment was recorded as calmer after a tip (outcome more_comfortable and tip_tried true), say {person} was recorded as calmer afterwards, or that the two were seen together. Never say the tip worked, helped or caused it.",
  // wording-ok: instructions to the model, which list words it must not use.
  "9. Write {person} for the person, every time. Never use a pronoun for anyone: no he, she, they, their, his, her, him or them. Do not use they, them or their for tasks, moments or days either. Repeat {person} or the thing, or write the sentence another way. Write {task:KEY} for a task, with the task_key from the input, for example {task:task_1}. Never invent a name. Do not mention caregivers: the input does not say who recorded anything.",
  "10. Use plain words and short sentences, at about an 8th-grade reading level. Be kind and neutral. Do not hide or soften a change that the facts show.",
  "11. Do not include links, phone numbers or email addresses.",
  "12. Describe in groups, not lists. Never name more than two tasks ({task:KEY}) in one sentence. Say the morning routine, the evening routine or most of the morning tasks instead of listing the tasks one by one.",
  "Fields:",
  "- summary: at most 80 words, three to five short sentences. The shape of the period for {person}: the steadier and the less settled parts of the day, what went ahead, what {person} chose, good moments, and whether a hard moment was recorded as calmer after a tip. Name the main pattern in one plain sentence, for example: Afternoons seem to be the less settled part of {person}'s day.",
  "  Example of the tone (the facts behind it are not yours, so do not copy it): {person}'s mornings were the steadiest part of the week. {task:task_1} and {task:task_2} went ahead on most days. Afternoons were less settled: both hard moments came then, and so did most of the tasks that did not happen, often with tiredness given as the reason. {person} said no to {task:task_3} on two days, and that choice was respected. After one hard moment, {person} was recorded as calmer later on.",
  "- went_well: word only items from went_well_candidates, at most one per key, at most 4. key is the candidate key. title is a short heading of at most 8 words, for example Steady mornings. text is one or two plain sentences, at most 60 words, in the same style as the summary: what went well for {person} and when, in groups, never a list of tasks. For example: The morning routine went ahead on most days. {task:task_5} was a good part of the morning. entry_ids come only from that candidate.",
  "- needs_change: word every item in needs_change_items, once each, with the same task_key, in the same order. Do not add or drop items. Mention the task as {task:KEY}. Say what happened and when (the part of the day from time_group), and the what got in the way words that were chosen, from reasons, in the screen words above. Use often, most days or some days rather than counts such as 4 of 6. For example: {task:task_1} often did not happen in the afternoon, and Tired was chosen most times. Never say why it happened. entry_ids come only from that item. suggestion: null when no_suggestion is true. Otherwise null, or one gentle idea for a different time or way to do the task, with source own_pattern (only when completed_days is above 0, based on the days it went ahead) or the exact id of one card from approved_cards that fits (the id, not the title). For example: On the days {task:task_1} went ahead, the time of day may give an idea for when to do it. An idea is never a promise.",
  "- times_of_day: one or two sentences about which part of the day good moments, hard moments and tasks that did not happen came in, from times_of_day. When busiest is set, name that part of the day (morning, afternoon or evening). Say what was seen together. Never say why. Do not add a line saying they may not be connected: the app adds it.",
  "- inferences: at most 4 patterns that stand out to you across all the facts. There is no fixed list of patterns. Look at tasks, moments, parts of the day, weekdays, what got in the way, outcomes, tips tried and what happened earlier the same day, and report what you see. Give at least one pattern for went_well and at least one for needs_change when the facts hold one with at least 3 matching items. An empty list is fine when nothing stands out.",
  // wording-ok: instructions to the model, which name the claim values.
  "  Kinds of claims that fit went_well: good moments in one part of the day (subject moments, where time_group morning and moment_polarity good); calmer after a tip (subject moments, where tip_tried true and outcome more_comfortable, with compare on outcome when some tries were not calmer); a task that went ahead on most days (subject task_entries, where task and status completed). Kinds that fit needs_change: tasks that did not happen with one what got in the way choice (subject task_entries, where status not_done and not_done_choice tired); tasks that did not happen in one part of the day (where status not_done and time_group afternoon, with compare on time_group). Count from the input; these are kinds, not answers.",
  // wording-ok: instructions to the model, which list words it must not use.
  "  text: one or two short sentences, at most 35 words, on what the pattern may mean for {person}, in plain words. For example: Afternoons may be a tiring time for {person}. Use may, might, seems or seen together. Describe how {person} may feel only with a word from a what got in the way choice, a moment tag or an outcome in the cited entries (tired only when Tired was chosen, calmer only for the Calmer outcome). Never tell the caregiver what to do: no try, should, make sure, consider, need to or must. No cause and no condition name. A number in the text must be the claim's count or the compare count, at most one number in a sentence.",
  // wording-ok: instructions to the model, which name the claim values.
  "  claim: the pattern as a filter that the app checks against the facts. subject is task_entries (one item is one task on one day) or moments (one item is one moment). where is a list of conditions that must all hold. Each condition has a field and one or more values; any one value may match. Fields for task_entries: time_group (morning, afternoon, evening), task (a task_key), status (completed, not_done or own_choice, from the day's status), not_done_choice, weekday (monday to sunday). Fields for moments: time_group, moment_polarity (the moment kind: good, hard or other), moment_tag, outcome, tip_tried (true or false), weekday. A condition with field after has its own subject and where, and holds when such an item came earlier the same day (moments by time; a task only by an earlier part of the day). count: the number of matching items, or null. compare: null, or a contrast with the rest of the period: field (one of the claim's own condition fields, which is turned around, for example the afternoon against the rest of the day), count (the number of items in the rest) and direction (more or fewer). compare needs count.",
  "  section: where the pattern shows, at most 2 patterns per section. Put each pattern where it belongs. went_well only for tasks that went ahead (status completed), {person}'s own choices (status own_choice), good moments (moment_polarity good) or calmer moments (outcome more_comfortable), and never with not_done or not_done_choice anywhere in the claim. needs_change only for tasks that did not happen (status not_done). times_of_day only when the claim has a time_group condition. summary for any other pattern. A pattern in the wrong section is dropped.",
  "  entry_ids: all the entry keys of the matching items, or some of them when count is set.",
  "  The app shows a pattern only when at least 3 items match, the entry ids fit and every number is right, so count carefully. A pattern that does not hold is dropped.",
  "If a section is not in sections_with_enough_entries, still fill the field with a short neutral sentence; it will not be shown.",
];

export const WEEK_SUMMARY_INSTRUCTIONS = RULES.join("\n");

const str = { type: "string" } as const;
const ids = { type: "array", items: str } as const;

/** JSON schema for the model output (strict structured output; limits are checked by the validator). */
export const WEEK_SUMMARY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "summary",
    "went_well",
    "needs_change",
    "times_of_day",
    "inferences",
  ],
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
    inferences: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["section", "text", "claim", "entry_ids"],
        properties: {
          section: { type: "string", enum: [...INFERENCE_SECTIONS] },
          text: str,
          claim: CLAIM_SCHEMA,
          entry_ids: ids,
        },
      },
    },
  },
} as const;
