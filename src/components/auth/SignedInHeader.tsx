import { SignOutButton } from "./SignOutButton";

/**
 * Sign-out at the top of signed-in screens that have no menu yet (onboarding).
 * The app name and demo banner come from AppShell in the root layout, so they are not repeated.
 */
export function SignedInHeader() {
  return (
    <div className="flex justify-end">
      <SignOutButton compact />
    </div>
  );
}
