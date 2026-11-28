# Decision record: four additions (v5)

**For:** Yash, Suchith, Nishita. Drafted by Kiro. **Date:** 2026-11-26.
**Status:** Yash's decisions are recorded (his comment on PR #51). Nishita's are recorded too, including one that changes his: she asks for the thought for today to be P0. Approved by Nishita on 2026-11-26: the Stage 1 paragraph, the "Your role" join line, the final pumpkin art, and that the mascot may appear beside medication text and declined tasks. Approved by Nishita on 2026-11-27: the thought bank. Open: Yash's answer on P0. Yash will put the criteria into `requirements.md` and the tasks into `tasks.md` in a separate pull request. This pull request can merge as the decision record.

## Decisions
| # | Item | Tier | Size | Decided by | Notes |
|---|---|---|---|---|---|
| 1 | Join info icons | P0 | S | Yash | Goes with task 1.4. Blocker: `InfoPoint` (0.7) is only on the `task-0.6` branch and needs its PR first. Also show the "care circle" info point on the circle name in the header, so judges see it |
| 2 | Two-stage onboarding | P0 | M | Yash and Nishita | With task 1.7. Tutorial form A (annotated cards). Stage 1 is one short paragraph (Nishita). About 151 words in all. Yash checks the total fits R1.5 |
| 3 | Thought for today | Yash: P1. **Nishita asks for P0** | S | Yash decided P1; Nishita asks to change it | Nishita: the app is built to help caregivers, not only hand them tools. Yash to confirm what that costs and what moves. R5.2 holds (below the required items, never above an escalation notice). Dismissal is stored on the device per shift id, no table |
| 4 | Mascot | P1, first to cut | S to M | Yash and Nishita | Final pumpkin art by Nishita (approved 2026-11-26). Placed beside app text |
**Cut order.** Yash agreed: the mascot, then the thought for today, then the existing order: night view, live bar cards, helper view polish, R13 entry. If the thought becomes P0, it leaves the cut list and the mascot stays first.

## 1. Join info icons
**Purpose (Nishita).** Do not throw around terms normal people do not know. People should understand what they are agreeing to when they join a care circle.
**Where "sign-up" is.** OD-28: there is no open sign-up. People join by a one-time invite link, and the account email must match. The seeded judge accounts never see that screen, so the same "care circle" info point also goes on the circle name in the app header (Yash).

**Criteria (draft, Yash numbers them).**
- THE accept-invitation screen SHALL show an info point beside "care circle", the role name, what the person writes, and the invite link.
- THE circle name in the app header SHALL show the "care circle" info point.
- THE texts SHALL say what joining means. They reuse `InfoPoint` (R17.5) and live in `src/content`.

| Where | Draft text | Status | Grade |
|---|---|---|---|
| Care circle | A care circle is the small group of people who help care for one person. When you join, you can see that person's care record, based on your role. | Kept by Nishita | 4.7 |
| What you write | Everything you write is saved with your name and the time. People in the circle can see it, based on their role. | Kept by Nishita | 4.8 |
| Your role | Your role decides what you can see and do in this circle. If it needs to change, the owner can update it. | Kept by Nishita | 3.7 |
| Invite link | This invite works one time and only with the email it was sent to. | Kept by Nishita | 4.2 |
This is an explanation, not a legal agreement. The terms-of-use draft in `docs/legal/notices.md` still needs an attorney. Yash: please check the "based on role" claim against the matrix.

## 2. Onboarding in two stages
**What Stage 1 is.** The first screen a new caregiver sees, once, before using the app. It is named "Your role", and its job is to tell caregivers the app is made for them. Stage 2 is "How to use Resilience".
| Stage | Content | Existing `part_key` |
|---|---|---|
| 1. Your role | One short paragraph, then Understand change and Support a choice | `understand_change`, `support_a_choice` |
| 2. How to use Resilience | Notice context and Coordinate care, as a tour of four annotated cards (form A) | `notice_context`, `coordinate_care` |
There is no schema change. The guard (`onboarding_complete`) and property 25 stay the same. It stays required once per caregiver (OD-13), resumable and replayable, and the urgent notice stays reachable (E-7). Judge accounts start with it marked complete.

**Criteria (draft).**
- R1.2 (revised): THE orientation SHALL have two stages. Stage 1, "Your role", holds one short paragraph, Understand change and Support a choice. Stage 2, "How to use Resilience", holds Notice context and Coordinate care.
- R1.9 (new): Stage 1 SHALL open with one paragraph of at most 80 words saying the app is made to share the load, so the caregiver feels steadier and has more room for time with the person they care for. Wording is Nishita's.
- R1.10 (new): Stage 2 SHALL tour the Today screen, the behavior bar, the handoff and the info points as annotated cards, and a caregiver SHALL be able to replay it.
- R1.11 (new): THE screens SHALL show "Step 1 of 2" and "Step 2 of 2".

**The Stage 1 paragraph (62 words, grade 4.5; approved by Nishita 2026-11-26).**
> Caring for someone can feel like a big task with no clear idea where to start. Resilience is here to share the load and assist you, so you can feel steadier. The tasks matter, and so do you, and so do the quiet moments you share with the person you care for. We hope this makes a little more room for them.

**Notes.** Nishita asked for a short paragraph that says the app is made for caregivers and helps them feel organized, not slogans or statements, and not mixed with the thoughts. Rest and asking for help are in the thought bank. The standard disclaimer still shows on the orientation (R1.7).
**What the research says.** No intervention has been shown to improve the *positive* side of caregiving. A 2026 network meta-analysis of 67 trials found none clearly effective, and a 2020 meta-analysis found education programs did not significantly change attitudes, empathy or positive aspects. Multicomponent programs do reduce burden (SMD -0.33, 95% CI -0.63 to -0.04), but a paragraph is not a program. So this is values, labeled untested, and it promises nothing, including quality time. Its ideas follow person-centred care (36 trials, mostly staff-delivered in facilities, moderate effects on behavioral symptoms).

**Stage 2 tour (draft; "support level" is our term).**
| Step | Text | Grade |
|---|---|---|
| Today | Tap a task. Choose what happened, then how much help it took. Support level is not a grade. | 1.2 |
| A hard moment? | Tap a button on the bar at the bottom. It saves the moment and opens a short guide. You can finish the note later. | 2.8 |
| Handoff | At the end of a shift, write what happened. The next caregiver sees it first, with anything left to do. | 4.2 |
| Little i buttons | Tap an i anywhere to see what a screen is for. You can replay this tour from the menu. | 2.4 |

## 3. Thought for today
**What it is.** A small positive note shown right before each shift starts. It is separate from onboarding. Nishita wants simple positive words that do not repeat much.

**Tier.** Yash decided P1, first P1 item after J1. Nishita asks for **P0**, because the app is built to help caregivers and not only give them tools. It is size S, so the cost is small. Yash decides what moves.

**Criteria (draft).**
- WHEN a caregiver starts a shift, THE SYSTEM SHALL show one "Thought for today" **below** what R5.2 requires to show first, and **never above an escalation notice**. A caregiver SHALL be able to dismiss it.
- IT SHALL come from a fixed bank approved by Nishita, and SHALL NOT use patient data, counts or streaks.
- IT SHALL NOT repeat for a caregiver until every line has been shown.

**The bank.** `docs/decisions/thought-bank-draft.md`: **56 lines, all approved by Nishita on 2026-11-27.** Three lines wait for her wording and are not in the bank.

**A design question for Yash.** A hash of the shift id alone repeats. With 56 lines, the chance of at least one repeat within 10 shifts is about 57 percent. Two ways to avoid it without a table: (a) a per-device deck of the ids already shown, in the same `localStorage` as the dismissal (about 13 weeks without a repeat at 5 shifts a week); (b) a fixed order per user from a hash of the user id and a count of that user's shifts. Yash decides.

**Why a bank and not live AI.** Live text cannot be reviewed or scanned before a stressed caregiver reads it. The AI provider is not chosen (OI-6), live AI is P1, and nothing leaves the app unless the owner opts in (OD-29).

**What the research says.** Nothing tests a thought of the day for caregivers.
- CuidaTEXT (2024), daily text messages for Latino dementia caregivers: high acceptability, no one unsubscribed. A single-group feasibility study (about 21 caregivers answered the follow-up, inferred from the abstract), so it supports "caregivers read messages" and nothing more.
- Web-based compassion programs help family caregivers (8 trials, 1,978 people: self-compassion SMD 0.33, stress -0.32, anxiety -0.28). They are structured programs of weeks, and the effect on self-compassion was larger for caregivers of people with mental illness or cancer than for Alzheimer's caregivers.
- A structured benefit-finding program lowered depressive symptoms in Alzheimer's caregivers (a 2017 trial, d about -0.5).
- Mindfulness programs for dementia carers: low-quality evidence, and burden may rise slightly (Cochrane 2018).
The themes are inspired by what these programs study. No line is claimed to work.

## 4. The mascot
**Nishita's intent.** Still, never moving. Associated with resilience and fitting Halloween. Simple and cute. A cute pumpkin in the style of a reference picture she shared, with a soft glow. It is simply placed next to any text from the app, such as words of affirmation or trends, so the screen feels warm and not like blocks and letters. A little something that says "you are not alone".

**The art.** Final, by Nishita (2026-11-26). She made it with Google Imagen 3 in Gemini from her own specification (`docs/decisions/mascot-brief.md`); it is original. Kiro cut the day pumpkin out of Gemini's sheet onto a transparent background: `docs/decisions/assets/mascot/pumpkin.png`. The night view is the same file dimmed in CSS. Placement mockups: `docs/review/mascot-placement.html`.

**Where it appears.** Beside text the app says to the caregiver: the thought for today, trends and progress notes, info points, onboarding text, tips, the four checks, empty states, and at the top of the "Support for you" card, away from the crisis numbers (Nishita, 2026-11-26). There is no header logo mark.
**Where it does not.** The urgent notice, the "Is anyone in danger?" step, crisis numbers, and any screen shown to the person (the "Who is with me next" card). A cute face beside "Call 911" can read as flippant, and the Alzheimer's Association notes that shadows and low light can confuse what a person sees. Nishita agreed to these exceptions. Kiro suggested also keeping it away from medication text and declined tasks; Nishita decided on 2026-11-26 that it may appear there.
**It never reacts.** The same calm smile every time, so it does not look happy about a good week or sad about a hard one.

**Rules (draft).** Still everywhere, so the moving-content rule (WCAG 2.2.2) does not apply. It never nags: no streaks, counts, scores or guilt text. A "Show the mascot" switch in the menu hides it everywhere. Decorative only (`aria-hidden`), never the only carrier of meaning (R17.4), with colors from tokens so the night view stays dim (R17.2). Original art. No other app's character, and no other app's name in the UI or video (HC-5). Check any stock art license (HC-9).

**Evidence.** We found no study on mascots in caregiver apps. This is a design choice, not an evidence-based feature. **Risks:** Halloween imagery near illness and loss can read as flippant, and a cute face may feel childish to some caregivers, so there is a switch. **Benefits:** memorable (Presentation), warm (Design), a nod to the theme.

## 5. Not in this build
- **Designing for older caregivers** (Nishita): a different layout, text size and flow. In the 2026 trial the caregivers averaged 64, and 65% were spouses. It does not fit the time left. Cheap steps now: keep 44 px tap targets and consider a text-size setting.
- **Maria stays the owner** in the demo. Hal's wife as the live-in owner is on file in the persona pack.

## 6. Open items
| Who | What |
|---|---|
| Nishita | Wording for the three set-aside thought lines, if she wants them |
| Yash | Decide whether the thought for today moves to P0. Add R1.2 and R1.9 to R1.11 to `requirements.md` and the tasks to `tasks.md` in a separate pull request. Check the total fits R1.5. Open the pull request for `InfoPoint` (0.7). Decide the no-repeat approach |
| Suchith | Sizes. Annotated cards for the tour. The header info point on the circle name. Whether the "Show the mascot" switch is feasible. Export sizes of the pumpkin PNG (or an SVG trace) |
