#!/bin/sh
# Secret and personal-data check (task 0.10, requirements HC-3, HC-10, HC-12).
#
#   sh scripts/hooks/secret-check.sh staged        what the next commit would contain
#   sh scripts/hooks/secret-check.sh uncommitted   staged and unstaged changes to tracked files
#
# Used by .githooks/pre-commit (staged) and by the Kiro commit guard (uncommitted).
# Exit 0 = allow. Exit 1 = block.
#
# Checks: environment files, a .kiro folder that is ignored, and gitleaks with .gitleaks.toml
# (cloud keys, Supabase keys, demo passwords, and real-looking emails, phone numbers and
# social security numbers in src/, seed/ and content/).
#
# If gitleaks is not installed this warns and allows the commit, because CI scans every pull
# request anyway. A wrongly blocked teammate is worse than a late catch on fictional data.
# Set GITLEAKS_BIN to use a different binary (the tests use this).

set -u
mode="${1:-staged}"
# Programs launched from an app (an editor's commit button) often lack Homebrew on PATH.
PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
GL="${GITLEAKS_BIN:-gitleaks}"

root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$root" || exit 0
fail=0

if [ "$mode" = "staged" ]; then
  bad=$(git diff --cached --name-only --diff-filter=ACMR | grep -E '(^|/)\.env($|\.)' | grep -v -E '(^|/)\.env\.example$' || true)
  if [ -n "$bad" ]; then
    echo "Blocked: environment files must never be committed (they hold secrets):" >&2
    echo "$bad" | sed 's/^/  /' >&2
    echo "  Unstage with: git restore --staged <file>" >&2
    fail=1
  fi
fi

# --no-index: without it git skips files that are already tracked, so a .gitignore rule would go unnoticed.
# Checks the folder, its main subfolders and every tracked file in it, because ignoring only
# .kiro/settings/ or .kiro/hooks/ also breaks HC-3 (review on PR #7).
kiro_ignored=$( { git ls-files .kiro; printf '%s\n' .kiro .kiro/specs .kiro/steering .kiro/hooks .kiro/agents .kiro/settings .kiro/settings/mcp.json; } | git check-ignore --no-index --stdin 2>/dev/null | sort -u)
if [ -n "$kiro_ignored" ]; then
  echo "Blocked: these .kiro paths are ignored by .gitignore. The hackathon requires them in the repository (HC-3):" >&2
  printf '  %s\n' $kiro_ignored >&2
  fail=1
fi

if ! command -v "$GL" >/dev/null 2>&1 && [ ! -x "$GL" ]; then
  echo "Warning: gitleaks is not installed, so secrets and personal data were NOT checked." >&2
  echo "         Install it once with: brew install gitleaks" >&2
  echo "         CI will still scan this change after you push." >&2
  [ "$fail" -eq 0 ] && exit 0
  exit 1
fi

# gitleaks --pre-commit reads `git diff`. Without --staged that is only the UNSTAGED changes,
# and with --staged only the staged ones. "uncommitted" means both, so it runs both scans.
case "$mode" in
  staged) scans="--staged" ;;
  *) scans="--staged NONE" ;; # "NONE" stands for the scan with no extra flag
esac

for scan in $scans; do
  flag="$scan"
  [ "$scan" = "NONE" ] && flag=""
  # shellcheck disable=SC2086
  output=$("$GL" git --pre-commit $flag --config .gitleaks.toml --redact --no-banner . 2>&1)
  status=$?
  if [ "$status" -ne 0 ]; then
    echo "Blocked: gitleaks found a possible secret or real-looking personal data (or could not run)." >&2
    echo "$output" | grep -E "Finding|RuleID|File|Line|leaks found|ERR|error" | sed 's/^/  /' >&2
    echo "  Remove the value, or use a fictional one (example.com email, 555-01xx phone)." >&2
    echo "  Never commit a real secret. If one was typed anywhere, rotate it." >&2
    fail=1
    break
  fi
done

[ "$fail" -eq 0 ] && exit 0
exit 1
