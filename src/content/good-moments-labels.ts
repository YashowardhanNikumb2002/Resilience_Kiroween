/**
 * Wording for the Good moments list (task 3.14, R14.11). Drafts. Nishita approves the wording
 * with the other screen texts. The tag names come from BEHAVIOR_TAGS in standard-texts.ts.
 */
export const GOOD_MOMENTS_LABELS = {
  heading: "Good moments",
  link: "Good moments",
  backToMore: "Back to More",
  intro: "Moments a caregiver noticed and recorded as good.",
  empty:
    "No good moments are recorded yet. When someone records one, it shows here.",
  recordedBy: (name: string) => `Recorded by ${name}`,
  someone: "A caregiver",
  noteLabel: "Note",
  showingLatest: (n: number) => `Showing the latest ${n}.`,
  loadError:
    "We could not load the good moments. Try again. If it keeps happening, tell the owner of your care circle.",
} as const;
