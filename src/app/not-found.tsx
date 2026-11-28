import Link from "next/link";
import { NOT_FOUND_LABELS } from "@/content/ui-labels";
import { Button } from "@/components/ui/button";
import { HOME_PATH } from "@/lib/home";
import { serverClient } from "@/server/supabase";

// Shown for any address the app does not have, and for an invite link that cannot work (the invite
// page calls notFound()). It says nothing about why, so it does not show whether a code exists.
export default async function NotFound() {
  // Signed in: the button goes to Today. Otherwise, or on any error, it goes to sign-in.
  let signedIn = false;
  try {
    const supabase = await serverClient();
    const { data, error } = await supabase.auth.getClaims();
    signedIn = !error && Boolean(data?.claims?.sub);
  } catch {
    signedIn = false;
  }
  return (
    <section className="flex flex-col gap-3 card-surface">
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {NOT_FOUND_LABELS.heading}
      </h1>
      <p>{NOT_FOUND_LABELS.body}</p>
      <Button asChild className="self-start">
        <Link href={signedIn ? HOME_PATH : "/sign-in"}>
          {signedIn ? NOT_FOUND_LABELS.today : NOT_FOUND_LABELS.signIn}
        </Link>
      </Button>
    </section>
  );
}
