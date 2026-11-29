/**
 * Wording for the "What's happening?" screens (task 4.4). Drafts: Nishita approves the final
 * text. The approved standard texts (disclaimer, urgent notice, the general-only line, the
 * no-approved-match line) come from standard-texts.ts and are not repeated here.
 */
export const GUIDANCE_LABELS = {
  openButton: "What's happening?",
  title: "What's happening?",
  intro:
    "Pick what is closest, or say it in your own words. You get a few ideas from reviewed sources. You decide what to do.",
  pickHeading: "Pick what is closest",
  noCards:
    "There are no reviewed situations to pick yet. You can still write what is happening.",
  writeHeading: "Or say what is happening",
  writeLabel: "What do you see or hear?",
  writeHelp:
    "Describe what is happening. For example: wants to walk to the bank at noon.",
  writeButton: "Get ideas",
  asking: "Looking…",
  textRequired: "Write a few words first.",
  textTooLong: "This is too long. Make it shorter and try again.",
  startOver: "Start over",
  unavailable:
    "Guidance is not available right now. Here is general safety information.",
  offline:
    "We could not reach the app. Check your connection and try again. Here is general safety information.",
  notMember:
    "You are not in a care circle yet. Open the invite link the owner of the care circle sent you.",
  howSure: "How sure is this?",
  whenToGetHelp: "When to get help",
  source: "Source",
  reviewed: (date: string) => `Reviewed or published ${date}`,
  opensNewTab: "(opens in a new tab)",
  forPerson: "From the profile",
  contextUsed: "Context used",
  contextUsedHelp:
    "These profile details shaped the lines marked Recorded. Only details the owner shared for guidance are used.",
  openProfile: "Open the profile",
} as const;
