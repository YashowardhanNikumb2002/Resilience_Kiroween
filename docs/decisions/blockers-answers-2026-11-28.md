# Nishita's answers to the blockers pack (2026-11-28)

**Status:** Nishita answered in a click-to-select review form on 2026-11-28 (evening). "Approved" means she chose Keep. Her own wording is marked as hers. Where she asked a question or asked for a change without wording, the row is **open** and says what Kiro proposes. Nothing marked open ships yet.

## Approved: build now

**Onboarding (task 1.7, Suchith).** Exact texts for `ONBOARDING_SECTION_TEXT`, one line per paragraph:

*Understand change*
> Alzheimer's changes the brain over time. It can affect memory, words, daily routines, judgment and feelings. The person may ask the same question again, lose track of time, or find a familiar task hard. Some days are better than others, and for some people late afternoon and evening are harder.
> These changes are part of the condition. They are not the person being difficult, and they are not something you did wrong.
> Much stays: their likes, their history, their humor, and the need to feel safe, useful and respected. Feelings often last longer than the memory of what happened.
> A slow change over weeks is worth writing down and sharing with the care team. A sudden change is different. New confusion, a fall, or a big change from their usual self means contacting their clinician right away.

*Support a choice*
> People living with dementia still want a say in their day. Small choices keep that alive.
> Offer two simple options: "Tea or juice?" "Now or after lunch?"
> Give one step at a time, in short words.
> Wait. It can take longer to understand and answer.
> Ask before you help, especially with bathing, dressing or touch.
> If they say "not now", that is an answer. Try again later, or a different way.
> Try not to argue or correct them when it does not matter. If they say it is 1985, you do not need to win the point. Answer the feeling: "You sound worried. I'm here."
> Always be truthful. You can choose what to talk about, but never trick, threaten or rush them.

- Step titles: "Your role" and "How to use Resilience".
- Tour card "Little i buttons": "Tap an i to see what it is for. You can replay this tour from the menu."
- Tour card "Today" stays as it is.

**Spec rows on #74.** Nishita approves R1.2, R1.9 to R1.11, R2.10, R5.16 to R5.18, R17.5 (tap, or Enter or Space; never hover or focus alone) and R17.6.

**Library (task 7.4).** Two more sources and two more cards. That makes 9 entries, inside the 8 to 15 target. Yash adds them to `content/library/library.json`. Kiro read both pages on 2026-11-28 and wrote the ideas in its own words. The alz.org terms check from #78 covers both pages.

- Source: Alzheimer's Association, "Sleep issues and sundowning", https://www.alz.org/help-support/caregiving/stages-behaviors/sleep-issues-sundowning
  - Summary (paraphrase): Some people living with dementia are more confused from late afternoon into the night. The page suggests a regular daily routine, busier things such as outings and bathing earlier in the day, daylight, a quieter and well-lit evening, soothing activities such as music, photos or a favorite movie, a walk, and talking to the doctor if this continues.
  - Applicability: family caregivers and aides at home in the late afternoon and evening.
  - Limitations: general advice. Sleep problems can have physical causes that need the care team. Medication timing is for the doctor, and the app never suggests it.
- Card "Restless late in the day". Source: sundowning page.
  - Explanation: "Late afternoon and evening can be harder for some people living with dementia. Tiredness, low light or a busy room can add to it."
  - 1: "Plan busier things, like outings and baths, for the morning or early afternoon."
  - 2: "In the evening, turn the TV and noise down and keep the room well lit."
  - 3: "Try something soothing: calm music, old photos, a favorite movie, or a short walk together."
  - Uncertainty: "Not every idea works. That does not mean you did something wrong."
  - Seek help: "If evenings are suddenly much harder, or sleep changes a lot, contact their clinician."
  - Keyword ideas: evening, restless, pacing, late, sunset, night.
- Source: Alzheimer's Association, "Repetition", https://www.alz.org/help-support/caregiving/stages-behaviors/repetition
  - Summary (paraphrase): A person may repeat a question, word or action because they do not remember, or because they are looking for comfort, security or something familiar. The page suggests responding to the feeling, answering calmly even if it is again, not arguing, gentle reassurance, an activity, and written reminders if they still help.
  - Applicability: family caregivers and aides at home.
  - Limitations: general advice. A new or sudden increase needs the care team.
- Card "Asks the same question again". Source: repetition page.
  - Explanation: "Asking again may mean they do not remember asking, or they are looking for comfort and reassurance."
  - 1: "Answer calmly, as if it is the first time. A calm voice and a gentle touch may help them feel safe."
  - 2: "Think about the feeling behind the question, and answer that too: \"Maria is at work. She'll be home at six.\""
  - 3: "If they can still read, write the answer on a note or a calendar where they can see it."
  - Uncertainty: "Not every idea works. That does not mean you did something wrong."
  - Seek help: "If repeating is new, or suddenly much more often, contact their clinician."
  - Keyword ideas: again, same question, keeps asking, repeating, over and over.

**Quick calls.**
- Trend minimum: 3 entries in each period (OI-8).
- Tag names: "Medication declined", "Felt close", "Shared a laugh" (OI-13).
- At least 3 positive bar buttons.
- "What got in the way?" choices: Tired · In pain or uncomfortable · Did not want to right now · The steps were hard to follow · Too noisy or busy · Something else.
- Bar reason: "Suggested because you told us new people or changes in who is there can be hard."
- Plan permission: the owner's "Can edit the plan" permission replaces the 24-hour rule in OD-33 (see `plan-edit-rights.md`).

**Red flags.**
- Urgent line, as already recorded in `oi-1-red-flag-decisions-2026-11-28.md`.
- Phrases instead of broad words, and the built-in lists. Nishita adds: **widen every list further.** Kiro's proposed additions are in the open section below.
- Sudden change from task records, a new record rule: a task that needed independent or verbal-cue support on most recorded days in the last 7 needs partial or full physical assistance today.

## Open: Nishita asked for a change

1. **Notice context and Coordinate care: show them in small pop-up chunks.** Nishita likes the content but finds a full page of text too much. Show it one short chunk at a time, with Back and Next, so caregivers can go back and re-read. She suggests numbering such as "2.1 of 2.4". Kiro proposes 5 chunks (the content stays the same):
   - 2.1 Three parts: before, what happened, after. Write what you saw, not a label.
   - 2.2 The four checks, with "A new or sudden change means contacting the person's clinician."
   - 2.3 The example with Ruth and Hal.
   - 2.4 Tasks and support level. "Support level is not a grade."
   - 2.5 Handoffs, the bar, and "In danger or badly hurt? Call 911 now."

   Suchith: is this cheap with the current step-2 screen? The four saved parts and the database stay the same.
2. **Handoff tour card, Nishita's wording, lightly tidied:** "At the end of a shift, you can add notes on anything you'd like the next caregiver to know before their shift, such as tasks left to do, incidents, changes and good moments." Nishita confirms the tidy.
3. **"A hard moment?" card.** Nishita asked what it is. Kiro explained it in chat and she decides.
4. **"Start with step 1."** Nishita asked where this would go. Kiro explained that the app already makes people do step 1 first, and suggested leaving it out.
5. **Record flag.** In the form Nishita chose Change. Her point is that caregivers log any hard moment, not only behaviors, and fill in the details at the end of the shift, while an emergency gets its notes later. This may differ from the in-person decision (part A of `oi-1-red-flag-decisions-2026-11-28.md`). Yash and Nishita confirm which holds. Kiro's reading: they agree, because a moment saved with "just log it" is still an observation, so the rule covers it.
6. **No match: offer a choice.** The wording stays. Nishita adds: when nothing matches, show the closest existing situations ("Is it one of these?") plus a "None of these" button. Yash: the scenario picker from 4.4 could appear under the fallback text.
7. **"Who is with me next" card.** She dropped "He can help you get ready for bed". Her wording: "He'll be spending some time with you tonight." (from her options "accompanying you tonight" or "visiting/spending some time"). Nishita confirms.
8. **The persona handoff.** She asked what it is. Kiro explained it in chat.
9. **Wider keyword lists. Kiro's proposals, not yet approved:**
   - Sudden change: "not the same", "different today", "came on fast", "out of nowhere", "worse today", "much more confused", "can't do it anymore today"
   - Fall or injury: "took a tumble", "slid off", "found him on the floor", "found her on the floor", "hit the ground", "knocked his head", "knocked her head", "a cut", "is bruised", "swollen"
   - New confusion: "doesn't know me", "didn't know me", "thinks I'm", "talking to people who aren't there", "very muddled", "lost track of where", "can't find the bathroom"
   - Medication: "didn't take his pills", "didn't take her pills", "spat out", "took mine", "took someone else's", "pills on the floor", "gave twice"
   - Unsafe exit: "found outside", "out in the street", "drove off", "took the car", "not in the house", "can't find him", "can't find her"
   - Immediate danger: "turning blue", "not responding", "collapsed", "fit", "smell gas", "very hot to touch"
   - Physical symptoms: "high temperature", "can't keep anything down", "blood in", "not peeing", "very pale", "breathing fast"
