#!/usr/bin/env bash
# usage-log-reminder.sh
# Stop hook, paired with .kiro/hooks/usage-log-reminder.json
#
# After the agent finishes a turn, remind it to add a kiro-usage-log entry
# (per .kiro/steering/kiro-usage-log.md) -- but at most ONCE between log
# writes, so it cannot loop and does not nag again after the agent logs or
# declines.
#
# State (per repo, kept in the OS temp dir so the repo stays clean):
#   last_log_seen  newest mtime of the usage log last time we checked. The usage log is
#                  docs/kiro-usage-log.md plus, since PR #14, one file per entry in
#                  docs/kiro-usage-log/. Both are watched, so the hook works before and after
#                  that PR merges.
#   nagged         1 if we already nagged since the last log write, else 0
#
# Logic:
#   new log write since last check  -> agent is keeping up; reset nagged; quiet
#   no new log, and not nagged yet   -> nag once (one-turn block decision); set nagged=1
#   no new log, and already nagged   -> quiet (no loop, no repeated nag)
#
# Exit 0 with {"decision":"block","reason":...} on stdout asks the agent to take
# one more turn. Empty stdout + exit 0 lets it stop normally.

set -u

# scripts -> hooks -> .kiro -> repo root (three levels up, not two).
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"

# Env overrides exist only to make this script testable.
LOG="${KIRO_USAGE_LOG:-$REPO/docs/kiro-usage-log.md}"
LOG_DIR="${KIRO_USAGE_LOG_DIR:-$REPO/docs/kiro-usage-log}"
REPO_TAG=$(printf '%s' "$REPO" | tr -c 'A-Za-z0-9' '_')
STATE="${KIRO_USAGE_STATE:-${TMPDIR:-/tmp}/kiro-usage-log-${REPO_TAG}.state}"

# Read state: "<last_log_seen> <nagged>". Defaults to "0 0" when absent.
# Guard with [ -f ] so a missing state file never prints a redirection error.
last_log_seen=0; nagged=0
if [ -f "$STATE" ]; then
  read -r last_log_seen nagged < "$STATE" 2>/dev/null || true
  [ -n "${last_log_seen:-}" ] || last_log_seen=0
  [ -n "${nagged:-}" ] || nagged=0
fi

# macOS uses `stat -f %m`, Linux uses `stat -c %Y`.
mtime_of() { stat -f %m "$1" 2>/dev/null || stat -c %Y "$1" 2>/dev/null || echo 0; }
# Newest mtime across the old single file and every entry file in the folder (if it exists).
log_mtime=$(mtime_of "$LOG")
if [ -d "$LOG_DIR" ]; then
  for f in "$LOG_DIR"/*.md; do
    [ -f "$f" ] || continue
    m=$(mtime_of "$f")
    [ "$m" -gt "$log_mtime" ] && log_mtime=$m
  done
fi
if [ "$log_mtime" -gt "$last_log_seen" ]; then
  # A new log write happened since we last checked -> reset, stay quiet.
  printf '%s %s\n' "$log_mtime" 0 > "$STATE"
  exit 0
fi

if [ "$nagged" -eq 0 ]; then
  # No new log and we have not nagged yet -> nag exactly once.
  printf '%s %s\n' "$log_mtime" 1 > "$STATE"
  cat <<'JSON'
{"decision":"block","reason":"Before ending, check whether this turn qualifies for a usage-log entry per the kiro-usage-log steering. If it does and you have not logged it this turn, add a dated entry where the steering says (a new file in docs/kiro-usage-log/ if that folder exists, otherwise append to docs/kiro-usage-log.md), following the steering format, and update the Coverage checklist in docs/kiro-usage-log.md if a topic changed; ask the user for the person name if unknown. If it does not qualify or you already logged it, do nothing and finish."}
JSON
  exit 0
fi

# Already nagged since the last log write -> stay quiet (no loop).
exit 0
