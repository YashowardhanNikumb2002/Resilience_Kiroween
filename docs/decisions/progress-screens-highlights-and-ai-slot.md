# Task 5.2: Progress screens, Highlights and the AI slot

Status: decided by Suchith 2026-11-30 (after the call with Nishita and Yash). Wording below is a **draft for Nishita to approve**. Nothing here is built yet.

## Decision

1. **Layout like Apple Health.** Summary cards with a small chart each, a 7 day / 30 day / 3 month switch, a Highlights strip, and an evidence drawer ("Show all data") behind every card. "Comfort and participation" is the first card (R8.4). No rings, scores or streaks (R8.5, R4.9).
2. **Highlights are rule-generated sentences.** Fixed templates filled from the existing progress views. No AI model is involved, so the screen works with no provider and no consent. Each Highlight is labeled **Pattern noticed** and opens the evidence drawer.
3. **AI insights are part of 5.2 (Suchith and Yash, 2026-11-30), not later.** The block shows only when the circle's AI opt-in (`allow_ai_assistance`, R2.6) is on, the AI flag is on, and the provider call works. Otherwise nothing is shown: no empty box, no "turn on AI" prompt. The rule-generated Highlights stay as the base, so the screen works with AI off. The provider is already decided (OD-43: OpenAI `gpt-6-luna`, backup Claude Haiku 5.5).
4. **How a task got done.** Show the status and the support level as two separate chips ("Completed · verbal cue"). For tasks not done, show "What got in the way" counts as a list. On days with several entries, say "latest of N entries".
5. **Helpers** see counts only, through `progress_summary_counts`. No Highlights, no notes, no AI slot.

## Draft Highlight templates (for Nishita)

Rules for every template: describe what was recorded, no cause, no judgment, no score. A Highlight shows only when its minimum of 3 entries is met (OI-8). Otherwise the card shows "Not enough entries to show a trend".

| # | Area | Template | Fills in |
|---|---|---|---|
| H1 | Comfort | "{n} comfortable or positive moments were recorded in the last {period}." | count of positive tags or `more_comfortable` outcomes |
| H2 | Participation | "{name} completed {a} of {b} recorded tasks in the last {period}." | `completed` over all entries |
| H3 | How tasks were done | "{task} was done with {support level} on {a} of {b} days." | per task, latest completed entry per day |
| H4 | What got in the way | "The most recorded reason a task was not done was {reason} ({n} times)." | top "What got in the way" option |
| H5 | Continuity | "{n} handoffs were submitted and {m} carried-over items were closed." | handoff continuity view |

Notes:
- H3 is per task and is never added into one number for all tasks (R4.9).
- When the most recorded support level for a task is higher than the week before, the sentence stays the same. The trend label and the care-team line (R8.11, R8.12) are P1 and are not part of this task.
- Every sentence uses the preferred name, never "patient" (terminology rule).
- If a red-flag rule matches in the period, the escalation notice shows above all Highlights.

## The AI insights block (in scope for 5.2)

How it relates to what is already decided:
- **OD-43 and task 4.9 (weekly summary).** Nishita approved one AI use on the progress screen: AI writes only the words, from the rule-based numbers, under her label "This is suggestive and AI generated, not medical advice". The insights block should be that same adapter and the same gate, not a second one. Yash builds the adapter (4.9, 4.10). Suchith builds the screen and the slot.
- **Reading task notes is new.** OD-43 proposes sending counts and tags only, with no free text, and leaves the data question open. The mockup shows notes being read. That needs a decision (see Still open).

Rules for the block:
- Position: below the Highlights, above the card list.
- Needs the circle's AI opt-in, the AI flag and a working provider call. A model error or timeout shows nothing, and the Highlights remain (the non-AI fallback).
- Labeled **Suggestion**, with a source and an uncertainty statement, and Nishita's label "This is suggestive and AI generated, not medical advice". Every response carries the standard guidance disclaimer. The mockup shows the standard disclaimer only, so add her label.
- Runs the red-flag rules first. On a match the escalation notice shows above it.
- Never states a cause, never touches medication, never writes to care instructions. The AI text goes through the wording checks before it is shown. Output is not stored as Recorded.
- Server-side only (`src/server`, `server-only`). Note text stays out of server logs.
- Helpers see no AI block (counts only).

## Still open

- **What the provider may receive (Yash and Nishita).** Option A: counts and tags only, no notes. This is OD-43's proposed default, and the insights would be about statuses, tags and support levels. Option B: the notes too, after the opt-in, with fictional data only. Option B is what the mockup shows and is not decided. If it is chosen, the consent text must say that notes go to the provider, and the HC-9 terms check covers it (30-day abuse-monitoring retention, no training on API data).
- **Timing.** `tasks.md` (the list after section 8) says no AI beyond card matching (4.10) before J1 passes, and 4.9 is a stretch task. Building the insights block in 5.2 changes that order. Record the change at the Dec 1 checkpoint (6.1).
- Nishita approves the block's wording and the example sentences in the mockup. They are Kiro's draft.
- Whether `is_medication_related` is shown (open from the #56 review).
- Nishita approves H1 to H5, the card titles and the chip labels.

## Mockup

`images/progress-screen-mockup.png`: a 360 px static mockup built from the app's real tokens (`globals.css`: lavender gradient, Figtree and Fraunces, `card-surface`, `InfoLabel` pills, period pills, frosted bottom nav, floating "Log a moment" button). Fictional data, draft wording, not the real app. The icons are placeholders. The dashed "AI insights slot" box is a note for reviewers. In the app that slot shows nothing.

`images/progress-screen-mockup-with-ai.png`: the same screen with the AI insights block shown, as it would look for a circle that turned AI assistance on. It shows option B (notes read), which is not decided. The wording in the block is an example for discussion, not approved text. It follows the safety rules: labeled **Suggestion**, names its source and its uncertainty, says "observed together", gives no cause and no medication advice, and carries the standard guidance disclaimer.

## Nishita's direction for the Trends page (2026-11-30), mockup `images/trends-ai-mockup.png`

She wants the page to be AI-led: a short AI summary of the week, then highlights in everyday words, then what needs a look, then a time-of-day view, with no support-level or verbal-cue counts on the screen. This replaces the chart-first layout above and Decision 2 (fixed-sentence Highlights). The owner sees it, and chooses who else can (R8.13, already in the specs).

How the mockup differs from her description, because of the product-safety rules (`product-safety.md`):
- **No "sundowning", no "irritability", no cause.** The evening card says what was recorded and "This does not show why it happens". We never state a cause or a condition.
- **"Tips that worked"** reads "she was calmer afterward 3 times, seen together". It does not say the tip caused it.
- **"Negative" items** are titled "Needs a look" and described neutrally. The one idea is a **Suggestion** with a source and an uncertainty line, and it opens Schedule as a proposal. Nothing changes until the owner confirms (and it is written to the audit log).
- Every AI text carries her label "This is suggestive and AI generated, not medical advice", plus the trend note.
- Declined tasks are shown as her choices, and the screen never combines support levels into one number.

Open points for Yash and Nishita:
- **Data.** "All the data collected" goes beyond OD-43 (counts and tags only; weekly summary only). It would include notes and moments. Same decision as option A or B above, and larger.
- **Scheduling suggestions.** OD-43 keeps planning suggestions at P1. The "Review this in Schedule" button is one narrow case of it.
- **Fallback.** With AI off or failing, the page needs a non-AI version (the fixed-sentence Highlights and the time-of-day bars).
- **Time of day.** The three bands (6 am to 12 pm, 12 to 5 pm, 5 to 9 pm) are my example. The task groups come from the routine, so the bands must match them.
- **Tab name.** The mockup says "Trends". The app calls the tab "Progress".
- A red-flag match shows the escalation notice above everything else on the page.

