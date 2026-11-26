import type { Metadata } from "next";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { InviteForm } from "@/components/auth/InviteForm";
import { INVITE_LABELS } from "@/content/ui-labels";

// The invite code is in the address, so the browser must not send it on to other sites.
export const metadata: Metadata = {
  title: "Join a care circle",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

// Public page (see PUBLIC in src/server/route-guard.ts). The page cannot tell whether the code is
// valid, because only the database hook and accept_invitation() may check it.
export default async function InvitePage({
  params,
}: PageProps<"/invite/[code]">) {
  const { code } = await params;
  return (
    <>
      <DemoBanner />
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-4">
        <h1 className="text-2xl font-semibold">{INVITE_LABELS.heading}</h1>
        <p>{INVITE_LABELS.intro}</p>
        <InviteForm code={decodeURIComponent(code)} />
      </main>
    </>
  );
}
