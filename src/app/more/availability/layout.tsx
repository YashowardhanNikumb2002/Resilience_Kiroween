import { SignedInHeader } from "@/components/auth/SignedInHeader";
import { SetupSafetyLink } from "@/components/shell/SetupSafetyLink";

// Availability is part of the setup flow and has no bottom navigation either (review on #113).
export default function AvailabilityLayout({
  children,
}: LayoutProps<"/more/availability">) {
  return (
    <>
      <SignedInHeader />
      {children}
      <SetupSafetyLink />
    </>
  );
}
