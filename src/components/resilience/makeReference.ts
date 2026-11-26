// Same alphabet and format as `newReference()` in `src/server/report-error.ts`
// (`RES-` plus 8 characters), so the server log accepts the reference.
// Uses `getRandomValues`, which works on plain HTTP too. `randomUUID` needs HTTPS or localhost.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function makeReference(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let id = "";
  for (const byte of bytes) id += ALPHABET[byte % ALPHABET.length];
  return `RES-${id}`;
}
