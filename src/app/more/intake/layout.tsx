import { SignedInHeader } from "@/components/auth/SignedInHeader";
import { SetupSafetyLink } from "@/components/shell/SetupSafetyLink";

// The bottom navigation is hidden on every intake screen, so each one has sign-out at the top, as
// on onboarding, and the safety link at the end (review on #113).
export default function IntakeLayout({
  children,
}: LayoutProps<"/more/intake">) {
  return (
    <>
      <SignedInHeader />
      {children}
      <SetupSafetyLink />
    </>
  );
}
