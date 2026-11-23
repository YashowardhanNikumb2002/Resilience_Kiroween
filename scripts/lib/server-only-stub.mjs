// Test stand-in for the `server-only` package.
// The real package throws when it is imported outside Next.js's server build, which is its
// job in the app. Unit tests of server code (src/server) import it as a no-op instead.
export {};
