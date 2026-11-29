import type { NavIcon } from "@/content/ui-labels";
import type { OnboardingPartKey } from "@/content/ui-labels";

/**
 * Onboarding in two stages (task 1.7, decision record on #51). The four saved parts stay the same
 * (`ONBOARDING_PARTS` in ui-labels.ts), so the database, the guard and property 25 do not change.
 * Each stage holds two parts, and finishing a stage marks both done.
 *
 * Wording status:
 * - `STAGE_ONE_INTRO` is approved by Nishita (2026-11-26).
 * - The texts of Understand change and Support a choice are approved by Nishita (2026-11-28,
 *   `docs/decisions/blockers-answers-2026-11-28.md`). Notice context and Coordinate care are not
 *   written yet (Nishita asked for them in small chunks, still open), so they show
 *   `ONBOARDING_SECTION_PLACEHOLDER`.
 * - Stage titles are approved. In the tour, "Little i buttons" and "Handoff" are approved
 *   (2026-11-28) and "Today" stays as it is. "A hard moment?" is still open (Nishita asked what
 *   it is) and stays a draft.
 *
 * Budget (Yash, R1.5): about 1,000 words in all at 200 words a minute. The intro and the tour use
 * about 150, which leaves about 200 words for each section.
 */

export const ONBOARDING_STAGES = [
  {
    slug: "your-role",
    step: 1,
    title: "Your role",
    parts: ["understand_change", "support_a_choice"],
  },
  {
    slug: "how-to-use",
    step: 2,
    title: "How to use Resilience",
    parts: ["notice_context", "coordinate_care"],
  },
] as const satisfies readonly {
  slug: string;
  step: number;
  title: string;
  parts: readonly OnboardingPartKey[];
}[];

export type OnboardingStage = (typeof ONBOARDING_STAGES)[number];

/** Approved by Nishita on 2026-11-26 (decision record on #51). 62 words. */
export const STAGE_ONE_INTRO =
  "Caring for someone can feel like a big task with no clear idea where to start. Resilience is here to share the load and assist you, so you can feel steadier. The tasks matter, and so do you, and so do the quiet moments you share with the person you care for. We hope this makes a little more room for them.";

/**
 * The text of each section, by part. Nishita writes these (task 1.7). Leave a part out until its
 * text is approved; the screen then shows the placeholder. Notice context also holds the sample
 * scenario (R1.3) and the four checks (R1.4).
 */
export const ONBOARDING_SECTION_TEXT: Partial<
  Record<OnboardingPartKey, readonly string[]>
> = {
  // Approved by Nishita on 2026-11-28. One line for each paragraph.
  understand_change: [
    "Alzheimer's changes the brain over time. It can affect memory, words, daily routines, judgment and feelings. The person may ask the same question again, lose track of time, or find a familiar task hard. Some days are better than others, and for some people late afternoon and evening are harder.",
    "These changes are part of the condition. They are not the person being difficult, and they are not something you did wrong.",
    "Much stays: their likes, their history, their humor, and the need to feel safe, useful and respected. Feelings often last longer than the memory of what happened.",
    "A slow change over weeks is worth writing down and sharing with the care team. A sudden change is different. New confusion, a fall, or a big change from their usual self means contacting their clinician right away.",
  ],
  // Approved by Nishita on 2026-11-28. One line for each paragraph.
  support_a_choice: [
    "People living with dementia still want a say in their day. Small choices keep that alive.",
    'Offer two simple options: "Tea or juice?" "Now or after lunch?"',
    "Give one step at a time, in short words.",
    "Wait. It can take longer to understand and answer.",
    "Ask before you help, especially with bathing, dressing or touch.",
    'If they say "not now", that is an answer. Try again later, or a different way.',
    'Try not to argue or correct them when it does not matter. If they say it is 1985, you do not need to win the point. Answer the feeling: "You sound worried. I\'m here."',
    "Always be truthful. You can choose what to talk about, but never trick, threaten or rush them.",
  ],
};

export const ONBOARDING_SECTION_PLACEHOLDER =
  "The text for this section is being written.";

/** Tour of the app on step 2, as annotated cards (form A). Pictures and words only: nothing here saves a record. */
export const ONBOARDING_TOUR = {
  heading: "A quick tour",
  cards: [
    {
      icon: "tasks",
      title: "Today",
      // Corrected wording from the safety review on #51 (support level only for tasks that were done). Draft.
      text: "Tap a task. Choose what happened. If it was done, choose how much help it took. Support level is not a grade.",
    },
    {
      icon: "suggestion",
      title: "A hard moment?",
      text: "Tap a button on the bar at the bottom. It saves the moment and opens a short guide. You can finish the note later.",
    },
    {
      icon: "schedule",
      title: "Handoff",
      // Nishita's wording, lightly tidied and confirmed on 2026-11-28.
      text: "At the end of a shift, you can add notes on anything you'd like the next caregiver to know before their shift, such as tasks left to do, incidents, changes and good moments.",
    },
    {
      icon: "info",
      title: "Little i buttons",
      // Approved by Nishita on 2026-11-28.
      text: "Tap an i to see what it is for. You can replay this tour from the menu.",
    },
  ],
} as const satisfies {
  heading: string;
  cards: readonly {
    icon: NavIcon | "suggestion" | "info";
    title: string;
    text: string;
  }[];
};
