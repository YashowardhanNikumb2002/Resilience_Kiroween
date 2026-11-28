#!/bin/sh
# Kiro PreToolUse hook for shell commands (task 0.10). Paired with commit-guard.json.
#
# Kiro's matcher selects the shell tool but cannot look at the command, so this script
# reads the tool call from stdin and only acts on a real `git commit`:
#   1. blocks bypass flags (--no-verify and its unique prefix --no-veri, -n, and short-flag
#      clusters such as -nm), because they skip the git pre-commit secret check;
#   2. scans staged and unstaged changes with the same check as the git hook.
# Exit 2 blocks the tool call and sends stderr to the agent (kiro.dev/docs/hooks/types.md).
# Any other path exits 0 and lets the command run.
#
# How a commit is found. The docs do not show which JSON field holds the command, so this reads
# the raw input. It removes quoted text (commit messages, echo and grep strings, heredoc lines
# in quotes), unwraps `sh -c '...'`, and splits the rest into statements at && || ; | ( ) { }
# newlines and JSON quotes. A statement is a commit only if it starts with `git ... commit`,
# after optional VAR=value prefixes. Bypass flags are looked for only inside that statement.
#
# History: the first version (2026-11-23) matched any mention of a commit and blocked an edit
# script. The second matched -n anywhere in the command once a commit was present, so
# `grep -n x && git commit -m y` was blocked (2026-11-25, predicted in review on PR #7).
#
# Best effort, not a wall: a determined bypass (for example `git config core.hooksPath`) is
# not caught. The git hook and CI still scan every change.
input=$(cat)

verdict=$(printf '%s\n' "$input" | awk '
{ s = s (NR > 1 ? "\n" : "") $0 }
END {
  # sh -c / bash -c / zsh -c: keep the inner command, as its own statement.
  gsub(/(sh|bash|zsh)[[:space:]]+-c[[:space:]]+(\\)?["\047]/, ";", s)
  # Quoted text inside the command: \"...\" (JSON-escaped double quotes) and single quotes.
  gsub(/\\"[^"]*\\"/, " Q ", s)
  gsub(/\047[^\047]*\047/, " Q ", s)
  # JSON-encoded newlines become real statement breaks.
  gsub(/\\n/, "\n", s)
  n = split(s, part, /&&|\|\||;|\||\(|\)|\{|\}|\n|"/)
  found = 0; bad = 0
  for (i = 1; i <= n; i++) {
    seg = part[i]
    sub(/^[[:space:]]+/, "", seg)
    while (match(seg, /^[A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+/)) seg = substr(seg, RLENGTH + 1)
    if (seg !~ /^git([[:space:]]+(-[cC][[:space:]]+[^[:space:]]+|--[a-zA-Z-]+(=[^[:space:]]*)?))*[[:space:]]+commit([^[:alnum:]_-]|$)/) continue
    found = 1
    match(seg, /[[:space:]]commit([^[:alnum:]_-]|$)/)
    rest = " " substr(seg, RSTART + 7) " "
    if (rest ~ /[[:space:]]--no-veri/ || rest ~ /[[:space:]]-[a-zA-Z]*n[a-zA-Z]*[[:space:]]/) bad = 1
  }
  print (bad ? "bypass" : (found ? "commit" : "none"))
}')

# Safety net: never be weaker than the earlier guard. If its raw pattern sees a commit that the
# statement parser did not (for example an input format we have not seen, such as a command
# that arrives quoted one level deeper), fall back to its whole-input flag check.
START='(:[[:space:]]*"|&&|\|\||;|\||\(|\{|\\n)'
SHELL_C='(sh|bash|zsh)[[:space:]]+-c[[:space:]]+\\?["'"'"']'
ENVVARS='([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*'
GITCOMMIT='git([[:space:]]+(-[cC][[:space:]]+[^[:space:]]+|--[a-zA-Z-]+(=[^[:space:]]*)?))*[[:space:]]+commit([^[:alnum:]_-]|$)'
if [ "$verdict" != "bypass" ] && [ "$verdict" != "commit" ] &&
  printf '%s' "$input" | grep -Eq "(${START}|${SHELL_C})[[:space:]]*${ENVVARS}${GITCOMMIT}"; then
  if printf '%s' "$input" | grep -Eq -e '--no-veri' -e '[[:space:]]-[a-zA-Z]*n[a-zA-Z]*([[:space:]\\"]|$)'; then
    verdict=bypass
  else
    verdict=commit
  fi
fi

case "$verdict" in
  none) exit 0 ;;
  bypass)
    echo "Blocked by the commit guard: do not skip the pre-commit check (--no-verify or -n)." >&2
    echo "It scans for secrets and real-looking personal data. If the check is wrong, tell Yash and fix the check." >&2
    exit 2 ;;
esac
if ! sh scripts/hooks/secret-check.sh uncommitted; then
  echo "Blocked by the commit guard: fix the findings above before committing." >&2
  exit 2
fi
exit 0
