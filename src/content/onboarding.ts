import type { NavIcon } from "@/content/ui-labels";
import type { OnboardingPartKey } from "@/content/ui-labels";

/**
 * Onboarding in two stages (task 1.7, decision record on #51). The four saved parts stay the same
 * (`ONBOARDING_PARTS` in ui-labels.ts), so the database, the guard and property 25 do not change.
 * Each stage holds two parts, and finishing a stage marks both done.
 *
 * Wording status:
 * - `STAGE_ONE_INTRO` is approved by Nishita (2026-11-26).
 * - Section texts are not written yet. Nishita adds them in `ONBOARDING_SECTION_TEXT`; until then
 *   each section shows `ONBOARDING_SECTION_PLACEHOLDER`.
 * - Stage titles and the tour cards are drafts from the decision record. Nishita approves them.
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
> = {};

export const ONBOARDING_SECTION_PLACEHOLDER =
  "The text for this section is being written.";

/** Tour of the app on step 2, as annotated cards (form A). Pictures and words only: nothing here saves a record. Drafts. */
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
      // Nishita's wording (2026-11-29, section 5), with her 2026-12-02 fix: ideas show only for a hard moment.
      title: "Log a moment: good or hard",
      text: 'Tap "Log a moment" to save the moment. For a hard moment, it shows ideas from approved sources. Logged moments will be saved and you can add details to finish the note later.',
    },
    {
      icon: "schedule",
      title: "Handoff",
      text: "At the end of a shift, write what happened. The next caregiver sees it first, with anything left to do.",
    },
    {
      icon: "info",
      title: "Little i buttons",
      text: "Tap an i anywhere to see what a screen is for. You can replay this tour from the menu.",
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
