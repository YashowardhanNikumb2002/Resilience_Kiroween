# Kiro usage log entries

Each new usage-log entry is its own file in this folder. Two pull requests that each add an entry no longer conflict, because they add different files.

Entries up to 2026-11-23 stay in [`../kiro-usage-log.md`](../kiro-usage-log.md), together with the intro and the Coverage checklist.

## Adding an entry

1. Create `YYYY-MM-DD-<person>-<short-title>.md`, all lower case, with hyphens. Example: `2026-11-24-yash-task-1-1-access-tables.md`.
2. The first line is the heading: `### YYYY-MM-DD · <person> · <short title>`. The date must match the file name.
3. Then 2 to 5 bullets: what we did with Kiro, what it produced, what worked or did not.
4. If a topic changes status, update its row in the Coverage checklist in `../kiro-usage-log.md`.
5. Put the entry in the same pull request as the work it describes.

`npm run log:check` checks the names and the format, and runs in CI. `npm run log:build` prints the whole log (the old entries, then these files by date) for the write-up. Entries from the same day are listed in alphabetical order of file name.

Never include patient data, credentials or API keys.
