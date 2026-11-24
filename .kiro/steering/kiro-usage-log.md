---
inclusion: always
---

# Kiro usage log (hackathon requirement HC-7)

Kiroween 2026 requires a write-up of how we used Kiro. We keep the evidence in `docs/kiro-usage-log.md` (intro, Coverage checklist, entries up to 2026-11-23) and `docs/kiro-usage-log/` (one file per new entry) as we work.

## When to add an entry

At the end of any task or turn where one of these happened, add a dated entry as a new file in `docs/kiro-usage-log/`:

- A spec was created, changed or approved (requirements, design or tasks).
- A steering file, hook, custom agent, MCP server or Kiro power was created or changed.
- A sub-agent, web search, or other Kiro capability changed the outcome.
- Property-based tests were written or found a bug.
- The team chose vibe coding instead of a spec, or the reverse, and had a reason.
- A Kiro feature failed or was not useful. Record this too.

## How to add an entry

- One file per entry: `docs/kiro-usage-log/YYYY-MM-DD-<person>-<short-title>.md`, lower case with hyphens. Do not append entries to `docs/kiro-usage-log.md`.
- Format: the first line is `### YYYY-MM-DD · <person> · <short title>` (same date as the file name), followed by 2 to 5 bullets: what we did with Kiro, what it produced, what worked or did not.
- Put the entry in the same pull request as the work. `npm run log:check` checks the format.
- Update the "Coverage checklist" table in `docs/kiro-usage-log.md` when a topic changes status (for example "Not used yet" to "Used").
- Be accurate. Never claim a feature we did not use. Write "not used" when that is true.
- Never include patient data, credentials or API keys.

## Reminder behavior

If the work in this turn qualifies and no entry was added, add one before finishing, or ask the user for the person's name if it is unknown. Do not add entries for trivial edits such as typo fixes.
