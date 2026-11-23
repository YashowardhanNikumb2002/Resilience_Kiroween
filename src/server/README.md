# src/server: code that runs only on the server

Owner: Yash. This folder holds the logic behind the screens: the guidance module (cards, red-flag rules, response builder), audit helpers, the safe logger and data access.

Rules (decision OD-36, `.kiro/steering/tech-stack-and-workflow.md`):

- **Start every module with `import "server-only";`.** If a Client Component ever imports it, the build fails. We tested this.
- **Use the signed-in user's token, never the service-role key.** The service-role key belongs to scripts only (seed, reset, library import). It is never read here and never sent to the browser.
- **No patient text in logs.** Log through the safe logger (task 0.8).
- **Unit tests** sit next to the code as `*.test.ts`. Vitest replaces `server-only` with a no-op stand-in (`scripts/lib/server-only-stub.mjs`), so tests can import these modules.
