# Wording review answers (Nishita, 2026-11-29)

Nishita answered the click-to-select page `docs/review/wording-review-2026-11-29.html` with Yash (task 7.9). It had 79 lines. **53 kept as drafted, 18 changed to her own wording, 1 dropped and 7 still open** because she asked what the line is for. Her words are used exactly as she wrote them. Where her wording needs a reading or a decision, the section "Needs a decision" below says so.

Where the words live: the labels that already exist in the app (the shift start screen) are updated in `src/content/shift-labels.ts`. The texts for screens that are not built yet (the new handoff, the Schedule, availability, Log a moment, the tour card) are taken from this record when those screens are built (tasks 3.10, 3.11, 1.12, 3.3 and 1.7).

### 1. The new handoff

| Where it shows | Final wording | Status |
|---|---|---|
| Summary heading | What you recorded this shift | Approved as drafted |
| Under the summary | This is filled in from what was recorded. You don't need to retype it, but you can add to it in the notes section. | Approved, Nishita's own wording. Drafted text: This is filled in from what was recorded. You do not need to retype it. |
| Heading above the unfinished tasks | Unfinished tasks | Approved as drafted |
| Help under that heading | Choose which tasks go to the next shift. | Approved as drafted |
| Choice, pre-selected for postponed, not attempted and needs follow-up | Add to the next shift | Approved as drafted |
| Choice, pre-selected for declined, offered and not recorded | Don't add | Approved as drafted |
| Tag on a declined task that you chose to add | Offer again | Approved as drafted |
| Label of the one note | Note for the next caregiver (optional) | Approved as drafted |
| Help under the note | Anything the next caregiver should know. They see this first. | Approved as drafted |
| Label of the signature box | Your initials | Approved as drafted |
| Help under the initials box | Type your initials to sign this handoff. | Approved as drafted |
| Submit button | Sign and submit | Approved as drafted |
| Above the submit button | After you sign, the handoff cannot be changed. You can still add a note to it. | Approved as drafted |
| Error: no initials | Add your initials to sign this handoff. | Approved as drafted |
| Error: a task has no choice | Choose what to do with each unfinished task. | Approved as drafted |
| What the next caregiver sees on an added task | Added by {name} at the end of the last shift. | Approved as drafted |

### 2. Schedule, time left and who is next

| Where it shows | Final wording | Status |
|---|---|---|
| Tab and screen title | Schedule | Approved as drafted |
| Mark on your own shift | Your shift | Approved as drafted |
| Button to send a change to the owner | Suggest a change | Approved as drafted |
| Help under that button | Your changes would be sent to the owner. Nothing changes until owner approves it. | Approved, Nishita's own wording. Drafted text: This sends a note to the owner. Nothing changes until the owner changes it. |
| After sending | Sent to owner for approval. | Approved, Nishita's own wording. Drafted text: Sent to the owner. |
| Time-left line on the shift screen | {time} left in this shift. {name} is next. | Approved as drafted |
| When nobody is next | No one is assigned next. | Approved as drafted |

### 3. Your availability (joiners)

| Where it shows | Final wording | Status |
|---|---|---|
| Step title | When are you available to help? | Approved, Nishita's own wording. Drafted text: When can you help? |
| Help under the title | Add your available hours for each day. The owner uses this to plan the schedule. You can make changes or update your availability later on. | Approved, Nishita's own wording. Drafted text: Add the days and hours you usually work. The owner uses this to plan the schedule. You can change it later. |
| Label of the limits box | Restricted content | Approved, Nishita's own wording. Drafted text: Anything you cannot do |
| Note under the limits box | Please do not include any personal or health details here. | Approved, Nishita's own wording. Drafted text: Please do not write health details here. |
| Skip button | Skip for now | Approved as drafted |
| After saving | Saved. The owner can see this. | Approved as drafted |

### 4. Log a moment

| Where it shows | Final wording | Status |
|---|---|---|
| Label next to the red warning icon, only in the urgent state | Urgent | Approved as drafted |
| Label of the box for a few words | Add to your notes (Optional) | Approved, Nishita's own wording. Drafted text: A few words (optional) |
| Heading above the tips | Ideas that may help | Approved as drafted |
| After the first tap | Saved. You can add more later. | Approved as drafted |

### 5. The tour card that was "A hard moment?"

| Where it shows | Final wording | Status |
|---|---|---|
| Card title | Log a moment: good or hard | Approved, Nishita's own wording. Drafted text: A hard moment? |
| Card text | Tap "Log a moment" to save the moment. For any moments, it shows ideas from approved sources to help you log. Logged moments will be saved and you can add details to finish the note later. | Approved, Nishita's own wording. Drafted text: Tap Log a moment. It saves the moment. For a hard moment, it also shows ideas from approved sources. You can finish the note later. |

### 6. Shift start screen (draft labels already in the app)

| Where it shows | Final wording | Status |
|---|---|---|
| When an owner has no shift planned | No shift is planned right now. | Approved as drafted |
| Before a shift can be started | You can start this shift from {time}. | Approved as drafted |
| Under an item recorded by someone | Recorded by {name}, {when} | Approved as drafted |
| Under an item carried over | also add {from} to add a person's name for shift | Approved, Nishita's own wording. Drafted text: Carried over {when} |
| Title when the shift did not load | The shift did not load | Approved as drafted |
| Text when the shift did not load | Check your connection and try again. | Approved as drafted |
| Retry link | Refresh page and try again. | Approved, Nishita's own wording. Drafted text: Try again |
| Title for someone not in a circle | You are not a part of care circle. Please reach out to owner for access. | Approved, Nishita's own wording. Drafted text: You are not in a care circle yet |
| Text for someone not in a circle | Open the invite link the owner of the care circle sent you. If you cannot find it, ask them for a new one. | Approved as drafted |
| Label on a profile note that came from a handoff | Note from {name}, {when} | Approved, Nishita's own wording. Drafted text: Note from a handoff |

### 7. Handoff screens that stay (draft labels on #83)

| Where it shows | Final wording | Status |
|---|---|---|
| Tasks list heading | Tasks | Approved, Nishita's own wording. Drafted text: Tasks this shift |
| Link to the handoff | (open) | **Open.** Nishita: "i dont understand, please provide brief description about this". Drafted text: End of shift: write the handoff |
| Button on a to-do | (open) | **Open.** Nishita: "i dont understand, please provide brief description about this". Drafted text: Mark done |
| Button to close an item | (open) | **Open.** Nishita: "i dont understand, please provide brief description about this. if its referring to incomplete tasks please rename to "Incomplete tasks"". Drafted text: Close without doing it |
| Label of the reason box | (open) | **Open.** Nishita: "i dont understand, please provide brief description about this. reword to match context". Drafted text: Why close it? (a few words) |
| Confirm button | (open) | **Open.** Nishita: "i dont understand, please provide brief description about this". Drafted text: Close it |
| Cancel button | (open) | **Open.** Nishita: "i dont understand, please provide brief description about this". Drafted text: Cancel |
| While saving | Saving… | Approved as drafted |
| Heading for notes from helpers | Notes about profile awaiting your review and approval | Approved, Nishita's own wording. Drafted text: Profile notes waiting for you |
| Help under that heading | A professional helper wrote these in a handoff. Nothing is added to the profile until you confirm. | Approved as drafted |
| Who sent a proposed note | From {name}, {date} | Approved as drafted |
| Button to confirm a proposed note | Add to profile | Approved as drafted |
| Button to decline a proposed note | Do not add | Approved as drafted |
| After a handoff is submitted | Handoff submitted | Approved as drafted |
| When someone else's handoff was submitted first | (open) | **Open.** Nishita: "i dont understand the term addendum, please provide brief description about this". Drafted text: A handoff for this shift was already submitted. Add your notes to it as an addendum. |
| When a helper cannot add to it | Another handoff for this shift was already submitted. Your notes are saved in your draft. Ask the owner or a family caregiver to add them to it as a note. | Approved as drafted |
| Leftover draft | Your draft for this shift was not submitted. Its text is in the box below, ready to add as a note. | Approved as drafted |
| Note box heading | Add a note to this handoff | Approved as drafted |
| Help under the note box | Use this for a correction or something you forgot. It shows with your name and the time. | Approved as drafted |
| Note button | Add note | Approved as drafted |
| Note too long | This note is {length} characters. One note can hold {max}. Shorten it or split it into two notes. Nothing was cut. | Approved as drafted |
| Note saved | Note added. | Approved as drafted |
| Add to profile heading | Add to the profile | Approved as drafted |
| Add to profile help | Information about the person you are providing care for, such as what helps or what to avoid. If anything has changed or needs to be updated, you can add it here and it will be sent to owner for approval. | Approved, Nishita's own wording. Drafted text: Something the next caregiver should always know, such as what helps or what to avoid. Medication information belongs in Care instructions, entered from the care team. |
| Add to profile, saved | Added to the profile. The next caregiver will see the updates at the start of their shift. | Approved, Nishita's own wording. Drafted text: Added to the profile. The next caregiver sees it at shift start. |
| Add to profile, sent for approval | (dropped) | **Dropped.** Drafted text: Sent to the owner or a family caregiver. It is added to the profile when they confirm it. |
| Error: changed in another window | This was changed in another window. Reload the page to see the latest. Your text is kept on this device. | Approved as drafted |
| Error: item already closed | Someone already completed or closed this item. | Approved as drafted |
| Error: no reason | Add a few words about why you are closing it. | Approved as drafted |
| Error: empty note | Write something first. | Approved as drafted |
| Error: too long | This is too long. Make it shorter and try again. | Approved as drafted |
| Error: no profile yet | The profile is not set up yet. Ask the owner to add the person's preferred name first. | Approved as drafted |
| Error: someone already decided | Someone already decided on this note. | Approved as drafted |
| Error: medication words in a profile note (flagged: two instructions in one sentence) | Medication information belongs in Care instructions, entered from the care team. Remove it from this note. | Approved as drafted |

## Needs a decision

### A. The seven lines Nishita did not understand

All of these are on the shift screen and the handoff screen. A **carried-over task** is a task the last caregiver did not finish and passed on. These words stay as drafted until she picks. The proposals are Kiro's, not approved.

| Line | What it is | Proposal |
|---|---|---|
| Link to the handoff ("End of shift: write the handoff") | A link on the Shift screen. Tapping it opens the end-of-shift handoff. Under the new handoff you no longer write much: you check the summary, choose which unfinished tasks go on, and sign. | "End of shift: review and sign the handoff" |
| Button on a to-do ("Mark done") | A button on each carried-over task. You tap it when you have finished that task. | "Mark as done" |
| Button to close an item ("Close without doing it") | A button on a carried-over task you will not do (for example, it is no longer needed). It then asks for a short reason. Nishita suggested the word "Incomplete tasks". A button cannot be a name for a list, so that word fits better as a **heading** above the carried-over tasks (today the heading is "Carried over", the glossary term). | Button: "Not doing this task". Heading: keep "Carried over", or use "Incomplete tasks" if she prefers. |
| Label of the reason box ("Why close it? (a few words)") | The box that opens after the button above. | "Why is this task not being done? (a few words)" |
| Confirm button ("Close it") | Saves the reason and closes the task. | "Save" |
| Cancel button ("Cancel") | Goes back without closing the task. It is the usual word. | Keep "Cancel" |
| Message when someone else's handoff came first ("... add your notes to it as an addendum") | **Addendum** is the word for a note added to a handoff after it was submitted. A submitted handoff cannot be edited, so any later correction goes in as an addendum, with the writer's name and the time. This sentence is used in two places (a message on the handoff screen and an error message), so one new wording covers both. | "A handoff for this shift was already submitted. You can add your notes to it as an extra note." |

### B. Her wording that needs a reading or a check

1. **"Under an item carried over: also add {from} to add a person's name for shift."** Read as: "Carried over from {name}, {when}", where the name is the person who handed the task over. With no name known, it stays "Carried over {when}". This is applied in the app. Please confirm the reading.
2. **"Label of the limits box: Restricted content."** The box is where a caregiver writes what they cannot do, such as "no overnights". "Restricted content" may read like a content warning. Proposal: "Limits (for example, no overnights)". Please confirm she meant her wording.
3. **Tour card text: "For any moments, it shows ideas from approved sources".** The app shows ideas only for a **hard** moment. A good moment, such as "Felt close", shows "What helped?" instead, and the library has no approved ideas for good moments. As written, the card promises ideas for every moment. Proposal: "For a hard moment, it shows ideas from approved sources to help you log." The other option is to approve ideas for good moments, which needs new library content.
4. **"Add to profile, sent for approval: drop".** When a professional helper adds a profile note, it waits for the owner or a family caregiver. With this line dropped, the helper sees no confirmation. Her new help text does say it "will be sent to owner for approval". Proposal: after sending, show "Sent to owner for approval." (her own approved wording from the Schedule section).
5. **Grammar, applied as she wrote it.** "You are not a part of care circle. Please reach out to owner for access." / "Nothing changes until owner approves it." / "Sent to owner for approval." Proposed polish for her OK: "You are not part of a care circle. Please reach out to the owner for access." / "Nothing changes until the owner approves it." / "Sent to the owner for approval."

6. **"Add to profile help" says every note "will be sent to owner for approval".** That is true only for a professional helper. An owner or a family caregiver saves the note straight into the profile, and a helper's note waits for approval. Her wording also leaves out the old sentence "Medication information belongs in Care instructions, entered from the care team." The database still refuses medication words and shows its own message, so safety holds, but the reminder is gone before typing. Applied as she wrote it. Proposal: one text for helpers ("... it will be sent to the owner for approval.") and one for owners and family caregivers ("... it is added to the profile right away."), and keep the medication sentence.

### C. Four texts the wording page did not cover

These are still drafts in `src/content/standard-texts.ts`. Nothing uses them yet. They belong to the tip flow in Log a moment (task 3.3), so they are needed by Nov 30.

| Text | Draft | Note |
|---|---|---|
| `tipTriedButton` | "I tried this" | The button on a tip. |
| `tipTriedLine` | "You tried:" | Shown on the saved moment, before the tip. |
| `recordWhatHappenedButton` | "Record what happened" | Conflicts with her decision that Log a moment shows no "What happened" wording. Under Log a moment the moment is saved on the first tap, so this button may not be needed. |
| `afterTipPrompt` | "What did you see or hear afterwards?" | "Did it help?" (R14.17) already asks how it went, so this may not be needed. |

## Where it is applied

- `src/content/shift-labels.ts` and `src/app/shift/page.tsx`: the carried-over line with a name, the retry link ("Refresh page and try again."), the not-in-a-circle title and the handoff note title ("Note from {name}, {when}").
- Handoff screens on #83: the "Tasks", notes-awaiting-review, add-to-profile help and saved texts. The seven open lines keep their drafts.
- Not built yet, taken from this record when built: the new handoff form (3.10), the Schedule (3.11), availability (1.12), Log a moment (3.3) and the tour card (1.7).
