import { APP_NAME } from "@/content/ui-labels";
import { SignOutButton } from "./SignOutButton";

/** Top bar for signed-in screens outside the app shell (onboarding): app name and sign-out. */
export function SignedInHeader() {
  return (
    <header className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2">
      <p className="text-lg font-semibold text-primary">{APP_NAME}</p>
      <SignOutButton compact />
    </header>
  );
}
