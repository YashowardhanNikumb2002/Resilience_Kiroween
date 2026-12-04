# Palette: teal accent and clay-orange alerts (decided by Yash, 2026-12-04)

Nishita approves by seeing the screenshots in the pull request. Changes to `requirements.md` are quoted there.

## Decision

- The **yellowish brown** accent becomes **teal**. It was the calm label color and the color of the safety notice at rest.
- **Red** becomes **clay orange**: the urgent safety notice, form errors and every other alert. The app uses no red.
- The lavender primary stays (OD-24).

Chosen from four options (teal, rose, clay orange, steel blue) rendered on the real Trends page. Teal was chosen for the accent. Clay orange was chosen for alerts because it is the easiest to tell apart from lavender and teal, including for people with color-vision differences.

## Values (day view)

| Token | Was | Now | Use |
|---|---|---|---|
| `accent` | `#7A4A1F` | `#0B5F61` | Calm label text, safety notice at rest |
| `accentbg` | `#F7ECDD` | `#E4F3F2` | Calm label tint |
| `accentfill` (new) | none | `#1F8A8C` | Graphics only: chart bars and rings. Not for text |
| `urgent` | `#A3231B` | `#B14A1B` | Urgent notice and alerts |
| `urgentbg` | `#FDECEA` | `#FDEBDD` | Urgent notice tint |

Contrast (WCAG 2.2 AA): `accent` on `accentbg` 6.5 to 1; `urgent` on `urgentbg` 4.7 to 1 and on white 5.4 to 1; white text on `urgent` 5.4 to 1; `accentfill` on white 4.1 to 1 (graphics need 3). The unit test (`src/styles/tokens.test.ts`) checks these pairs, and now also white text on `urgent` and `accentfill` as a graphic.

## What did not change

- The notice is not color alone: the urgent state still shows the word "Urgent" and a warning icon, and pulses twice (R14.6, R17.4). With reduced motion it turns orange without pulsing.
- Nothing in the code uses a raw red: every screen reads `urgent`, `urgentbg`, `accent`, `accentbg`, so the change is in two token files (`globals.css`, `tokens.ts`).

## Open

- **Orange for urgent is a trade-off.** Red is the usual color for urgent. Orange is easier to tell from the teal and lavender, and the word, the icon and the pulse still carry the meaning. Nishita decides if she wants the urgent notice any stronger.
- **Night values** in `design.md` are proposals and are not built (the night view is not shipped).
- **The Trends screen** (PRs #10 to #19) uses `accent` for the hard-moment bars. After this change it gets a dark teal. A follow-up on #19 switches those bars and rings to `accentfill`.
- **Older review pages** in `docs/review/` and the historical decision records still show the old colors. They are records and are left as they were.
