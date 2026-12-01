# Wording review 2 answers: Today and Tasks (Nishita, 2026-11-29)

Nishita answered the 45-line page `docs/review/wording-review-today-tasks-2026-11-29.html` with Yash (task 2.3). **34 kept as drafted and 11 changed to her own wording.** None was dropped. The code (`src/content/task-labels.ts`) was checked against her answers, label by label: all 45 match, with the two readings and one pending text explained under "Needs a decision".

## The 11 changes

| Label | Where it shows | Was | Now | Status |
|---|---|---|---|---|
| `openTasks` | Link from Today to the full Tasks screen | Open the full plan | View tasks | Approved, her wording. |
| `recordedCount` | Count of recorded tasks. A count only, no score. {done} and {total} are numbers | {done} of {total} tasks recorded today | {done} of {total} tasks recorded today | Kept as it was. Her answer had a bracketed note, see check 1. |
| `followUpWhy` | Before the reasons a task was not done | What got in the way: | Reasons: | Applied as "Reasons:", see check 2. |
| `sheetStatus` | Question above the status choices | What happened? | Status | Approved, her wording. |
| `sheetSupport` | Question above the support level. Shown only for completed and needs follow-up | How much help did it take? | Level of help needed: | Approved, her wording. |
| `sheetNotDone` | Question for a task that was not done | What got in the way? (optional, up to 3) | Reasons for incomplete tasks: (optional, up to 3) | Approved, her wording. |
| `tooMany` | When more than 3 reasons are picked | Choose up to 3. | Choose up to 3. Details can be mentioned in notes. | Approved, her wording. |
| `sheetNote` | Label of the note box | Note (optional) | Notes (optional) | Approved, her wording. |
| `sessionExpired` | When the sign-in has ended | Your session ended. Sign in again. Your answers are kept. | Your session ended. Sign in again. | Applied as she wrote it, see check 3. |
| `notFound` | When the task cannot be found | This task could not be found. Go back to the plan. | This task could not be found. Please return to the plan. | Approved, her wording. |
| `loadError` | Would show if the plan cannot load | We could not load the plan. Check your connection and try again. | We could not load the plan. Please check your connection and try again. | Not shown on any screen yet. |

The line she was asked about, "What happened?" on the entry sheet, is now "Status". That settles the question about her decision to remove that wording from Log a moment.

## Needs a decision

1. **`recordedCount`: "{done} of {total} tasks recorded today. [not a grade, just a tracker]".** The bracket reads like a note to us, so the screen still says "{done} of {total} tasks recorded today". If she wants the idea shown on the screen, a proposal is "{done} of {total} tasks recorded today. This is a tracker, not a grade." The line under it, "A day with fewer tasks done can still be a good day.", already softens it.
2. **`followUpWhy`: she wrote `Reasons"`.** The `"` key sits next to the `:` key, and the screen prints this label right before the reasons, so it is applied as "Reasons:" ("Reasons: tired, too noisy"). Without the colon it would read "Reasons tired". Please confirm.
3. **`sessionExpired`: "Your session ended. Sign in again."** Her version leaves out "Your answers are kept.", which is true (a draft is kept until you sign out or close the tab) and tells someone they will not lose their notes. The line "Your draft is kept until you sign out or close this tab." shows under the sheet, so the message may be enough. Applied as she wrote it. Keep, or add the sentence back?
4. **Small: punctuation.** "Level of help needed:" and "Reasons for incomplete tasks:" end in a colon, "Status" does not. It is harmless. Add a colon, or leave it?

`TASK_LABELS_STATUS` stays `"draft"` until checks 1 to 3 are closed.

## Not covered

- **The routine editor labels** (`routine-labels.ts`, about 40 texts, owner only) are still drafts. Nishita has not seen them. Yash decides whether to hide the editor link until she does, or to ask her for a third page.
- **The four tip-flow texts and the two support-level help texts** are still open (`wording-review-answers-2026-11-29.md`, section C).
