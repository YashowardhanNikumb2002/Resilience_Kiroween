import { createBrowserClient } from "@supabase/ssr";

/**
 * Supabase client for Client Components. Uses the public key only (never the service-role key),
 * so the database rules decide what the signed-in person may do (task 1.4).
 * Returns null when the project settings are missing, so the screen can show a plain message.
 */
export function browserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createBrowserClient(url, key);
}
