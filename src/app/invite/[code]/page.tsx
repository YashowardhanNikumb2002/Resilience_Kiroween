import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InviteForm } from "@/components/auth/InviteForm";
import { JoinInfoPoints } from "@/components/auth/JoinInfoPoints";
import { JoinSignedIn } from "@/components/auth/JoinSignedIn";
import { INVITE_LABELS } from "@/content/ui-labels";
import { serverClient } from "@/server/supabase";

// The invite code is in the address, so the browser must not send it on to other sites.
export const metadata: Metadata = {
  title: "Join a care circle",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

// A bad escape such as %E0 makes decodeURIComponent throw. Use the code as it is then; the
// database refuses a wrong code anyway.
function readCode(code: string): string {
  try {
    return decodeURIComponent(code);
  } catch {
    return code;
  }
}

// Public page (see PUBLIC in src/server/route-guard.ts). It asks the database whether the link can
// still work, through invite_is_open(), which answers only true or false. A link that does not
// exist, was used or cancelled, has expired or was sent by someone who is no longer an owner gets
// "Page not found", so the form is never shown for it. If the check itself fails (the database is
// not reachable), the form still shows: the sign-up hook and accept_invitation() refuse a bad link
// anyway. The page cannot see whether the email matches, so that stays with them.
export default async function InvitePage({
  params,
}: PageProps<"/invite/[code]">) {
  const { code: raw } = await params;
  const code = readCode(raw);
  let closed = false;
  try {
    const supabase = await serverClient();
    const { data, error } = await supabase.rpc("invite_is_open", {
      p_code: code,
    });
    closed = !error && data === false;
  } catch {
    // Check failed: leave the form showing (see above).
  }
  // Called outside the try, because notFound() works by throwing.
  if (closed) notFound();
  // Already signed in (the proxy has verified the token): offer to join with this account.
  let signedInEmail: string | null = null;
  try {
    const supabase = await serverClient();
    const { data } = await supabase.auth.getClaims();
    const email = data?.claims?.email;
    if (data?.claims?.sub && typeof email === "string") signedInEmail = email;
  } catch {
    // No session information: show the normal form.
  }
  return (
    <>
      <section className="card-surface flex flex-col gap-4">
        <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
          {INVITE_LABELS.heading}
        </h1>
        {signedInEmail ? (
          <>
            <JoinInfoPoints />
            <JoinSignedIn code={code} email={signedInEmail} />
          </>
        ) : (
          <>
            <p>{INVITE_LABELS.intro}</p>
            <JoinInfoPoints />
            <InviteForm code={code} />
          </>
        )}
      </section>
    </>
  );
}
