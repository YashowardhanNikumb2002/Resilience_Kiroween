# OI-1 red-flag decisions (Nishita, 2026-11-28)

Yash and Nishita decided these together in person. No further approval is needed. They close the four questions on #57 (task 7.3).

| Part | Decision |
|---|---|
| A. Record flag rule | Agreed. An observation in the last 24 hours that showed the urgent notice, or that is tagged "Medication declined". Already in `guidance_record_signals()`. |
| B. Keywords | Agreed. Add the phrases "cut himself", "cut herself", "cut themselves", "smell smoke", "smelled smoke" and "changed overnight". Phrases such as "had a fall", "fell", "hurt himself", "is missing", "can't find" and "on fire" were already covered. |
| C. Urgent line | Approved: "Sudden change, a fall, new confusion, wandering off, or a medication worry? Call the person's clinician right away." |
| D. Built-in list | Option 1, recommended by Yash and accepted by Nishita: keep the broad built-in words "fall" (with the "fell asleep" exceptions) and "can't find", and add the phrases from B. A false alarm is safer than a missed one. Review for false alarms after the demo. |
| D. Fallback text | Approved: "No approved guidance matches this situation yet. Safety and escalation information is below." The response builder shows the escalation lines as the seek-help item, so the sentence is true. |

Code: `src/content/standard-texts.ts` (`escalationUrgent`, `noApprovedMatch`) and `BUILT_IN_KEYWORD_RULES` in `src/server/guidance/engine.ts`.
