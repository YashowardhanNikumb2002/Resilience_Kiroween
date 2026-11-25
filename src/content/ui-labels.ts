/**
 * Interface labels and short messages used by the shell and safety components (task 0.6).
 *
 * These are drafts. Nishita approves the wording with the standard texts.
 * The exact safety texts (disclaimer, escalation notice, demo banner, unsaved-draft text)
 * stay in `standard-texts.ts` and are never repeated here.
 */
export const APP_NAME = "Project Resilience";

export const NAV_ITEMS = [
  { href: "/today", label: "Today", icon: "today" },
  { href: "/tasks", label: "Tasks", icon: "tasks" },
  { href: "/shift", label: "Shift", icon: "shift" },
  { href: "/progress", label: "Progress", icon: "progress" },
  { href: "/more", label: "More", icon: "more" },
] as const;

export type NavIcon = (typeof NAV_ITEMS)[number]["icon"];

/**
 * What each info point is about. The button name is "<infoPointButtonPrefix> <topic>".
 * Add the topic here, not at the call site, so Nishita's review sees every word. Drafts.
 */
export const INFO_POINT_TOPICS = {
  behaviorBar: "the behavior bar",
} as const;
export type InfoPointTopic = keyof typeof INFO_POINT_TOPICS;

export const UI_LABELS = {
  skipToContent: "Skip to main content",
  mainNavigation: "Main navigation",
  escalationHeading: "Urgent",
  escalationRegionName: "Urgent safety notice",
  disclaimerRegionName: "About this information",
  saved: "Saved",
  saving: "Saving",
  errorHeading: "Something went wrong",
  errorReferencePrefix: "Reference:",
  errorNextStep:
    "Try again. If this keeps happening, share the reference with the care circle owner.",
  tryAgain: "Try again",
  accessDeniedHeading: "You can't open this page",
  accessDeniedBody:
    "Your account does not have access to it. Go back to Today, or ask the owner of your care circle.",
  backToToday: "Back to Today",
  recordedBy: "Recorded by",
  evidenceLink: "See the entries",
  sourceLabel: "Source",
  uncertaintyLabel: "How sure",
  // Info point (task 0.7). Drafts for Nishita. The button name is "<prefix> <topic>" (topics: INFO_POINT_TOPICS).
  infoPointButtonPrefix: "More about",
  infoPointClose: "Close",
} as const;
