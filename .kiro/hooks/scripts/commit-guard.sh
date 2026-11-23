#!/bin/sh
# Kiro PreToolUse hook for shell commands (task 0.10). Paired with commit-guard.json.
#
# Kiro's matcher selects the shell tool but cannot look at the command, so this script
# reads the tool call from stdin and only acts on a real `git commit`:
#   1. blocks bypass flags (--no-verify, -n, and short-flag clusters such as -nm),
#      because they skip the git pre-commit secret check;
#   2. scans staged and unstaged changes with the same check as the git hook.
# Exit 2 blocks the tool call and sends stderr to the agent (kiro.dev/docs/hooks/types.md).
# Any other path exits 0 and lets the command run.
#
# The docs do not show which JSON field holds the command, so this matches the raw input.
# A `git commit` only counts when it starts a command: at the start of the value, after
# && || ; | ( { or a newline, or inside sh -c '...'. Text that merely mentions a commit, such
# as a script or a test string, is ignored. (The first version matched any mention and blocked
# an edit script on 2026-11-23, the first time this hook fired live in a Kiro session.)
#
# Best effort, not a wall: a determined bypass (for example `git config core.hooksPath`) is
# not caught. CI still scans every pull request.

input=$(cat)

START='(:[[:space:]]*"|&&|\|\||;|\||\(|\{|\\n)'
SHELL_C='(sh|bash|zsh)[[:space:]]+-c[[:space:]]+\\?["'"'"']'
ENVVARS='([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*'
GITCOMMIT='git([[:space:]]+(-[cC][[:space:]]+[^[:space:]]+|--[a-zA-Z-]+(=[^[:space:]]*)?))*[[:space:]]+commit([^[:alnum:]_-]|$)'

printf '%s' "$input" | grep -Eq "(${START}|${SHELL_C})[[:space:]]*${ENVVARS}${GITCOMMIT}" || exit 0

if printf '%s' "$input" | grep -Eq -e '--no-verify' -e '[[:space:]]-[a-zA-Z]*n[a-zA-Z]*([[:space:]\\"]|$)'; then
  echo "Blocked by the commit guard: do not skip the pre-commit check (--no-verify or -n)." >&2
  echo "It scans for secrets and real-looking personal data. If the check is wrong, tell Yash and fix the check." >&2
  exit 2
fi

if ! sh scripts/hooks/secret-check.sh uncommitted; then
  echo "Blocked by the commit guard: fix the findings above before committing." >&2
  exit 2
fi
exit 0
