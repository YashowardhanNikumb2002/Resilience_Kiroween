# OD-45: the bottom bar tab "Progress" becomes "Trends"

Decided by Nishita and Yash on 2026-12-01. Recorded by Yash with Kiro.

## Decision

The bottom bar tab for the overview screen is named **Trends**. It was "Progress".

## Why

The screen shows descriptive trends of what caregivers recorded (R8). "Progress" can read as a grade, or as the progression of a disease. Requirement R8.5 and rule S-1 rule out both readings. "Trends" matches the trend labels and the Trends note ("Trends are based on what caregivers recorded. They do not diagnose or explain why something changed.").

## What changes

- The tab label in `src/content/ui-labels.ts` (`NAV_ITEMS`).
- The tab list in `design.md` (navigation lines, OD-45).
- The OD-45 row in `requirements.md`.

## What does not change

- The route stays `/progress`, and the icon name stays `progress`. No link breaks.
- Requirement 8 keeps its name.
- The screen's own heading and tile wording are not part of this decision. If Nishita wants them to read "Trends" too, that goes through the wording review.
- Who sees the tab (owner, and members with "Can see trends") is unchanged.

## Not verified

Kiro did not run the app. The 360 px bottom bar still needs a screenshot check that "Trends" fits beside the other four labels.
