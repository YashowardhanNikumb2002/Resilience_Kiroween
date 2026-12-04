import type { OwnerSetupStepKey } from "@/lib/owner-setup";

/**
 * Wording for the owner's first-time setup, `/setup` (task 1.13, R15.8). Drafts: Nishita approves
 * the step labels (see tasks.md, 1.13). Plain words, short sentences.
 */
export const SETUP_LABELS = {
  heading: "Set up your care circle",
  intro:
    "A few steps, in this order. You can stop after any step and come back. We will bring you to the next one.",
  progress: (done: number, total: number) => `${done} of ${total} steps done`,
  statusDone: "Done",
  statusNext: "Next",
  statusToDo: "To do",
  statusOptional: "Optional",
  open: "Open",
  review: "Open again",
  continue: "Continue",
  finishHeading: "All the main steps are done",
  finishBody:
    "You can finish the setup now. Anything optional can still be done later from More.",
  finish: "Finish setup",
  finishing: "Finishing...",
  finishFailed:
    "We could not finish the setup. Your steps are saved. Try again in a moment.",
  stillOpen: "Some steps are still open. Finish them, then come back here.",
} as const;

export const SETUP_STEP_LABELS: Record<
  OwnerSetupStepKey,
  { title: string; help: string }
> = {
  circle: {
    title: "Your care circle",
    help: "Your account and your care circle are ready.",
  },
  profile: {
    title: "About the person you care for",
    help: "Their preferred name, what matters to them, and their daily routine.",
  },
  caregivers: {
    title: "Invite caregivers",
    help: "Make an invite link for each person who helps. You choose their role.",
  },
  schedule: {
    title: "Make the schedule",
    help: "Add shifts and say who is on each one.",
  },
  access: {
    title: "Choose what each person can see",
    help: "Each caregiver starts with a default. Change it from their row under Members.",
  },
};
