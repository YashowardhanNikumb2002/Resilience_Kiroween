import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Supabase client for Server Components and route handlers, signed in as the person whose
 * session cookie came with the request. Uses the public key only, never the service-role key;
 * the database rules decide what this person may read or write.
 * Server Components cannot write cookies, so a refresh there is ignored; the proxy writes them.
 */
export async function serverClient() {
  const store = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try {
            for (const { name, value, options } of list)
              store.set(name, value, options);
          } catch {
            // Called from a Server Component; the proxy refreshes the cookie instead.
          }
        },
      },
    },
  );
}
