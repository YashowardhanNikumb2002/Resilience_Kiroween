### 2026-12-01 · Yash · Task 6.6 clean public tree, built as a script
- Vibe-coded, with no spec change. The team had already decided on a new repository from a cleaned tree (OI-21 option i), so Kiro built `scripts/make-public-copy.mjs` instead of adding headers to this repo, which would have conflicted with every open pull request.
- Kiro ran gitleaks on the full history and the working tree and followed up on the 7 working-tree findings. They were all in the ignored `.env.local`, so nothing tracked was affected.
- Kiro built the output into a temporary folder, ran a real `npm ci` there and passed typecheck, lint, tests and `npm run build`. A first build failed only because Kiro had symlinked `node_modules`, which Turbopack does not accept. That was a test setup issue, not a repo problem.
- Kiro did not decide which docs stay private. It listed them for Nishita and the team in `docs/legal/public-repo-readiness-2026-12-01.md`.
