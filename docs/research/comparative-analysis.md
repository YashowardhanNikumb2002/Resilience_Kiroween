# Comparative analysis: how similar tools handle our features

**For:** Nishita, Yash, Suchith. **Date:** 2026-11-23. **Status:** first pass by Kiro. Not a clinical or legal review.

**Goal:** Find out what other tools do for each of our features, so we can improve the plan and spot setbacks before we submit.

**How it was done and its limits**
- Kiro searched the web and read the pages it could open. Many pages were only seen as search snippets. "Read" below means the page text was fetched. "Snippet" means only the search summary was seen.
- Marketing blogs (Caring Village's own reviews, helpdementia.com) are promotional. They show what exists, not what works.
- This is not a full market study. "I found none" means none turned up in these searches.
- Content was rephrased for compliance with licensing restrictions. Links are in the Sources list.

## 0. Does something like this already exist?
**Short answer:** Many neighbors, and no identical product turned up in these searches. The pieces exist separately. Claims like "first" or "only" would be wrong and would hurt us with judges. Our honest claim is the combination plus the safety rules. Much of this is from store pages and websites, so a feature can exist without being listed.

| Group | Examples | What they cover | What we did not see them cover |
|---|---|---|---|
| Dementia behavior guidance | WeCareAdvisor (2026 trial). Research apps: a BPSD diary and prediction app, mWITH ME, eDEM-CONNECT, BESI (sensors). A 2021 scoping review found only 8 of 118 apps met its criteria. | Behavior strategies, education, tips | Shifts and handoff between caregivers, clinician items |
| Dementia platforms | **Alz Space** (early access, 2026) | Patient app, caregiver app with a handoff view, family portal, AI-suggested plans that the caregiver approves. Focus: games, memory, AI companion. | One-tap behavior logging, sourced in-the-moment help, clinician items, stated safety limits (not on its page) |
| Multi-condition caregiver apps | **Family Caregiver App** (Eirene Care): dementia plus chemo and radiation. Neela, CareCompanion AI, Ankr. | Logs, behaviors, side effects, care plans, appointments, live chat, AI assistant | Handoff carry-forward, approved-source-only guidance, support level separate from status |
| Care-circle coordination | Caring Village, ianacare, Cariloop, Lotsa Helping Hands, CaringBridge, Jointly | Calendars, tasks, messaging, navigators or coaches | Structured behavior log, dementia-specific help |
| Home-care agency software | CareSmartz360, AlayaCare, Birdie | Shift notes, handoff, compliance | Built for agencies, not families. No dementia behavior help |
| ABC trackers | Behavior Tracker Pro, ABC Observe, Behavior Tracker ABC, ABC Tracker | ABC, frequency, duration, charts. One drafts behavior plans with AI. | Dementia focus, handoff, guidance |
| Newborn and new mother | Kukumuma, Cradleflows, CareCoda, Hive, NurtureLog, Beacon, Cuddle | Feed, sleep and diaper logs, partner sharing, "share handoff" | Already crowded, and handoff features already exist |
| Cancer caregiving | TOGETHERCare (research), CareCompanion AI, Ankr | Symptom and side-effect logs, appointments | Not checked in depth |
| Hackathon entries | Many dementia projects on Devpost | Memory aids, reminders, games, daily plans, remote-family links | None seen with handoff plus behavior log plus clinician items (titles and summaries only) |

**What I did not see together in one product:**
1. A one-tap behavior bar that opens sourced, in-the-moment help with an always-on clinician reminder.
2. Shift handoff with carried-over items between family and paid caregivers.
3. Clinician-labeled plan items that a caregiver confirms.
4. Task status kept separate from support level.
5. Guidance that refuses to answer without an approved source. Most neighbors lean into open AI chat (Alz Space "AI Nurse", Family Caregiver App assistant, Neela, Cuddle).

**Not novel on its own:** AI-suggested plans that the caregiver approves (Alz Space does this), a handoff view, behavior logs, care-circle tasks.

## 1. Biggest findings
1. **A tool close to our guidance feature already has a trial, and its main results were not significant.** WeCareAdvisor (UC Davis and Drexel) uses the DICE steps to help family caregivers. Suchith read the 2026 paper (Gitlin): all three primary outcomes were non-significant at 3 months (distress p=0.074). Kiro re-checked the abstract: no group differences at 3 months in behaviors, distress or confidence. The change in distress over time did differ (p=0.012), and secondary analyses at 3 months favored the app for number of behaviors (p=0.02), caregiver upset (p=0.005) and wellbeing (p<0.001). The authors conclude meaningful improvements in caregiver distress and wellbeing, but not in how often or how severe the behaviors were. Neither the press release nor the short summary in the literature review gives the full picture. Use was low, and the developers ran the trial. **The university press release says distress was "significantly lower". That conflicts with the paper. Do not repeat it.** (An earlier version of this page repeated the press release. That was a mistake.)
2. **Short use is the norm.** In that trial caregivers averaged about 4 sessions, and under half finished the last step. The app must work in seconds. Our behavior bar and one-screen help fit this. A long intake, a required intro and many features work against it.
3. **Disclaimers alone do not protect users.** A 2026 study found disclaimers did not reliably make people more careful. Accuracy mattered most for trust. Our design shows sources, uncertainty and the urgent notice first, which does more than text.
4. **Other tools split "emergency" from "urgent".** Our urgent notice mixes both and is the hardest text to read.
5. **The name is crowded.** Several health apps use "Resilience" or "Resilient". One targets senior family care.
6. **Few dementia apps address privacy.** A review of 44 studies found little attention to it. Privacy is a strength we can show.

## 2. Notice wording: what other tools do
| Pattern | Seen at | What we can take |
|---|---|---|
| Emergency line is one short sentence with the number: "call 911" | Mayo Clinic contact page, AskFirst app listing, Samaritan Health symptom checker (snippets) | Say "call 911", not "emergency services". Keep it separate from other advice. |
| Disclaimer states the limit first ("does not replace professional advice"), then the emergency line | AskFirst, Samaritan Health, SIME app (snippets) | Short, limits first, then 911. |
| Disclaimer repeated at each step | Samaritan Health reminds users each time they choose a symptom (snippet) | Show a short version on every guidance card. |
| Legal-style disclaimers ("you assume full responsibility") | Hospital and clinic pages (snippets) | Avoid. It reads as protection for the owner and is long. |
| Two tiers: emergency versus urgent | VA delirium checklist: call the provider right away, or 911. Alzheimer's Society UK: a sudden change over hours or days is urgent, call the doctor or 111 (snippets) | Split our notice into "call 911" and "call the clinician right away". |
| Any sudden behavior change needs a medical check | Alzheimer's Association memory-loss page (snippet), VA, Alzheimer's Society | Our fixed clinician step matches this. |

**Reading level.** My estimate for our current urgent notice is about grade 14 to 16 (Yash's script says 16.5). Options modeled on the patterns above:

| Text | Option | Estimated grade |
|---|---|---|
| Urgent notice | **A, two lines:** "In danger or badly hurt? Call 911 now." and "Sudden change, a fall, new confusion, or a medication worry? Call the person's clinician right away." | 1 and 7 |
| Urgent notice | **B, one box:** "In danger or badly hurt? Call 911 now. Sudden change or a medication worry? Call the person's clinician right away." | 5 |
| Disclaimer | **A:** "This is general information, not medical advice. It cannot diagnose. You decide what to do. In an emergency, call 911." | 7 |
| Disclaimer | **B:** "General information only. Not medical advice. It cannot diagnose. You make the care decisions. In an emergency, call 911." | 8 |

Notes: 911 is the US number. A locale setting is a later step. Which situations count as "911" and which as "clinician right away" is a clinical judgment. It belongs in the red-flag rules (OI-1), which Nishita approves and a clinician should check.

## 3. Feature by feature
| Feature | What others do | Our plan | Risk or setback | Improvement |
|---|---|---|---|---|
| **Behavior guidance ("Help now")** | WeCareAdvisor: describe, investigate, make a strategy, evaluate. Disease info and a daily tip. 2026 trial: no group differences on the main outcomes at 3 months. Secondary results favored the app for caregiver distress, upset and wellbeing. | Cards from approved sources, four checks, "I tried this" | They have evidence and we do not. We cannot claim novelty for the steps. | Add a "tip of the day" from approved cards (the developers say caregivers liked it, which is anecdote). Ask Suchith whether we may link to WeCareAdvisor as a resource (terms, HC-9). |
| **Behavior bar and ABC** | ABC apps from the autism and school world: ABC, frequency, duration, charts, exports. One app has AI draft behavior plans. | Dementia-specific bar, in-the-moment help, no plans (OD-8) | Others exist. The AI-plan app does what our safety rules forbid. | Show incidents against how often a routine happens (one app does this). Export a clinician summary. Timer in P1. |
| **Shifts and handoff** | Home-care software records services, observations, changes, actions, follow-up and who signed. Care Handoff is a family care log app. | Carry-forward items and an "I've read this" tap | Mature agency software exists. No study found on handoffs at home. | Borrow their note fields. Keep it simpler than agency software. |
| **Care circle** | Caring Village: journal, calendar, to-dos with reminders, messaging. Lotsa Helping Hands: a calendar for volunteer tasks. | Shifts, tasks, handoff notes | No messaging or calendar. Caregivers may expect them. | State plainly in the demo what we are and are not. |
| **Clinician items** | Medication and document coordination are common. A trial of clinician-led care coordination helped (Possin 2019). | Clinician items with a label. Medication reference is read-only. | Users compare us with medication reminder apps. | Say "not a medication reminder tool" on the item. |
| **Onboarding** | Reviews name time, tech skill and design flaws as barriers. | Required 5-minute intro | A gate can block busy caregivers and judges. | Keep it resumable. **Never put the urgent notice behind onboarding.** |
| **Progress trends** | I found no comparable feature. | Four tiles from recorded entries | Small, self-reported data can mislead. | Keep "about the same" under 10 points. Show the entries. |
| **Night view and color** | Not researched here. See Suchith's review (Q8, Q9). | Soft lavender, night values after Dec 1 | Untested for older caregivers | Test with one older caregiver in a dim room. |
| **Forum** | Mature communities exist: CaringBridge, Lotsa Helping Hands. | Read-only preview | Adds little against existing communities | Cut it first if we are behind, or link out. |
| **Privacy** | A review of 44 studies found little attention to privacy. Reviews list privacy worries as a barrier. | Row-level rules, fictional data, consent | None for the demo | Add a plain "How your data is protected" screen. |
| **Regulation** | FDA updated its software guidance in January 2026. Its existing policies still apply to software meant for patients or caregivers that counts as a device. | Information only, no diagnosis, no doses | Real use needs a legal review (OD-15) | Keep the "not a diagnosis, no doses" rules. |

## 4. Setbacks, ranked
1. **Evidence gap against WeCareAdvisor.** Their trial did not clearly show a benefit either, so the gap is small. Mitigation: word the four checks as untested (OD-21) and never claim an outcome.
2. **Too many features for the days left.** Use was low in the closest trial (about 4 sessions in 3 months). Mitigation: protect the "never cut" list in OD-35.
3. **Over-reliance on disclaimers.** Mitigation: urgent notice first, source and uncertainty on every card.
4. **Name conflict.** Run a real trademark search before the public launch (checklist step 9).
5. **Onboarding gate.** Mitigation: urgent notice always reachable. Judge accounts pre-completed.
6. **Regulatory scope later.** Mitigation: legal review before any real data.

## 5. Cheap wins that put us ahead
- A two-tier urgent notice that is always one tap away.
- A "tip of the day" from approved cards.
- An evidence label on each card, such as "expert consensus, untested".
- A one-page clinician summary of recent behaviors.
- A "How your data is protected" screen.
- Incidents shown against routine frequency.

## 6. Versatility: other conditions
The same engine could serve other journeys, but each journey needs its own "pack": its own sources, red flags and clinician review. Other conditions are crowded, so depth is our edge, not breadth.

| Part | Reusable for any condition | Specific to each condition (a "pack") |
|---|---|---|
| Care circle, roles, consent, audit | Yes | No |
| Daily plan, task status, shifts, handoff with carry-forward | Yes | Task library |
| Observation log ("what happened, what helped") | Yes | Tags and bar buttons |
| Clinician-recommended items with confirmation | Yes | Item kinds |
| Approved-source guidance with the urgent notice first | Yes | Sources, cards, **red-flag rules** |
| Profile and intake | The engine | Questions and fields |
| The four checks, onboarding course, wording | No | Dementia-specific |
| Who uses it | Design choice | **Dementia:** the person has no login. **Breast cancer:** the patient is an active user. **Newborn:** the baby cannot use it, and the mother is a second person receiving care. |

Points to weigh:
- **Newborn and new mother:** two people receive care. The market already has many trackers with handoff sharing. Red flags (newborn fever, trouble breathing, heavy bleeding, thoughts of self-harm) need clinical review.
- **Breast cancer:** treatment, side effects and appointments matter most, and some symptoms are urgent. Our "documentation only, no medication advice" boundary needs an oncology clinician's input.
- **Design now:** do not hard-code "the person has no login", so a person-facing view can be added later without a rebuild.
- **Say it carefully:** "built to extend" is true. "Works for other conditions" is not shown.

## 7. Not checked yet
- The WeCareAdvisor paper was read by Suchith, not by Kiro. Whether the tool is free is unknown.
- Patents (not searched). Past Kiroween entries, and which hackathon each Devpost project came from.
- How many users or reviews each competitor has. Most were seen through marketing pages.
- Cancer and newborn apps in depth, and whether any has evidence behind it.
- Competitor handoff and care-note screens (only descriptions seen).
- The CDC Clear Communication Index items (only the page summary seen).
- A trademark search and an app-store search for exact names.
- Competitor night modes, color use and info points.
- Alzheimer's Association community features.

## 8. Sources
- UC Davis Health, "App helps caregivers manage dementia-related behavioral symptoms" (2026-08-25): https://health.ucdavis.edu/news/headlines/app-helps-caregivers-manage-dementia-related-behavioral-symptoms-improves-well-being/2026/08
- WeCareAdvisor development paper: https://pmc.ncbi.nlm.nih.gov/articles/PMC5432421/
- Ye et al. 2023, dementia care apps (features, security, usability): https://pmc.ncbi.nlm.nih.gov/articles/PMC10603562/
- Meta-synthesis of caregiver app experiences, 2025: https://pmc.ncbi.nlm.nih.gov/articles/PMC12223452/
- FDA Clinical Decision Support Software guidance page: https://www.fda.gov/regulatory-information/search-fda-guidance-documents/clinical-decision-support-software
- Disclaimers and trust, 2026 (exploratory): https://www.frontiersin.org/journals/artificial-intelligence/articles/10.3389/frai.2026.1785085/full
- Declining safety messaging in AI models, 2025: https://www.nature.com/articles/s41746-025-01943-1
- AskFirst listing: https://apps.apple.com/us/app/askfirst-formerly-ask-nhs/id1222121280
- Samaritan Health symptom checker: https://samhealth.org/news/check-your-symptoms-online-with-symptom-checker/
- VA delirium checklist: https://www.veteranshealthlibrary.va.gov/encyclopedia/142,41431_VA
- Alzheimer's Society UK, sudden change: https://www.alzheimers.org.uk/about-dementia/stages-and-symptoms/how-dementia-changes-perception
- Alzheimer's Association, memory loss and confusion: https://www.alz.org/help-support/caregiving/stages-behaviors/memory-loss-confusion
- Caring Village FAQ: https://caringvillage.com/faq/
- Lotsa Helping Hands: https://stroke.lotsahelpinghands.com/how-it-works/
- Care Handoff app listing: https://apps.apple.com/us/app/care-handoff-family-care/id6796816964
- CareSmartz360 care notes: https://www.caresmartz360.com/blog/home-care/complete-guide-to-care-notes-in-home-care/
- Birdie care notes: https://birdie.care/blog/care-notes-software-for-homecare
- ABC Tracker: https://abctracker.app/
- Behavior Tracker ABC listing: https://apps.apple.com/us/app/behavior-tracker-abc/id6768030576
- Behavior Tracker Pro: https://behavior-tracker-pro-ios.apps112.com/
- ABC Observe listing: https://apps.apple.com/us/app/abc-observe/id1545908680
- Name crowding: Resilient Life app https://apps.apple.com/us/app/resilient-life/id1672095921 and Resilience Care https://patients.resilience.care/
- Alz Space: https://alzspace.org/
- Family Caregiver App (Eirene Care): https://apps.apple.com/us/app/family-caregiver/id1670470468
- 2021 scoping review of behavior-management apps: https://pmc.ncbi.nlm.nih.gov/articles/PMC8087965/
- BPSD prediction and management app (2024): https://pmc.ncbi.nlm.nih.gov/articles/PMC11064751/
- ianacare: https://ianacare.com/ and Cariloop: https://cariloop.com/
- Kukumuma: https://kukumuma.com/ and Cradleflows: https://cradleflows.com/
- TOGETHERCare (cancer care partner app): https://pubmed.ncbi.nlm.nih.gov/34398787/
- Devpost dementia projects, for example AlwaysThere: https://devpost.com/software/alwaysthere
- WeCareAdvisor RCT, Gitlin 2026 (read by Suchith, see his review V2): https://doi.org/10.1111/jgs.70637
