# Fictional person pack (draft v1, for Nishita to edit)

**Everything here is invented.** No real people, places, phone numbers or records. Phone numbers use the 555-01xx range, which is reserved for fiction.

**How this works:** you edit this page (or tell me the changes in chat). Yash turns the approved version into the demo data (`seed/`) and the `npm run demo:reset` command. This draft follows the structure in the design ("Persona structure"). Due: Nov 26.

**Why these challenges and this week.** See Section 1. Draft v2, after your answers of 2026-11-25.

## 1. Your answers, the evidence, and what is left
### Applied from your reply
1. **Errand:** the "Stroll & Purpose" errand is now **a walk to the corner store for his newspaper at noon**. It keeps the purpose, the routine, the heat and the hearing. It drops the bank, which echoes your family. I could **not** find a study that ranks errands by how common they are. The Alzheimer's Association has caregiving pages on wandering, on driving and on managing money, so going out is a recognized theme. A newspaper run is a familiar-routine errand. It is not a measured one. The scenario name stays.
2. **Four people:** yes.
3. **The week:** the first two days are hard, the third is neutral, and the last three are better (Section 5). Yesterday keeps two small bumps (a walk postponed in the heat, a bath declined when he was tired), because the handoff story (journey J3) needs a postponed task and a declined task. It reads as better, not perfect.
4. **Hal as is,** checked against research (below).

### How common are Hal's challenges? What I could verify
Everything here comes from abstracts and pages Kiro read. Suchith's review has no prevalence numbers.
| Challenge in Hal's week | What I found | Strength |
|---|---|---|
| Behavior changes in general | A 2015 BMJ review (Kales, Gitlin, Lyketsos) lists agitation, depression, apathy, repetitive questioning, psychosis, aggression, sleep problems and wandering, and says one or more will affect nearly all people with dementia over the illness. | Review. Good for "common" |
| How many at once | In a 2026 trial the people receiving care averaged 6.4 behaviors (SD 2.8) in their caregivers' reports. Hal's checklist has eight situations, and this week's taps show three of them. | One trial. Volunteers, 83% White |
| Repeated questions | Named in the review above. No number found. | Named only |
| Late-day restlessness | The Alzheimer's Association describes confusion from dusk through night. Suchith's review: no agreed definition and no trial, and one review gave a range of 1.6% to 66%. | Described, not measured |
| Bath time | A 2020 review of studies on resistance to personal care: 8 of 30 were about bathing, and 28 were in long-term care. | Studied, no prevalence |
| Sleep, up at night | Named in the review above. | Named only |
| Wanting to go out | Alzheimer's Association pages on wandering and driving. No number found. | Named only |
| Hearing aids out, missed meals | Not checked. | Not verified |

**Who the caregivers are.** In that 2026 trial, 65% of caregivers were spouses, 82% were women, the average age was 64, and 87% lived with the person. Hal's circle is two adult children, a granddaughter and an aide. That is a common setup, but it is not the most common one in that sample. See question A.

**Stage.** I did not set a disease stage for Hal, and the app never names one. A caregiver's checklist should not depend on a stage the system cannot know.

### Questions left
- **A. Who is the main caregiver?** Option 1 (current): Maria, his daughter, is the owner who fills gaps and is on call at night. Option 2 (reflects the trial sample): Hal's wife **Ruth**, 76, is the live-in owner and on call at night. Tom, Nora and Denise stay. Ruth lives and the late-wife line goes. I'd pick **option 2**, because a tired older spouse is the clearest picture of caregiver strain, and it fits your caregiver-first aim. Dementia caregivers lose about 2.4 to 3.5 hours of sleep a week (Suchith's review, not re-checked). The cost is a rename of Maria in a few places. I haven't done it, because you approved Maria and Tom and Nora.
- **B. Bath at 16:30.** The routine puts it in his restless hour. The Alzheimer's Association page on sleep and sundowning suggests scheduling bathing in the morning or early afternoon, when the person is more alert. That makes a good demo: the declined bath, the "what got in the way" answers, and a sourced tip about timing. I'd **keep 16:30** so the demo can show it. The page is read but not yet approved as a library source (OD-9).
- **C. Your tweaks.** You said you have some. Send them any way you like, one line each is fine.

Defaults I kept from before: US English with no ethnic or religious detail, ten tasks, and a medication reminder with no names or doses.

## 2. The people
| Role in the app | Person | Who they are | Their shifts |
|---|---|---|---|
| Person receiving care | **Hal Brennan** (preferred name Hal), 79 | Retired bus driver. Alzheimer's disease, recorded by his clinician. Lives at home with Maria. | n/a |
| **Owner** | **Maria Brennan**, 52 | His daughter. Runs the care circle and the settings. Covers the gaps and is on call at night. | Fills any gaps |
| **Caregiver A** (family caregiver) | **Tom Brennan**, 49 | His son. Works remotely and covers daytimes. | Most days, 11:00 to 19:00 |
| **Caregiver B** (family caregiver) | **Nora Brennan**, 24 | His granddaughter. Covers evenings. Hal does not always recognize her at first. | Most days, 19:00 to 22:30 |
| **Helper** (professional helper) | **Denise Okafor**, 38 | Part-time aide. Sees fewer profile fields. | Most days, 7:00 to 11:00 |
| Clinician (P1 login, fictional) | **Dr. Anita Patel** | His primary care doctor. | n/a |

## 3. Profile (the four groups)
"Helper sees" means Denise can read it. "Guidance" means the field can personalize a guidance card (OD-29), and the owner can turn it off.

### Identity and connection
| Field | Text | Helper sees | Guidance |
|---|---|---|---|
| Preferred name | Hal | Yes | Yes |
| What matters to me | I like having a job to do. Please ask me, don't tell me. I drove a bus for 31 years and I like being on time. | Yes | Yes |
| Relationships | Maria (daughter), Tom (son), Nora (granddaughter). His wife, Ruth, died eleven years ago. | Yes | No |
| Languages | English | Yes | Yes |
| Interests | Buses and old routes, old swing songs, his tomato plants, sorting coins | Yes | Yes |
| Meaningful roles | Keeper of the family schedule. Waters the tomatoes every morning. | Yes | Yes |

### Daily support
| Field | Text | Helper sees | Guidance |
|---|---|---|---|
| Routine | Up at 7:00, bed at 9:00. Garden before lunch. Rests after lunch. | Yes | Yes |
| Meals | Likes oatmeal at breakfast. Eats best when the plate is set in front of him and someone sits with him. Drinks more when handed a glass. | Yes | Yes |
| Mobility | Walks without a cane. Steadier with a hand near his elbow on uneven ground. | Yes | Yes |
| Communication | Speak on his right side. Face him. Short sentences, one thing at a time. | Yes | Yes |
| Hearing and vision | Hears less in his left ear. Hearing aids go in and out, often removed. Reading glasses. | Yes | Yes |
| Heat | Gets tired and unwell faster in midday heat. Prefers outings before 10:00 or after 16:00. | Yes | Yes |
| Enjoyed activities | Songs, coins, tomatoes, short walks, looking at bus photos | Yes | Yes |

### Known context
| Field | Text | Helper sees | Guidance |
|---|---|---|---|
| Past distress | Noisy rooms. Being rushed. Being corrected about the date. Bath time when he is tired. | Yes | Yes |
| Late-day pattern | Restless between 16:00 and 18:00. | Yes | Yes |
| Possible needs to check | Hungry, needs the toilet, hearing aids out, a loud TV | Yes | Yes |
| What has helped | An old song. A cup of tea on the porch. Letting him pick between two choices. ("Asking about his buses first" is added from a handoff on day -4, source: handoff.) | Yes | Yes |
| Dislikes | Being called "sweetie". Being talked about as if he is not there. | Yes | Yes |

### Strengths and goals
| Field | Text | Helper sees | Guidance |
|---|---|---|---|
| Choices he can still make | Which shirt (between two). Oatmeal or toast. Walk now or after lunch. | Yes | Yes |
| Tasks he enjoys | Sorting coins. Watering tomatoes. Setting the table with a cue. | Yes | Yes |
| A good day | "Tomatoes watered, a walk, a song, and nobody rushing me." | Yes | Yes |

### Care instructions (from the care team, shown read-only)
| Field | Text |
|---|---|
| Source label | Entered from clinician or care team |
| Appointments | Dr. Patel's office, every 3 months. Next visit in three weeks. |
| Dietary | Soft foods at dinner. Plenty of water through the day. |
| Care contacts | Dr. Patel's office 555-0142. Pharmacy 555-0177. Maria 555-0123. |
| Medication | See the care team's list (reference only). No names or doses in this demo. |

## 4. The routine (10 tasks)
| Time | Group | Task | Usual caregiver | Notes |
|---|---|---|---|---|
| 7:30 | Morning | Wake up and wash up | Denise | Hygiene support |
| 8:00 | Morning | Breakfast | Denise | Meal |
| 8:30 | Morning | Morning medication reminder | Denise | **Medication-related.** Reminder only. A family caregiver can verify |
| 10:00 | Morning | Garden time | Denise | Waters the tomatoes |
| 12:00 | Afternoon | Lunch and water | Tom | Meal |
| 15:00 | Afternoon | Walk, 15 minutes | Tom | **Recommended by Dr. Patel** (Section 6) |
| 16:30 | Afternoon | Bath or wash up | Tom | Preferred time after his tea |
| 17:30 | Evening | Dinner | Tom | Meal. Soft foods |
| 18:15 | Evening | Songs and coins | Tom | Calm activity for the restless hour |
| 21:00 | Evening | Bedtime routine | Nora | Hearing aids out, lamp on |

## 5. A week of history (the six days before the demo)
Days are relative to the demo day, so the reset command always lines them up. **The arc:** days -6 and -5 hard, day -4 neutral, days -3 to -1 better. Support level appears only on completed tasks and on "needs follow-up" (OD-30). "Choices" are the answers to "What got in the way?" (up to three). Weather and tiredness explain some days, so the entries record facts and make no claim about why a day went well.

| Day | Task | Status | Support level | Note | Recorded by |
|---|---|---|---|---|---|
| -6 | Garden time | Completed | Verbal cue or reassurance | Forgot where the can was | Denise |
| -6 | Walk, 15 minutes | Postponed | none | Tired after lunch | Tom |
| -6 | Bath or wash up | Declined | none | Said "not now". Choices: Tired, Too noisy | Tom |
| -6 | Dinner | Completed | Verbal cue or reassurance | Ate about half | Tom |
| -5 | Garden time | Completed | Verbal cue or reassurance | | Denise |
| -5 | Walk, 15 minutes | Not attempted | none | Rain | Tom |
| -5 | Bath or wash up | Declined | none | Choices: Tired, Not interested | Tom |
| -5 | Dinner | Declined | none | Not hungry. Choices: Not interested | Tom |
| -4 | Garden time | Completed | Verbal cue or reassurance | | Denise |
| -4 | Lunch and water | Needs follow-up | Verbal cue or reassurance | Drank little. Offer water often | Tom |
| -4 | Walk, 15 minutes | Completed | Verbal cue or reassurance | Short, rested twice | Tom |
| -4 | Bath or wash up | Completed | Partial physical assistance | TV off, tea first. Help with shirt buttons | Tom |
| -4 | Dinner | Completed | Verbal cue or reassurance | | Tom |
| -3 | Garden time | Completed | Independent | | Denise |
| -3 | Walk, 15 minutes | Completed | Verbal cue or reassurance | Enjoyed the porch | Tom |
| -3 | Songs and coins | Completed | Independent | Sang along | Tom |
| -3 | Bath or wash up | Completed | Verbal cue or reassurance | TV off, tea first | Tom |
| -3 | Dinner | Completed | Independent | Ate well | Tom |
| -2 | Garden time | Completed | Independent | First ripe tomato | Denise |
| -2 | Bath or wash up | Completed | Verbal cue or reassurance | | Tom |
| -2 | Dinner | Completed | Independent | | Tom |
| -1 | Garden time | Completed | Independent | | Denise |
| -1 | Songs and coins | Completed | Verbal cue or reassurance | | Tom |
| -1 | Walk, 15 minutes | Postponed | none | Hot afternoon. Carried over | Tom |
| -1 | Bath or wash up | Declined | none | Said "not now" and was tired. Choices: Tired, Too noisy | Tom |
| -1 | Dinner | Completed | Independent | | Tom |

- **Per-task history for the Progress screen:** *Garden time* goes verbal, verbal, verbal, independent, independent, independent. *Bath or wash up* goes declined, declined, partial physical, verbal, verbal, declined. This shows why a single number would mislead.
- **One "Not enough entries" state:** *Songs and coins* has only two entries.
- **Medication:** each morning has a scheduled reminder. On day -1 Maria verified one. No doses are shown.
- **Day -4 handoff:** Tom ticks "add to profile": "Hal settles faster when asked about his buses first." It reaches the profile with the source "handoff".

### Behavior taps and good moments this week
| Day | Time | Button or tag | What happened (plain words) | Things I checked | Outcome |
|---|---|---|---|---|---|
| -6 | 16:20 | Repeated questions | Asked "Where's Maria?" five times in ten minutes | Needs: company | Calmer after a short answer and a cup of tea |
| -6 | 16:35 | Distress during hygiene | Said "not now" at the bathroom door | Body: tired. Surroundings: loud TV | About the same |
| -5 | 03:10 | Sleep or late-day changes | Up in the night, looking for his keys | Body: needs the toilet | Went back to bed after Maria sat with him |
| -5 | 17:10 | Sleep or late-day changes | Paced the hall and said he had to "get the 5:15" | Body: hungry. Surroundings: loud TV | Calmer after the TV went off and a snack |
| -5 | 18:40 | Repeated questions | Asked what time dinner was, again and again | Needs: company | About the same |
| -4 | 16:25 | Repeated questions | Asked where Maria was | Tom asked about his buses first | Calmer |
| -4 | 18:30 | Enjoyable activity (good moment) | Sorted coins and sang two verses | | |
| -3 | 11:40 | Felt close (good moment) | Showed Tom how he ties up the tomato plants | | |
| -2 | 10:45 | Felt close (good moment) | Handed Denise the first ripe tomato | | |
| -2 | 17:20 | Repeated questions | Asked where Maria was | Tom asked about his buses first | Calmer |
| -1 | 14:20 | Felt close (good moment) | Told Tom the whole route of his old bus while looking at a photo of it | | |
| -1 | 16:35 | Distress during hygiene | Said "not now" and shook his head at the bathroom door | Body: tired. Surroundings: loud TV | About the same. Offered again later, he declined |
| -1 | 19:05 | Successful reassurance (good moment) | Nora said "Your granddaughter, Nora", and he smiled | | |

**By day:** the two hard days have two and three concern taps and no good moments. The neutral day has one of each. On the better days the good moments match or outnumber the concern taps (0 and 1, 1 and 1, 1 and 2). The entries record what happened and make no claim about why.

One full record for the example (day -1, 16:35):
- **Before:** Tom said it was bath time. The TV was loud and he had just woken from a nap.
- **What happened:** Said "not now" and shook his head at the bathroom door.
- **After:** Tom turned off the TV and offered tea first. He said "after my tea," then said no again later.
- **Things I checked:** Their body: tired. Their surroundings: loud TV. Clinician reminder shown.
- **Tip tried:** a calm question, a choice of two times (from the approved card). **Outcome:** about the same.

## 6. Doctor-recommended items (R13)
| Kind | Item | Recommended by | Status |
|---|---|---|---|
| Activity | Walk, 15 minutes, in the afternoon | Dr. Patel, 20 days before the demo | Confirmed by Maria |
| Respite session | Twice a month, a visiting companion for a few hours | Dr. Patel, 20 days before the demo | Confirmed by Maria |
| Medication reference | Read-only. See the care team's list. | Dr. Patel | Seeded, read-only (OD-35 cut 3) |

## 7. One handoff (yesterday, Tom to Nora)
Submitted at 18:55. It covers the day shift for J3.
| Field | Text |
|---|---|
| Coverage | Tom, 11:00 to 19:00. Next: Nora, 19:00 to 22:30 |
| Good moments today | "Felt close": told Tom the whole route of his old bus while looking at a photo of it |
| Completed care | Lunch and water. Garden time with Denise. Dinner |
| Exceptions | Walk postponed (hot afternoon). Bath declined (he said "not now" and was tired) |
| Observation highlights | Restless around 16:30. Settled after tea and a song |
| Incidents and response | Bath time: loud TV, tired. Tom turned off the TV and offered tea. Linked ABC record |
| Next-shift priorities | Offer the bath again tomorrow before tea. Check hearing aid batteries |
| Add to profile (ticked by Tom) | "Bath goes better with the TV off and tea first." |

**What Nora sees at the start of her shift**
- **Carried over (to-do):** Walk, 15 minutes (postponed). It is cooler after 19:00, so a short one then if he is up for it.
- **For information:** Bath declined yesterday. Offer again, with the TV off and his tea first.
- **Follow-up:** Check hearing aid batteries.
- **"Who is with me next" card** (for Hal to see before the change): Nora, your granddaughter. She is coming at 7 tonight. She will have dinner with you. Placeholder photo, not a real picture.

## 8. Intake answers
**Essentials** (the app works once these are submitted, R15.7)
| Section | Answers |
|---|---|
| Identity and connection | Same as Section 3 |
| Daily support | Same as Section 3 |
| Hearing and vision | Left ear weaker. Hearing aids often removed. Reading glasses. Speak on the right, face him |
| Stressful situations | Checked: repeated questions, bath time, late-day restlessness, wants to go out at risky times, hard to hear each other, sleep, meals, new people. (Situation list in Section 9) |

**Later** (can be finished later)
| Section | Answers |
|---|---|
| Strengths and goals | Same as Section 3 |
| Care instructions | Same as Section 3 |
| Availability | Maria: fills any gaps, on call at night. Tom: most days 11:00 to 19:00. Nora: most days 19:00 to 22:30. Denise: most days 7:00 to 11:00. Limits: Nora cannot do overnights. Tom needs one afternoon a week for work calls |

**Consent (set at setup):** care coordination on. Personalized guidance on. AI assistance **off**.

## 9. Situations list (for the intake and the bar)
This is a starter for your task 7.2. The wording is yours (OI-13). Tag names are the existing ones.
| Situation (caregiver wording) | Bar button it suggests | Reason shown to the owner |
|---|---|---|
| Asks the same question again and again | Repeated questions | Suggested because you told us the same questions come up again and again |
| Bath or shower time is hard | Distress during hygiene | Suggested because you told us bath time is hard |
| Gets restless or upset late in the day | Sleep or late-day changes | Suggested because you told us evenings are hard |
| Wants to go out, sometimes at risky times | Wandering or exit-seeking | Suggested because you told us he wants to go out at risky times |
| Hard to hear or understand each other | Communication frustration | Suggested because you told us it is hard to hear each other |
| Trouble sleeping or up at night | Sleep or late-day changes | Suggested because you told us sleep is hard |
| Skips meals or eats differently | Changes around meals or activities | Suggested because you told us meals can be hard |
| Taking medication is hard | Medication declined | Suggested because you told us medication can be hard |
| Upset by new people or changes in who is there | Communication frustration | Suggested because you told us new faces upset him |
| Getting dressed is hard | Distress during hygiene | Suggested because you told us getting dressed is hard |

Hal's bar (5 concern, 3 positive): **Repeated questions, Distress during hygiene, Sleep or late-day changes, Wandering or exit-seeking, Communication frustration | Successful reassurance, Enjoyable activity, Felt close.** "Shared a laugh" is available but not on his bar.

## 10. The live demo moments (today)
- **12:15, the outing.** Hal says he wants to walk to the corner store for his newspaper. It is hot. Tom opens help and picks "Wants to go out at noon". The card suggests: acknowledge the goal, offer a real choice ("get it now, or go after 16:00 when it is cooler"), face him and speak on his right. This is the "Stroll & Purpose" scenario.
- **16:35, the bath.** Tom taps "Distress during hygiene". The safety check shows no danger. He ticks "tired" and "loud TV". A tip from an approved source may suggest trying a time of day when he is more alert, such as morning or early afternoon (the Alzheimer's Association sleep and sundowning page). Tom taps "I tried this" and answers "about the same". Maria later moves the bath to 13:30 in the routine. This is an explicit save (R4.14), so the plan shows how it is edited.
- **Evening:** Nora's shift. The bedtime routine needs a verbal cue. She records it.

## 11. Next
When you've edited this, I'll pass it to Yash for the seed data. Section 9 is the starter for your table (task 7.2). The red-flag rules and scenario cards are separate and come after.
