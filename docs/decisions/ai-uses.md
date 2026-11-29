# Where AI is used in Resilience (Nishita, 2026-11-28)

**Status:** product intent from Nishita on 2026-11-28, for Yash and Suchith to plan. All of it is **P1**: it starts only after J1 works end to end, and only once the team has chosen an AI provider (not chosen yet, OI-6). Nothing here changes the P0 build. Yash assigns a decision number and puts it into the specs.

## Nishita's words

> AI would be used behind the scenes to take into consideration all the data that had been collected every time a person uses the app, be it tasks or anything. It would be used to create trends/progress dashboard and make suggestions during scheduling or task planning.

> Use it to draw summaries weekly based on how the users have entered data into the app. Could make suggestions or point out significant data interferences. It would be accompanied by this text: "This is suggestive and AI generated, not medical advice"

## The three uses

| # | Use | What it reads | What it gives | Where it fits now |
|---|---|---|---|---|
| 1 | **Trends and progress dashboard** | Everything caregivers recorded: tasks and support levels, observations, good moments, handoffs | Help describing the trends on the progress screen | R8 progress overview. The trends are rule-based today |
| 2 | **Suggestions while planning tasks and schedules** | The intake, the live profile, recent records, availability | Suggested tasks or schedule changes | R15.3 and R15.4 suggested plans. The owner approves each one (`plan-edit-rights.md`) |
| 3 | **Weekly summary (new)** | The week's records | A short summary of the week, suggestions, and any significant changes in the data | New. It sits on the progress screen, once a week |

"Significant data interferences" (Nishita's words) is read here as **notable changes or patterns in the week's data**, such as more support used on one task, or a new time of day when hard moments happen.

## The label (Nishita's wording)

Every AI-written summary, suggestion or trend description shows this text with it:

> This is suggestive and AI generated, not medical advice

Nishita approved this exact wording on 2026-11-28. It goes in `src/content/standard-texts.ts` as a new constant. It is in addition to the standard guidance disclaimer, which still shows on guidance responses (R7.10).

## Rules that still apply (product-safety steering)

- **Opt-in.** AI runs only for circles where the owner turned on "AI assistance" at setup (OD-29). Otherwise nothing leaves the app, and the progress screen keeps its rule-based trends.
- **Labeled.** AI output is a **Suggestion** or a **Pattern noticed**, never **Recorded**. A pattern links to the entries it is based on (R8.2).
- **No diagnosis, cause or stage.** "Observed together", never "caused by". No decline wording, no single overall score, and support level stays per task (R8.5, OD-32).
- **No medication.** Nothing about doses, timing or missed doses (S-4).
- **Red flags first.** If the week's records match a red-flag rule, the urgent notice shows above the summary.
- **Nothing changes on its own.** Suggestions are proposals that the owner approves or changes. The approval is written to the audit log.
- **Honest when data is thin.** Below the minimum entries (3 per period), no summary claims a trend.

## Kiro's suggestion for building it (Yash decides)

Keep the numbers rule-based, as today. Let AI write only the words of the weekly summary from those numbers and the linked entries. Every figure then stays checkable, the rule-based trends are the fallback when AI is off or fails (like R7.13 for guidance), and the property tests on trends keep working. The wording rules (`scripts/lib/wording.mjs`) should run on the AI text before it is shown.

## Open for Yash

1. A decision number and the spec rows: R8 for the dashboard, R15.3 and R15.4 for planning, and a new row for the weekly summary.
2. The AI provider (OI-6) and its terms (HC-9), plus what is sent: only the circle's records, and never names beyond the preferred name.
3. Whether the weekly summary fits before Dec 4, or is described as roadmap in the demo.
