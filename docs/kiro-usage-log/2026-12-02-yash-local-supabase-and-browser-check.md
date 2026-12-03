### 2026-12-02 · Yash · Got local Supabase and 360 px browser checks working again

- Kiro found why `supabase start` kept failing: its commands used the default Docker context, but the project's stack runs in the `resilience` Colima profile, as the README says. This is the same cause as on 2026-12-01, and it cost time again. With `DOCKER_HOST` set to that profile's socket, the stack was already running.
- Kiro reset the local database to `main` and ran both test suites: 10 pgTAP tests and 740 security-rule tests pass. pgTAP finds no tests in a worktree under `/var/folders`, because the Colima VM does not mount it, so worktrees go under the home folder.
- With a local-only `.env.local` in a worktree (Yash's own file points at the hosted project), Kiro started the app and used Playwright MCP to sign in as the fictional owner at 360 px. Sign-in works on `localhost` but not on `127.0.0.1`, where the page's JavaScript never loads.
- That failure exposed a real bug: the sign-in form has no `method="post"`, so when its JavaScript has not loaded, the browser sends the email and password in the page address. Reported to Yash, not fixed yet.
