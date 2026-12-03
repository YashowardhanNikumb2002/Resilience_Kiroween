/**
 * Wording for the guidance tips (tasks 4.4 and 3.3, shown inside Log a moment). Drafts: Nishita approves the final
 * text. The approved standard texts (disclaimer, urgent notice, the general-only line, the
 * no-approved-match line) come from standard-texts.ts and are not repeated here.
 */
export const GUIDANCE_LABELS = {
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
