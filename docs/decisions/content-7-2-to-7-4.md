# Content for tasks 7.2, 7.3 and 7.4, and four decisions

**Status:** Nishita answered on 2026-11-27 in a click-to-select review form. "Approved" means she chose Keep. "Needs OK" means she asked for a change without wording, so Kiro wrote a version she has not seen yet. Yash: build from the approved rows now. The "needs OK" rows can use the text below as a placeholder.

The persona pack (task 7.1) is on branch `chore/persona-pack-draft`, now v3. Ruth (wife, 77) replaces Tom (son), and Noah (grandson) replaces Nora (granddaughter). Seed v2 (`feat/seed-v2-routine`) uses the old names and the 24-hour times in its notes, so it needs the swap.

## 7.2 Bar lookup table (`bar_tag_hints`)

| Situation (intake checklist) | Bar button | Reason shown to the owner | Status |
|---|---|---|---|
| Asks the same question again and again | Repeated questions | Suggested because you told us the same questions come up again and again | Approved |
| Bath or shower time is hard | Distress during hygiene | Suggested because you told us bath time is hard | Approved |
| Gets restless or upset late in the day | Sleep or late-day changes | Suggested because you told us late afternoons and evenings are hard | Approved |
| Wants to go out, sometimes at risky times | Wandering or exit-seeking | Suggested because you told us they want to go out at risky times | Approved |
| Hard to hear or understand each other | Communication frustration | Suggested because you told us it is hard to hear each other | Approved |
| Trouble sleeping or up at night | Sleep or late-day changes | Suggested because you told us sleep is hard | Approved (her original wording) |
| Skips meals or eats differently | Changes around meals or activities | Suggested because you told us meals can be hard | Approved |
| Taking medication is hard | Medication declined | Suggested because you told us medication time can be hard | Approved |
| Upset by new people or changes in who is there | Communication frustration | Suggested because you told us new people or changes in who is there can be hard | Needs OK |
| Getting dressed is hard | Distress during hygiene | Suggested because you told us getting dressed is hard | Approved |

## 7.3 Red-flag rules (`red_flag_rules`)

When any rule matches, the approved two-line urgent notice shows first, above everything. Nishita asked for a larger vocabulary in every category, so caregivers' own words are caught. Matching is case-insensitive on the normalized text. Kiro wrote the added phrases, which are marked "needs OK". The category and the rule itself are approved.

Word lists will still miss some phrasing and will match some harmless text. The disclaimer and "when to seek help" stay on every response, and the rules fail closed.

| Category | Kind | Phrases or rule | Status |
|---|---|---|---|
| Sudden change from baseline | keyword | suddenly, all of a sudden, out of the blue, overnight, not like him, not like her, not like them, not himself, not herself, not themselves, not acting right, very different today, different from usual, changed today, much worse, really off | Rule approved. Phrases after "not like her" need OK |
| Sudden change from baseline | record (new, Nishita's idea) | A task that needed independent or verbal-cue support on most recorded days in the last 7 days needs partial or full physical assistance today (a jump of 2 or more levels) | Needs OK (new rule) |
| Fall or injury | keyword | fell, fall, fallen, tripped, slipped, on the floor, can't get up, hit head, hit his head, hit her head, bump on the head, bleeding, cut, bruise, injured, hurt, limping | Approved. Phrases after the first six need OK |
| New confusion | keyword | new confusion, more confused, very confused, doesn't recognize, didn't recognize, can't tell where, doesn't know where, doesn't know who, seeing things, hearing things, not making sense, can't follow | Approved. Phrases after "more confused" need OK |
| Medication concern | keyword | missed dose, skipped dose, forgot pill, forgot medication, double dose, took twice, took too many, extra pill, wrong pill, wrong medicine, unsure if taken, not sure if taken, spit out pill | Approved. Added phrases need OK |
| Unsafe exit | keyword | left the house, went out alone, out the door alone, door was open, can't find, couldn't find, wandered off, missing, got lost, lost outside | Approved. Added phrases need OK |
| Immediate danger | keyword | emergency, can't breathe, not breathing, trouble breathing, unconscious, passed out, fainted, won't wake up, choking, seizure, face drooping, slurred speech, fire, burned | Approved. Added phrases need OK |
| Concerning physical symptoms | keyword | chest pain, severe pain, fever, vomiting, throwing up, very weak, very sleepy, not drinking, hasn't eaten all day | Approved. Added phrases need OK |
| Repeatedly unresolved tasks | record | The same task not completed on 3 recorded days in a row | Approved |
| Escalating support needs | record | The "more support on 3 of the last 5 days" pattern fired for any task in the last 7 days | Approved |
| Record flag | record | Any observation in the last 24 hours tagged sudden change, fall or medication | Approved |
| Safety check | answer | "Is anyone in danger?" answered yes | Approved |

## 7.3 Small wording calls

| Item | Decision | Status |
|---|---|---|
| Minimum entries for a trend (OI-8) | 3 entries in the period. Below that: "Not enough entries to show a trend" | Approved |
| Medication tag (OI-13) | "Medication declined" | Approved |
| "What got in the way?" choices (`not_done_choice` labels) | Tired · In pain or uncomfortable · Did not want to right now · The steps were hard to follow · Too noisy or busy · Something else | Needs OK (she asked for a change) |

## 7.4 Library sources and the two scenario cards

All approved by Nishita on 2026-11-27. The ideas are paraphrased, not copied, and each card shows at most three.

**Sources**
- Alzheimer's Association, "Bathing", https://www.alz.org/help-support/caregiving/daily-care/bathing (read 2026-11-26)
- Alzheimer's Association, "Wandering", https://www.alz.org/help-support/caregiving/stages-behaviors/wandering (read 2026-11-26)

**Card: Wants to go out** (`outing_conflict`). Source: Wandering.
1. Say back what they want in a calm voice. If it is safe, go together.
2. Check the basics first: water, a snack, the toilet.
3. If now is not a safe time, do something with a purpose together, and plan the outing for later.
- Uncertainty line: "These ideas cannot guarantee they will stay safe. If they are missing, call 911."

**Card: A declined task** (`declined_task`). Source: Bathing.
1. Offer a real choice: now or in 15 minutes, a bath or a wash-up. "Let's wash up" can feel easier than "bath".
2. Get the room ready first (warm room, towels and supplies in reach), and give them a part to play, like holding the washcloth.
3. If they still do not want to, stop. Do something calm, like a song, and offer again later. A wash with a cloth in between is fine.

## Decisions

| Item | Nishita's answer (2026-11-27) |
|---|---|
| OD-40 Owner sign-up | Yes, with her reading: a new owner can sign up and create a care circle. Invite-only applies to the other caregivers, whom the owner adds with the one-time link. That matches OD-40 as written, and OD-28 still governs invites. |
| J1 plan: order | Changed. She wants the intake, the behavior-bar screens and the clinician items built **by Nov 30**, not Dec 1 to 3. Yash: please say whether that fits and what it costs. |
| J1 plan: extra cuts if behind | Approved: guidance from the card picker only (typed text later), and fewer progress tiles at first. |
| OD-37 Review rule | Changed. She does not want more text to read. She approves product-owner changes by **seeing the result**: screenshots, a preview link, or a click-to-select review form. She does not read diffs. Yash: please update OD-37 to say so. |
