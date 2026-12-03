/**
 * Thought for today (task 3.13, R5.16 to R5.18, decision record on #51). The fixed bank of lines
 * Nishita approved on 2026-11-27 (docs/decisions/thought-bank-draft.md, 56 lines). Each line
 * carries its status like the other standard texts, and only an "approved" line is ever drawn:
 * a draft line is never shown. The three lines Nishita set aside stay out of this file until she
 * writes new wording. Lines are fixed text, not a Recorded, Pattern noticed or Suggestion item,
 * and use no patient data, counts or streaks.
 */
export type ThoughtStatus = "draft" | "approved";
export type Thought = { id: number; text: string; status: ThoughtStatus };
export const THOUGHTS: readonly Thought[] = [
  {
    id: 1,
    text: "You are learning as you go. That is normal.",
    status: "approved",
  },
  {
    id: 2,
    text: "Being tired does not mean you are doing it wrong.",
    status: "approved",
  },
  {
    id: 3,
    text: "Talk to yourself the way you would talk to a friend in your shoes.",
    status: "approved",
  },
  {
    id: 4,
    text: "It is okay to feel more than one thing at once.",
    status: "approved",
  },
  {
    id: 5,
    text: "A hard day says little about the kind of caregiver you are.",
    status: "approved",
  },
  {
    id: 6,
    text: "Caregiving is made of many small decisions. You do not have to get every one right.",
    status: "approved",
  },
  {
    id: 7,
    text: "Patience runs low sometimes, but that is what being human means.",
    status: "approved",
  },
  {
    id: 8,
    text: "Wanting a break is not selfish. You are allowed to take one.",
    status: "approved",
  },
  {
    id: 9,
    text: "What is one thing that went well today?",
    status: "approved",
  },
  {
    id: 10,
    text: "Tap if you find a good moment. Even the smallest counts!",
    status: "approved",
  },
  {
    id: 11,
    text: "A familiar story told again can still be a good moment.",
    status: "approved",
  },
  {
    id: 12,
    text: "Look for the little things: a laugh, a nod, a hand held.",
    status: "approved",
  },
  {
    id: 13,
    text: "A hard day can still hold a small, good moment.",
    status: "approved",
  },
  {
    id: 14,
    text: "Found a good moment? Share it with the next caregiver. It might brighten their shift.",
    status: "approved",
  },
  {
    id: 15,
    text: "One deep, slow breath before you begin. Do it for yourself, and the person you care for.",
    status: "approved",
  },
  {
    id: 16,
    text: "Drop your shoulders. Unclench your jaw. Breathe out.",
    status: "approved",
  },
  { id: 17, text: "One step and one breath at a time.", status: "approved" },
  { id: 18, text: "Before you answer, take a breath.", status: "approved" },
  {
    id: 19,
    text: "A slower pace can make room for a calmer moment.",
    status: "approved",
  },
  {
    id: 20,
    text: "Tell the next caregiver what helped. It can lighten the load for both of you.",
    status: "approved",
  },
  {
    id: 21,
    text: "If it helped you, it might help someone else! Add a note.",
    status: "approved",
  },
  {
    id: 22,
    text: "Handoff notes are a gift to the next caregiver.",
    status: "approved",
  },
  {
    id: 23,
    text: "Don't be afraid to ask, someone may be glad to help.",
    status: "approved",
  },
  {
    id: 24,
    text: "Care is easier to carry when it is shared.",
    status: "approved",
  },
  {
    id: 25,
    text: "You can ask a clinician any question, however small.",
    status: "approved",
  },
  {
    id: 26,
    text: "Play a song they know and see if it brings a smile.",
    status: "approved",
  },
  {
    id: 27,
    text: "Ask about something they love. Listen for the story.",
    status: "approved",
  },
  {
    id: 28,
    text: "Sit beside them for a minute. There is nothing else to do.",
    status: "approved",
  },
  {
    id: 29,
    text: "Sharing a meal is a moment together, not only a task.",
    status: "approved",
  },
  { id: 30, text: "Even a quiet moment together counts.", status: "approved" },
  {
    id: 31,
    text: "Look at an old photo together, if they like it.",
    status: "approved",
  },
  {
    id: 32,
    text: "Your voice and your presence mean something, even when words are hard to find.",
    status: "approved",
  },
  {
    id: 33,
    text: "Some days are about getting through. That counts.",
    status: "approved",
  },
  {
    id: 34,
    text: "Even the best care has hard moments. Don't let them define your efforts.",
    status: "approved",
  },
  {
    id: 35,
    text: "One bad moment does not decide the whole day.",
    status: "approved",
  },
  {
    id: 36,
    text: "You do not have to fix everything today.",
    status: "approved",
  },
  {
    id: 37,
    text: "If an idea does not work, try another one later.",
    status: "approved",
  },
  {
    id: 38,
    text: "Today does not have to be perfect to be a good enough day.",
    status: "approved",
  },
  { id: 39, text: "You are not alone in this.", status: "approved" },
  { id: 40, text: "You showed up today. That matters.", status: "approved" },
  { id: 41, text: "Go gently with yourself today.", status: "approved" },
  { id: 42, text: "Small things count.", status: "approved" },
  { id: 43, text: "Be proud of the little things.", status: "approved" },
  { id: 44, text: "Your care means something.", status: "approved" },
  {
    id: 45,
    text: "Kindness counts, even when you are tired.",
    status: "approved",
  },
  { id: 46, text: "Doing your best is enough for today.", status: "approved" },
  { id: 47, text: "Breathe in. Breathe out. Begin.", status: "approved" },
  {
    id: 48,
    text: "You deserve the same kindness you give.",
    status: "approved",
  },
  { id: 49, text: "Rest is not giving up.", status: "approved" },
  { id: 50, text: "Little wins are still wins.", status: "approved" },
  {
    id: 51,
    text: "Each shift is a new chance to connect.",
    status: "approved",
  },
  { id: 52, text: "A warm word goes a long way.", status: "approved" },
  { id: 53, text: "You are part of a team.", status: "approved" },
  { id: 54, text: "Your patience matters.", status: "approved" },
  {
    id: 55,
    text: "Be as kind to yourself as you are to them.",
    status: "approved",
  },
  { id: 56, text: "A kind smile speaks more than words.", status: "approved" },
] as const;

/** Wording around the thought. Drafts for Nishita. */
export const THOUGHT_LABELS = {
  heading: "Thought for today",
  dismiss: "Hide for this shift",
} as const;
