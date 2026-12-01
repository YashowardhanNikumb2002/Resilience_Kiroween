# Public repository readiness (task 6.6), 2026-12-01

Written by Yash with Kiro. Not legal advice. Nothing here publishes anything. The repo stays private until all three members say yes (HC-2).

## What was checked

| Check | Result |
|---|---|
| Secret scan, full git history (`gitleaks`, 411 commits, our `.gitleaks.toml`) | No leaks. |
| Secret scan, working tree | 7 findings, all in `.env.local`, which git ignores and which is not tracked. Nothing tracked. |
| Real-looking email addresses in tracked text | None. Only `example.com`, `example.test` and similar. |
| `.kiro/` committed, `git check-ignore -q --no-index .kiro` | 17 tracked files, exit code 1 (not ignored). |
| Dependency license scan (`npm run scan:licenses`) | No blocked dependencies. |
| The cleaned copy (script below) | Typecheck, lint, format, 244 unit tests, wording scan, license scan, usage-log check and `npm run build` pass. The database tests were not run on the copy. |

Not checked: opening the repo signed out and following the README (checklist step 6), because the repo is not public yet. The commit history still holds an old commit email (OI-21). The new-repository route drops it.

## How to build the clean tree

`node scripts/make-public-copy.mjs` prints the plan. `node scripts/make-public-copy.mjs --out <new folder>` writes the tree. It copies tracked files only, leaves out what `scripts/public-copy-policy.json` lists, adds `LICENSE` (the AGPL-3.0 text from `docs/legal/LICENSE-AGPL-3.0.draft.txt`), the README license section, the `content/library/README.md` notice and the three-line header on 247 code files (`.ts`, `.tsx`, `.mjs`, `.sql`). The texts come from `docs/legal/notices.md`. It does not touch git history. Create the new repository from the output folder with the private commit address (OI-21 option i).

Headers go on the copy only, not on this repo, so no open pull request gets a conflict.
`--out` is refused while `reviewBeforePublishing` in the policy file lists anything, because those files would be copied as they are, and some hold private details (private notes). Resolve each item first: move it to `exclude`, or remove it from the list once Nishita and the team decide. `--include-undecided` writes the tree anyway for a private look only, and the script then says not to publish it. `--out` also needs a clean working tree, so uncommitted edits are never copied (review on #143).

## Still to decide before publishing

These files are copied as they are until someone decides. They are also listed in the policy file under `reviewBeforePublishing`.

1. **The rest of `docs/research/`.** Only the full case study is private (OD-19). The literature review files and the evidence maps need Nishita's yes.
2. **`docs/strategy/`.** The "keep private" list in `docs/legal/README.md` names strategy notes.
3. **Private notes** in `docs/kiro-usage-log.md` and `.kiro/steering/nishita-to-do.md`, and the team agreement outline. Steering has to stay committed (HC-3), so reword those lines instead of removing the file.
4. **"Stroll & Purpose" example text** in `requirements.md`, `design.md`, `tasks.md` and `docs/review/persona-pack-draft.md` (checklist step 2). Nishita decides if it carries family details.
5. **Legal names in the copyright line.** The script uses "Nishita Amle, Yashowardhan Nikumb and Suchith Pinreddy" from `notices.md`. Each person confirms their name and that they want to be named.
6. **Suchith confirms the license** with the ownership agreement (task 7.7), which has to be signed first. The name check for "Project Resilience" and the terms-of-use review are separate open items in `docs/legal/README.md`.
7. **The footer "Source code" link** needs the new repository's address, so it is added after the repo exists. It is a small change in the app footer.

## Publication steps (after the decisions above and three yeses)

1. Make the decisions, then run the script into a new folder.
2. `git init` there, commit with the private address, and push to a new GitHub repository.
3. Add the footer "Source code" link, point `DEMO_URL` and the health workflow at the new repo, and make sure the About section shows the license.
4. Open the new repo signed out and follow the README (step 6).
5. Publish late, close to the Dec 4 deadline (checklist step 8).
