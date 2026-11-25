# src/server: code that runs only on the server

Owner: Yash. This folder holds the logic behind the screens: the guidance module (cards, red-flag rules, response builder), audit helpers, the safe logger and data access.

Rules (decision OD-36, `.kiro/steering/tech-stack-and-workflow.md`):

- **Start every module with `import "server-only";`.** If a Client Component ever imports it, the build fails. We tested this.
- **Use the signed-in user's token, never the service-role key.** The service-role key belongs to scripts only (seed, reset, library import). It is never read here and never sent to the browser.
- **No patient text in logs.** Log through `safeLog` or `safeLogError` in `safe-log.ts`. Only allow-listed fields pass. Events, routes and error codes must be on the fixed lists in that file: add a value there when you add one, and log the route template (`/api/tasks/[id]`), never `request.url`. ESLint forbids `console` calls in `src/`. It does not catch other direct writes such as `process.stdout.write`, so `safe-log.ts` is the only file that should write to standard output.
- **Unexpected errors.** Call `reportError` in `report-error.ts` and show the reference it returns. The log keeps only the reference, route, code and time, never the error's message or stack, because those can hold patient text. To find a cause, match the reference's time, route and code against the request, then reproduce it locally with fictional data. If that proves too little, add an error class name to the fixed lists rather than logging messages.
- **Errors thrown in the browser.** They have no Next `digest`, so `useReferenceId` makes a `RES-XXXXXXXX` reference and posts only that and the page route to `/api/report-error`. The route logs it through `safeLogError` and ignores everything else in the body. It is not rate limited yet.
- **Node.js runtime only.** The logger writes to `process.stdout`, which does not exist in the Edge runtime. Do not import it from middleware.
- **Unit tests** sit next to the code as `*.test.ts`. Vitest replaces `server-only` with a no-op stand-in (`scripts/lib/server-only-stub.mjs`), so tests can import these modules.
