### 2026-12-02 · Yash · README checked against the repo and refreshed

- Asked Kiro whether the README was up to date. Kiro compared its claims with the code on `main`, `ci.yml`, `.kiro/`, `tasks.md` and the demo's health endpoint instead of reading the README on its own.
- It found that the top of the README still described the requirements stage ("no application code yet"), the roadmap and the Kiro section were from before `design.md`, `tasks.md`, the steering files, the hooks and the `safety-reviewer` agent existed, the feature list still named the ABC form that OD-44 replaced with Log a moment, and CI was described as two jobs when it has three.
- Kiro rewrote those parts in one pull request: the status line with the demo address, the feature list, the documents table, a table of what is in `.kiro/`, the roadmap, the CI jobs and the license-policy note. Setup, deploy and pull request sections were already correct and were left alone.
- What did not work: Kiro could not confirm the hook-test counts ("8 of the 19") from the test file, so it removed the numbers instead of guessing.
