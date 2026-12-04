import { STANDARD_TEXTS } from "@/content/standard-texts";
import type { OnboardingPartKey } from "@/content/ui-labels";

/**
 * Onboarding in two stages (task 1.7, decision record on #51). The four saved parts stay the same
 * (`ONBOARDING_PARTS` in ui-labels.ts), so the database, the guard and property 25 do not change.
 * Each stage holds two parts, and finishing a stage marks both done.
 *
 * Wording status:
 * - `STAGE_ONE_INTRO` is approved by Nishita (2026-11-26).
 * - The texts of Understand change and Support a choice are approved by Nishita (2026-11-28,
 *   `docs/decisions/blockers-answers-2026-11-28.md`). Notice context and Coordinate care have a
 *   DRAFT text since 2026-12-04 (Suchith with Kiro), for Nishita to approve. They are not yet
 *   split into the small Back and Next chunks she asked for (task 7.11).
 * - Stage titles are approved. The tour is a draft again since 2026-11-29: it now explains the
 *   bar at the bottom (see ONBOARDING_TOUR).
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
  // Approved by Nishita on 2026-11-28. One line for each paragraph. The last sentence is her
  // wording of 2026-11-30 (docs/decisions/blockers-pack-2-answers-2026-11-30.md).
  understand_change: [
    "Alzheimer's changes the brain over time. It can affect memory, words, daily routines, judgment and feelings. The person may ask the same question again, lose track of time, or find a familiar task hard. Some days are better than others, and for some people late afternoon and evening are harder.",
    "These changes are part of the condition. They are not the person being difficult, and they are not something you did wrong.",
    "Much stays: their likes, their history, their humor, and the need to feel safe, useful and respected. Feelings often last longer than the memory of what happened.",
    "A slow change over weeks is worth writing down and sharing with the care team. A sudden change is different. If a change is sudden, such as new confusion, a fall, or a big change from their usual self, contact their clinician right away.",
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
  // DRAFT for Nishita (Suchith with Kiro, 2026-12-04). Not approved. Written to the 2.1 to 2.5
  // outline in blockers-answers-2026-11-28.md and blockers-pack-2-answers-2026-11-30.md, because
  // the full approved text is not in the repo. Lines marked (approved) are her exact wording or an
  // approved standard text; the rest is new. Grouped by chunk so task 7.11 can split it later.
  notice_context: [
    // 2.1 (first line approved, Nishita 2026-11-30)
    "Write what you saw in your words using (before, what happened, after) format.",
    "Before: where they were, who was there, and what was going on.",
    "What happened: what they did or said, in plain words. Write \"said 'not now' and shook his head\", not a label for the person.",
    "After: what you did, and what happened next.",
    // 2.2 (last line approved: fourChecksClinicianStep)
    "When a moment is hard, four checks can help you look for possible causes: their body, what they may need, their surroundings, and how the moment was going.",
    "These are guesses to test, not findings.",
    STANDARD_TEXTS.fourChecksClinicianStep.text,
    // 2.3 (an example, approved as an idea with Ruth and Hal at bath time; changed on 2026-12-04 to
    // fictional names outside the demo persona and a different task, so Nishita reviews it again)
    "An example. Before: Sam laid out June's clothes for the morning. The room was cold, and the radio was loud.",
    'What happened: June said "I\'m already dressed" and pulled the blanket back up.',
    'After: Sam turned the radio down, closed the window and asked, "The blue sweater or the green one?" June chose the blue one and got dressed. Sam wrote down what was tried.',
  ],
  coordinate_care: [
    // 2.4 (last line approved, Nishita 2026-11-30)
    "Each task gets a status: completed, offered, declined, postponed, not attempted or needs follow-up.",
    "If a task was completed, you also choose how much help it took, from independent to full assistance.",
    "Support level is not used as grading.",
    // 2.5 (first line approved, OD-44 item 2; the Log a moment line is the approved logMomentIntro;
    // the last line is the approved urgent line)
    "At the end of a shift, the handoff shows what you recorded. Choose which unfinished tasks go to the next caregiver, add a note if you like, and sign with your initials.",
    'For example, Sam\'s note to Lee said: "Warm the room first and let June choose her sweater."',
    "Unfinished tasks you add stay carried over until someone completes or closes them.",
    'Use "Log a moment" to save a hard moment or a good one. You can add more later.',
    STANDARD_TEXTS.escalationEmergency.text,
  ],
};

export const ONBOARDING_SECTION_PLACEHOLDER =
  "The text for this section is being written.";

/**
 * The quick tour on step 2 (2026-11-29, Suchith): one card for each item of the bar at the bottom,
 * in the order of NAV_ITEMS, keyed by its address. Pictures and words only: nothing here is a
 * link or saves a record. Draft wording for Nishita, about 210 words, over the budget above (Nishita to choose what to cut). The Today card ends with her approved Handoff line (2026-11-29) and the Log a moment card is her wording; the other cards are still drafts. The Tasks card's last sentence is her wording of 2026-11-30.
 *
 * This replaced the four earlier tour cards ("Today", "A hard moment?", "Handoff" and "Little i
 * buttons"). "Handoff" and "Little i buttons" were approved by Nishita on 2026-11-28, so the
 * replacement needs her approval; the earlier texts are in git history and in
 * docs/decisions/nishita-answers-in-one-place.md. The "replay this tour" line now sits on More.
 */
export const ONBOARDING_TOUR = {
  heading: "A quick tour",
  intro:
    "The bar at the bottom of every screen takes you around the app. Here is what each part is for.",
  items: {
    // #159 folded the Shift tab into Today, so the Shift card's text moved here (Yash with Kiro,
    // 2026-12-02, on #113). The last sentence is Nishita's approved Handoff line of 2026-11-29, as
    // written. The card as a whole is a draft: Nishita decides the final Today card.
    "/today": {
      title: "Today",
      text: "Your starting point. Start your shift here and read what the last caregiver left for you. At the end of a shift, the handoff shows what you recorded. Choose which unfinished tasks go to the next caregiver, add a note if you like, and sign with your initials.",
    },
    "/tasks": {
      title: "Tasks",
      text: "Today's plan in the morning, afternoon and evening. Tap a task and choose what happened. If it was done, choose how much help it took. Support level is not used as grading.",
    },
    // Task 3.11 added the Schedule tab (#139). Draft, for Nishita.
    "/schedule": {
      title: "Schedule",
      text: 'The week\'s shifts by day, and who works each one. Your own shifts are marked "Your shift". The owner makes the schedule.',
    },
    // The tab is "Trends" since OD-45 (#141). The address stays /progress.
    "/progress": {
      title: "Trends",
      text: "What caregivers recorded over the past days and weeks. It describes what was recorded. It does not diagnose or explain why something changed.",
    },
    "/more": {
      title: "More",
      text: "The person's profile, items from the care team, your availability and settings. You can replay this tour from here.",
    },
  },
  // Log a moment is a button above the bar, not a bar item, so it has its own card (shown after
  // the five bar cards, with the `suggestion` icon). Nishita's wording of 2026-11-29, with her
  // changes of 2026-11-30 ("For a hard moment") and 2026-12-02 (ideas show only for a hard moment).
  logAMoment: {
    title: "Log a moment: good or hard",
    text: 'Tap "Log a moment" to save the moment. For a hard moment, it shows ideas from approved sources. Logged moments will be saved and you can add details to finish the note later.',
  },
} as const;
