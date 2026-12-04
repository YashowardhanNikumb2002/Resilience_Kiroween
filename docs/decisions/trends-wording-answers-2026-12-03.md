# Trends screen wording: Nishita's answers (2026-12-03)

Answered on `docs/review/trends-wording-2026-12-03.html` (PR #19), with Yash. Kiro applied what was clear and left the rest for her. Only Nishita approves exact wording.

## What was applied (PR #19)

| Her answer | Done |
|---|---|
| A task that got done is called **completed** | The AI prompt now says "completed" (and "incomplete" or "did not happen" for the others). The check that rejected "completed" in AI text is removed. "Went ahead", "period", "was part of" and "missed" stay rejected. |
| Days covered, and "the weeks before": **keep** | No change. |
| Line at the end of Times of day: *"This is only to show when thing happened, it does not explain causes."* | Now **"This is only to show when things happened. It does not explain causes."** Kiro fixed "thing" to "things" and the comma to a full stop. She confirms. |
| Show how much changed in **percent** | Kept. A code-found pattern may now compare two percentages in one sentence, as in her own sentence about Friday (the one-number-per-sentence rule is lifted for those sentences only; code checks both numbers). |
| Summary: "Mornings and evenings seem to suit Hal." Suit Hal for what? | The AI is told the closing line must say what it is about, for example "Mornings and evenings seem to be the steadier times for Hal." It may not write that something "suits" Hal without saying for what. |
| Warm moments, choices, Friday sentences | Her wording is now the example the AI copies. |
| Fixed lines for AI off: **keep** | No change. |
| The AI never names a medication task: **keep**. Banned words: **keep**. | No change. |
| Which screen she liked: **both** | Recorded. |

## What was not applied, and why (round 2 page)

| Her answer | Why it waits |
|---|---|
| Pattern line and Times of day line: "grammatically not sound" | She gave no wording. Kiro has proposed options on the round 2 page. |
| After-tip note: "...as it helped before, may not work every time." | "Helped" states that the tip caused the calm moment. The app must never say or imply that (R7.11, product safety). Options on the round 2 page. |
| Meal card: she wants both "Maybe morning lunch and water can work better" and, in her next answer, only the care team line | The two answers differ. She chooses. |
| "...may suit Hal better during that time" | The app never uses better or worse, even about a time of day. |
| "Completed" for the AI, but she kept the fixed lines that say "done" | The screen would say both. She chooses. |
| Her example weekly and monthly summaries, and her "What might need a change" examples | They describe appetite, hydration, music, mood, sleep, pills, and ideas such as an audiobook or herbal tea. The AI may only say what caregivers recorded, never comments on medication or timing, and gives an idea only from the caregivers' own pattern or an approved source. Used for tone only unless she says otherwise. |
| Notes: send them to the AI, names removed | A design and privacy change (requirement R8.20, OD-46 option B, the provider's terms). Not built. Proposed safeguards are on the round 2 page. |

## Her answers, as sent

```
done_word => completed
time_span_words => keep
weeks_before => keep
times_caveat => change: This is only to show when thing happened, it does not explain causes.
after_tip_note => change: This may be worth keeping in mind as it helped before, may not work every time.
numbers_in_words => percent
summary => change: what's the context: "Mornings and evenings seem to suit Hal." suit Hal for what? please keep in mind context, purpose of app and its features when analyzing data.
well_moments => change: Warm moments together. Hal had good moments like closeness or enjoyment throughout the day. Evenings may be a good time for connection.
well_choices => change: Hal chose not to do some afternoon and evening activities, and those choices were respected.
change_walk => change: Walk, 15 minutes often did not happen in the afternoon. Since mornings seem steadier, 15 minutes walk may suit Hal better during that time.
change_meal => change: Lunch and water often did not happen in the afternoon. Maybe morning lunch and water can work better. Consider mentioning this to the care team if it continues.
pattern_change => change: grammatically not sound
pattern_day => change: On Friday, November 27, far more tasks than usual seem not to have happened. About 80% were not done that day compared to 8% incomplete tasks on earlier Fridays.
times_of_day => change: grammatically unsound, sentence structure incorrect.
fixed_done, fixed_choice, fixed_open => keep
notes => names_removed
meals_rule => change: Pattern noticed, {task} is not happening often. Consider mentioning this to the care team.
medication_rule => keep
banned_words => keep
which_screen => both
anything_else => Notes are important part of data. Be it in handoffs or any other place of the app, they need to be included in the AI. without names or any identifiers. This data will help make sense with the choices made, or like the simple data of task completed. Hand of notes would make the data completed in the shift make more sense.
```

## Her own examples (my_summary, my_well, my_change), as she wrote them

These are tone examples. They describe a fictional person in more detail than the app records (see the table above).

### my_summary

```
Option 1 (Weekly — Steady & Reassuring)

She had a very steady, comfortable week at home with her daily routines going smoothly. Her appetite and hydration remained consistent, and she seemed to especially enjoy our afternoon walks and listening to music. Overall, her mood has been bright, calm, and content all week.

Option 2 (Weekly — Activity & Engagement Focused)

He had a great, active week around the house. He stayed engaged with daily puzzles and reading, kept up well with his meals and medication reminders, and rested comfortably most afternoons. There were no disruptions to his routine, and he remained in good spirits throughout the week.

Option 3 (Monthly — Big-Picture Trend)

Over the past month, she has settled into a very peaceful and predictable rhythm at home. Her energy levels, sleep, and appetite have all stayed steady, with plenty of good days spent enjoying light activities and familiar shows. Overall, she has been comfortable, well-rested, and in great spirits.

Option 4 (Monthly — Short Family Update)

It has been a smooth, positive month for him at home. All daily care tasks, meals, and light errands went without a hitch, and he has been noticeably more relaxed and cheerful during our afternoon visits. Everything continues to go well with his day-to-day routine.
```

### my_well

```
• Smooth Morning Routines

She woke up well-rested and moved through breakfast and getting dressed without any rush or frustration. Having her favorite music playing in the background seemed to keep her relaxed and in great spirits.

• Consistent Appetite and Hydration

He finished almost all of his lunches and drank plenty of water throughout the week. Offering smaller, familiar snacks in the afternoon worked really well to keep his energy up.

• Enjoying Afternoon Walks

They looked forward to stepping outside for fresh air almost every afternoon. Those short walks helped lift their mood and made it easier for them to settle down for rest later on.
```

### my_change

```
• Evening Wind-Down

	• Task: Getting ready for bed and settling in for the night.

	• What happened: She seemed a little restless after dinner a few evenings this week and took longer than usual to fall asleep.

	• Gentle idea: Try dimming the lights and switching to a quieter activity, like listening to an audiobook or having herbal tea, about 30 minutes earlier.

• Afternoon Medication Reminders

	• Task: Taking mid-afternoon pills.

	• What happened: He was occasionally absorbed in watching TV and seemed caught off guard or mildly annoyed when interrupted for his reminder.

	• Gentle idea: Pair the reminder naturally with an afternoon snack or cup of tea during a commercial break so it feels like part of a relaxing routine.

• Lunchtime Meal Prep

	• Task: Eating a full midday meal.

	• What happened: They lost interest halfway through larger plated meals a couple of times, leaving quite a bit untouched.

	• Gentle idea: Serve smaller portions on a smaller plate, or offer finger foods that are easier to eat at a comfortable pace.
```

## Round 2 (same day, `docs/review/trends-wording-round-2-2026-12-03.html`)

Her answers, as sent:

```
pattern_change => other: Afternoon tasks being left incomplete seem to be more common lately, with about 45% not happening recently in comparison with the weeks before, which was 20%.
times_of_day => B
summary_closing => keep
after_tip => B
meal_card => C
better_word => B
completed_fixed => completed
examples => tone
notes_rules => keep
notes_start => all
```

What was done (PR #19, prompt v17):

| Answer | Done |
|---|---|
| Pattern line: her own sentence | It is the example the AI copies. Live: "Afternoon tasks seem to be left incomplete more lately: about 45% did not happen, compared with 16% before." The AI changes the numbers to the real ones. |
| Times of day: B | "The afternoon had most of the hard moments and incomplete tasks. The evening had most of the good moments." is the example. Her caveat line follows it. |
| Summary closing line: keep | No change. |
| After-tip line: B | The grey line now reads "A calmer moment followed this tip before. It may not work every time." (fixed text, not AI text). |
| Meal card: C | A meal or rest card reads "{task} is not happening often." and the care team line **without** "if it continues". The line for medication and clinician tasks is unchanged. No time idea for a meal. |
| The walk idea: B | "Mornings seem steadier, so a morning time may be a good fit for {task}." is the example. The AI never writes "better". |
| Fixed lines: completed | "3 of the 5 tasks recorded were completed." The fixed lines are back to "completed". |
| Examples: tone only | No change. |
| Notes: keep the safeguards, all notes | **Not built.** Recorded as her decision, see below. |

Also added by Kiro: a change over time now names its start date ("seen from Saturday, November 21"), as an unusual day does, so "starting Saturday" is not ambiguous.

## Decision: notes in the AI (Nishita, 2026-12-03)

She approved the six safeguards on the round 2 page and chose **every note in the app from the start**: task notes, "something else" notes, the written fields of "Log a moment" and handoff notes. The safeguards:

1. Only when the owner turned on AI assistance (OD-29, R2.6).
2. The person's name, the members' names and any names in the profile are replaced before sending.
3. A note that still looks like it has a name, a number, an email or a phone number is not sent.
4. The AI may use what a note says but never quotes it.
5. Every sentence still passes the same wording checks.
6. The team checks the AI provider's terms for health notes first.

This changes R8.20 ("SHALL NOT send free-text notes") and OD-46 option B, so it needs a requirement change, the provider check (HC-9) and a build. It is not built. Open for Yash and Suchith: where the replacement list comes from, what happens to the saved summary (a sentence that came from a note is stored), and how a sentence that came from a note is shown as **Recorded**, **Pattern noticed** or **Suggestion**, because the entries behind it cannot be counted the way structured entries can.

## Round 3 (live, same day, said by Nishita to Yash)

| What she said | Done (PR #19, prompt v19) |
|---|---|
| Header: "a summary of {time period}" | The summary card is titled by code: "A summary of this week", "A summary of the last 14 days", "A summary of the last 30 days". |
| "Warm moments together": change "different times of" to "throughout" | The AI writes "throughout the day", and "different times of day" is rejected like "period" and "went ahead". |
| "What is 'steady' referring to? If a word is going to be used, let's have context attached to it." | A sentence that says steady, steadier or settled must also say in terms of what: tasks, moments or routines. Live: "Mornings and evenings were steadier, with many tasks completed and good moments, while afternoons had more hard moments and tasks that did not happen." The closing line reads "...the steadier times for Hal's tasks and moments", and the walk idea reads "Mornings had more completed tasks and fewer hard moments, so a morning time may be a good fit for {task}." A title is too short to carry this, so titles are exempt. |
| Friday, November 27: "none of the tasks could be completed" | When every task that day was incomplete, the sentence must read "On Friday, November 27, none of the tasks could be completed." The check rejects any other wording for that case. Kiro noted that "could" says more than the records do: some of those tasks were declined by choice, which is not "could not". Her wording is used. She can change it to "none of the tasks were completed". |
| "Something else": same, add context. Then: "The term something else is from the data provided by the user. More data could be found from the user itself. My wording is not required." | **Applied (PR #19).** "Something else" is what the caregiver chose when no reason fit, so the screen now shows the caregiver's own note from that entry beneath it, with who wrote it and when, for example: Something else, "Was waiting for a phone call from a friend and did not want to leave the house." Ruth, Thu, Dec 3. Up to 3 notes, newest first, then "N more notes in the entries". The note also shows under each entry in "See the entries". Where no note was written, the card still says only "Something else". The note is read by the screen only. It is never in the facts and never sent to the AI (R8.20 is unchanged). |

Also: the sentence "{task} is not happening often." is now written by code for a meal or rest card, so the AI cannot move it to another card (a live run put it on the walk).
