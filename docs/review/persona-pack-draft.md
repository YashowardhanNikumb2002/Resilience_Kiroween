# Fictional person pack (draft v1, for Nishita to edit)

**Everything here is invented.** No real people, places, phone numbers or records. Phone numbers use the 555-01xx range, which is reserved for fiction.

**How this works:** you edit this page (or tell me the changes in chat). Yash turns the approved version into the demo data (`seed/`) and the `npm run demo:reset` command. This draft follows the structure in the design ("Persona structure"). Due: Nov 26.

**Why these challenges.** Six of Hal's eight checked situations are behaviors (repeated questions, restless evenings, bath time, wanting to go out, sleep, meals). A 2026 trial of a caregiver app reported that the people receiving care averaged about 6 behaviors (6.4; abstract read by Kiro). The 2015 BMJ review lists repeated questions, agitation, sleep problems, wandering and others as common. They are common, which is the point of a demo.

## 1. Seven questions for you
| # | Question | My default |
|---|---|---|
| 1 | **The bank errand.** The "Stroll & Purpose" scenario has Hal wanting to walk to the bank at noon. It is already approved (OD-2), but it echoes your grandfather's story, which you want kept out of the public record. Keep it, or change the errand (post office, bus depot, corner store)? The scenario's point (purpose, heat, hearing) stays the same. | Keep the bank. The demo is fictional and the story is yours to tell or not |
| 2 | **Who plays whom.** The design needs four logins: Caregiver A, Caregiver B, an owner and a helper. Your old draft had Maria and Denise only. I added Tom and Nora so that Caregiver B is a family member who can see the full profile (a helper sees fewer fields). | Four people below |
| 3 | **Name and age.** Harold "Hal" Brennan, 79, retired bus driver. Change anything. | As written |
| 4 | **Background and language.** I kept it general (US English, no ethnic or religious detail). Add detail if you want the demo to reflect a specific community. | General |
| 5 | **How hard the week is.** It has one declined bath, one postponed walk, and some tough evenings, balanced by good moments. Too gloomy or too easy? | Balanced |
| 6 | **Tasks.** About 10, a little over the plan's "about 8". | 10 |
| 7 | **Medication.** One reminder task, no medicine names and no doses. | Reference only |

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
| What has helped | Asking about his buses first. An old song. A cup of tea on the porch. Letting him pick between two choices. | Yes | Yes |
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

## 5. A week of history (the seven days before the demo)
Days are relative to the demo day, so the reset command always lines them up. Support level appears only on completed tasks (R4.6).

| Day | Task | Status | Support level | Note | Recorded by |
|---|---|---|---|---|---|
| -6 | Dinner | Completed | Independent | Ate well | Tom |
| -6 | Bath or wash up | Completed | Verbal cue or reassurance | Two calm prompts | Tom |
| -6 | Garden time | Completed | Independent | | Denise |
| -5 | Dinner | Completed | Independent | | Tom |
| -5 | Garden time | Completed | Independent | | Denise |
| -4 | Dinner | Completed | Verbal cue or reassurance | Asked where Maria was, then ate | Tom |
| -4 | Bath or wash up | Completed | Partial physical assistance | Help with his shirt buttons | Tom |
| -3 | Garden time | Completed | Verbal cue or reassurance | Needed a reminder where the can was | Denise |
| -3 | Songs and coins | Completed | Independent | Sang along | Tom |
| -3 | Bath or wash up | Postponed | none | "After my show." Tried again later | Tom |
| -2 | Dinner | Declined | none | Not hungry. Choices: "Not interested" | Tom |
| -2 | Walk, 15 minutes | Completed | Verbal cue or reassurance | Short, enjoyed the porch | Tom |
| -1 | Garden time | Completed | Independent | | Denise |
| -1 | Songs and coins | Completed | Verbal cue or reassurance | | Tom |
| -1 | Walk, 15 minutes | Postponed | none | Hot afternoon. To do tomorrow | Tom |
| -1 | Bath or wash up | Declined | none | Said "not now." Choices: "Tired", "Too noisy" | Tom |

- **One "Not enough entries" state:** *Songs and coins* has only two entries.
- **Medication:** each morning has a scheduled reminder. On day -1 Maria verified one. No doses are shown.

### Behavior taps and good moments this week
| Day | Time | Button or tag | What happened (plain words) | Four checks ticked | Outcome |
|---|---|---|---|---|---|
| -6 | 16:20 | Repeated questions | Asked "Where's Maria?" five times in ten minutes | Needs: company | Calmer after a short answer and a cup of tea |
| -5 | 17:10 | Sleep or late-day changes | Paced the hall and said he had to "get the 5:15" | Body: hungry. Surroundings: loud TV | Calmer after the TV went off and a snack |
| -3 | 11:40 | Felt close (good moment) | Showed Tom how he ties up the tomato plants | | |
| -1 | 14:20 | Felt close (good moment) | Told Tom the whole route of his old bus while looking at a photo of it | | |
| -2 | 18:30 | Enjoyable activity (good moment) | Sorted coins and sang two verses | | |
| -2 | 03:10 | Sleep or late-day changes | Up in the night, looking for his keys | Body: needs the toilet | Went back to bed after Maria sat with him |
| -1 | 16:35 | Distress during hygiene | Said "not now" and shook his head at the bathroom door | Body: tired. Surroundings: loud TV | About the same. Offered again later, he declined |
| -1 | 19:05 | Successful reassurance (good moment) | Nora said "Your granddaughter, Nora", and he smiled | | |

One full record for the example:
- **Before:** Tom said it was bath time. The TV was loud and he had just woken from a nap.
- **What happened:** Said "not now" and shook his head at the bathroom door.
- **After:** Tom turned off the TV and offered tea first. He said "after my tea," then said no again later.
- **Things I checked:** Their body: tired. Their surroundings: loud TV. Clinician reminder shown.
- **Tip tried:** a calm question, a choice of two times (cited from the approved card). **Outcome:** about the same.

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
| Add to profile (ticked by Tom) | "Hal settles faster when asked about his buses first." |

**What Nora sees at the start of her shift**
- **Carried over (to-do):** Walk, 15 minutes (postponed). It is cooler after 19:00, so a short one then if he is up for it.
- **For information:** Bath declined yesterday. Offer again, with his tea first.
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

## 10. The live demo moment (today)
- **Today at 12:15:** Hal says he wants to walk to the bank. The caregiver (Tom) opens help and types or picks "Wants to walk to the bank at noon". It is hot. The scenario card suggests: acknowledge the goal, offer a real choice ("look at the checkbook now, or plan a cooler time"), face him and speak on his right.
- **Evening:** Nora's shift. The bedtime routine needs a verbal cue. She records it.

## 11. Next
When you've edited this, I'll pass it to Yash for the seed data. Section 9 is the starter for your table (task 7.2). The red-flag rules and scenario cards are separate and come after.
