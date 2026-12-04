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
