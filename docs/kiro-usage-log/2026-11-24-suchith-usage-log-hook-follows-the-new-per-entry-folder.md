### 2026-11-24 · Suchith · Usage-log hook follows the new per-entry folder
- PR #14 moves new usage-log entries into `docs/kiro-usage-log/`. The Stop hook from PR #3 only watched the mtime of `docs/kiro-usage-log.md`, so after that merge it would have nagged every turn or sent the agent to the old file.
- Kiro changed `usage-log-reminder.sh` to watch the newest mtime of the old file and every `*.md` in the folder (if it exists), and reworded the reminder to say "a new file in the folder if it exists, otherwise append". It works before and after #14 merges.
- Kiro tested it with temporary paths: a new entry file resets the state, a quiet turn nags once, then stays quiet, and the nag output parses as JSON. A first test of mine failed because of its own setup, not the script.
