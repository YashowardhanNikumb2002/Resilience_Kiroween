# Feature evidence register (first draft)

**For:** Nishita, who leads this research, with Yash and Suchith. **Date:** 2026-11-25. **Status:** first draft by Kiro. It uses Suchith's review (V2), the PubMed abstracts Kiro read, and the comparative analysis. Nothing here has been re-read at full text.

**Purpose:** for each feature, say what the research supports, how strongly, and what we may claim. Nishita decides which rule to apply (section 3).

## 1. Levels
| Level | Meaning |
|---|---|
| **Direct** | A trial of this feature, or a very close one, with family caregivers at home |
| **Indirect** | Trials of the same idea in another setting (mostly care homes) or delivered by people, not an app |
| **Guidance only** | Guidelines or expert consensus, with no trial |
| **Hypothesis** | We found no study |

**No feature reaches "Direct".** No trial has tested an app like this one at home with a behavior bar, handoff, or four checks.

## 2. Register
| Feature | Level | Best evidence | What we may say |
|---|---|---|---|
| Short caregiver intro and skills | Indirect | Digital caregiver programs: small effects on burden (SMD -0.26) and depression (-0.27); prediction intervals cross zero (Liang 2026, 35 trials). Remote support vs usual care: burden unchanged (Cochrane 2021). Skills programs: caregiver distress and confidence improved, moderate strength (AHRQ). | "Designed to help caregivers feel prepared." No outcome claim |
| Behavior bar and "right now" help | Indirect, mixed | WeCareAdvisor 2026: no group differences on the main outcomes at 3 months. Secondary results favored the app. Apps alone: no significant effect (Shin 2022, 5 studies). | "Untested." Not shown to change behavior |
| Four checks | Indirect | See `four-checks-evidence-map.md`. Mostly care homes. | "A prompt drawn from guidance. Not tested at home." |
| Tips from approved sources | Guidance only | Guidelines put non-drug approaches first. NIA and Alzheimer's Association pages. | "NIA and the Alzheimer's Association recommend..." |
| **Bathing scenario cards** | Indirect, care homes | Person-centered showering and the towel bath cut aggressive incidents by 53% and 60% in a nursing-home trial (Sloane 2004). A 2020 review (30 studies, 28 in long-term care, 1 in the community): communication style and bathing techniques were linked to fewer refusals. A cluster trial of a brief communication course reduced resistiveness to care (setting to confirm). | "In nursing homes, trials found..." |
| ABC recording by family | Hypothesis | No study of self-directed ABC logging | No claim |
| Handoff with carry-forward and "I've read this" | Hypothesis | None at home. Hospital handoff tool I-PASS cut errors 23% (before and after, hospitals). SBAR evidence is low quality. | "Untested at home" |
| Prepare for the next caregiver | Hypothesis | No trial. NICE guidance (NG21) recommends introducing new home care workers and telling people in advance. Consistent aides: observational, small. | "A hypothesis from experience" |
| Clinician-recommended items | Indirect | People-led care models: Care Ecosystem (780 pairs) reported better quality of life, less caregiver depression and burden, and fewer ED visits. D-CARE (2,176 pairs): no change in behavior or strain, self-efficacy up. Our app shows items. It is not a care model. | Label who recommended it. No outcome claim |
| Intake and personalization | Indirect | Caregivers value tailored information and are frustrated by generic (Hopwood 2018, qualitative). Most "personalized" apps did not tailor (Zou 2024, 35 apps). | "Designed to personalize" |
| Good moments list | Hypothesis | Activities, music and reminiscence did not reliably change behavior or quality of life at home (HOMESIDE 2023; Cochrane reminiscence 2018). | "A record to look back on." Not therapy |
| Support level per task (five levels, not a grade; replaces the "choices" tile) | Indirect | A 2019 review of home occupational therapy (15 trials, 2,063 people): better daily-living function for the person, and carers reported fewer hours assisting (SMD -0.33). Evidence very low to moderate. Therapists delivered it, not an app. The Disability Assessment for Dementia tracks function over 12 months and scores initiation and planning separately from doing the task. A home prompts study: spoken prompts worked better than tones or visual prompts, varied by person, and starting a task often still needed a care partner. No study found of caregivers recording an assistance level in an app. | "Records how much help a task needed, so plans can fit. Not a grade." Untested as an app feature |
| Progress trends | Hypothesis | No study | "Descriptive only" |
| Night view | Hypothesis | No study of dark mode for older adults or caregivers. Brightness may matter more than warmth (12 young adults). Dementia caregivers lose 2.4 to 3.5 hours of sleep a week (35 studies). | "Dimmer, less glare." Not "helps sleep" |
| Soft lavender palette | Associations only | 132-study review: color-emotion associations. Purple has positive and negative ones. A 2021 NHS summary: contrast, not color, helps people with dementia. | "Soft", not "calming" |
| Caregiver check-in | Hypothesis | As an intervention, none. As a measure: self-efficacy responds more than strain (D-CARE, AHRQ). | "A private moment." Not a burnout measure |
| "Support for you" card | Resource | Established services (Alzheimer's Association helpline, 988) | No outcome claim |

**Checked by Kiro against abstracts:** WeCareAdvisor, D-CARE, HOMESIDE, the pain and agitation review, the sounds review, the 2014 agitation review, the nursing-home showering trial, the 2020 refusals review, the communication trial. **Taken from Suchith's V2, not re-checked:** everything else.

## 3. A rule for using evidence (Nishita decides)
| Rule | What it means | What it costs |
|---|---|---|
| **A. Risk-based** (suggested) | Safety content (urgent notice, red flags, tips, medication) needs authoritative sources, with no exceptions. Outcome claims need direct evidence, so for now we claim none. A low-risk feature with no evidence (record-keeping, display) may be built if it is labeled untested and measured in a pilot. | Several features ship as labeled hypotheses |
| **B. Strict** | Build only features with indirect or direct evidence. | We would drop or pause the handoff, ABC logging, good moments, trends, night view, check-in and the next-caregiver card. What is left: caregiver intro, clinician items and guidance cards. The project loses most of what makes it different. |

Under either rule, a small pilot with real caregivers would be the way to turn hypotheses into evidence.

## 4. Next reads (full text)
1. The need-driven behavior meta-analysis (home subgroup).
2. The full WeCareAdvisor paper (how secondary results were corrected).
3. Bathing: the "Bathing Without a Battle" trial (2014) and its home relevance.
4. Any trial of offering choices in dementia care.
5. Studies of caregiver check-ins as measures.
