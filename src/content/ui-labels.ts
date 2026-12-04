/**
 * Interface labels and short messages used by the shell and safety components (task 0.6).
 *
 * These are drafts. Nishita approves the wording with the standard texts.
 * The exact safety texts (disclaimer, escalation notice, demo banner, unsaved-draft text)
 * stay in `standard-texts.ts` and are never repeated here.
 */
export const APP_NAME = "Thistled Hearth";
/** Short name shown as the wordmark in the header. */
export const BRAND_WORDMARK = "Thistled Hearth";

export const NAV_ITEMS = [
  { href: "/today", label: "Today", icon: "today" },
  { href: "/tasks", label: "Tasks", icon: "tasks" },
  // Task 3.11 (R19.1, OD-44): the Schedule tab. "Schedule" approved by Nishita on 2026-11-29.
  { href: "/schedule", label: "Schedule", icon: "schedule" },
  // OD-45: the tab is "Trends"; the route stays /progress.
  { href: "/progress", label: "Trends", icon: "progress" },
  { href: "/more", label: "More", icon: "more" },
] as const;

export type NavIcon = (typeof NAV_ITEMS)[number]["icon"];

/**
 * What each info point is about. The button name is "<infoPointButtonPrefix> <topic>".
 * Add the topic here, not at the call site, so Nishita's review sees every word. Drafts.
 */
export const INFO_POINT_TOPICS = {
  behaviorBar: "the behavior bar",
  careCircle: "the care circle",
  yourRole: "your role",
  whatYouWrite: "what you write",
  inviteLink: "the invite link",
  carriedOver: "carried-over tasks",
} as const;
export type InfoPointTopic = keyof typeof INFO_POINT_TOPICS;
/** Plain-language explanation of a care circle. Approved by Nishita (decision record, #51). */
export const CARE_CIRCLE_INFO =
  "A care circle is the small group of people who help care for one person. When you join, you can see that person's care record, based on your role.";
/** Info point beside the carried-over heading on the Shift screen. Nishita's wording, 2026-12-02. */
export const CARRIED_OVER_INFO =
  "These tasks were not completed on an earlier shift. They stay open until someone completes or closes them.";
/**
 * Info points on the join screen (task 1.11, R2.10). The three texts below were kept by Nishita on
 * #51 (docs/decisions/proposal-onboarding-thought-lantern.md, "Join info icons"). The care circle
 * text is CARE_CIRCLE_INFO above. The words for the rows are drafts for Nishita.
 */
export const JOIN_INFO_LABELS = {
  heading: "Good to know before you join",
  careCircle: "Care circle",
  yourRole: "Your role",
  whatYouWrite: "What you write",
  inviteLink: "Invite link",
} as const;
export const YOUR_ROLE_INFO =
  "Your role decides what you can see and do in this circle. If it needs to change, the owner can update it.";
export const WHAT_YOU_WRITE_INFO =
  "Everything you write is saved with your name and the time. People in the circle can see it, based on their role.";
export const INVITE_LINK_INFO =
  "This invite works one time and only with the email it was sent to.";
export const UI_LABELS = {
  skipToContent: "Skip to main content",
  mainNavigation: "Main navigation",
  escalationHeading: "Urgent",
  escalationRegionName: "Urgent safety notice",
  disclaimerRegionName: "About this information",
  saved: "Saved",
  saving: "Saving",
  errorHeading: "Something went wrong",
  errorReferencePrefix: "Reference:",
  errorNextStep:
    "Try again. If this keeps happening, share the reference with the care circle owner.",
  tryAgain: "Try again",
  // Info point (task 0.7). Drafts for Nishita. The button name is "<prefix> <topic>" (topics: INFO_POINT_TOPICS).
  infoPointButtonPrefix: "More about",
  infoPointClose: "Close",
  // Name of the dialog's close button (read by screen readers). Draft for Nishita.
  dialogClose: "Close",
  accessDeniedHeading: "You can't open this page",
  accessDeniedBody:
    "Your account does not have access to it. Go back to Today, or ask the owner of your care circle.",
  backToToday: "Back to Today",
  goToToday: "Thistled Hearth, go to Today",
  todayTitle: "Today",
  todayPlaceholder: "The Today screen is being built. Check back soon.",
  recordedBy: "Recorded by",
  evidenceLink: "See the entries",
  sourceLabel: "Source",
  uncertaintyLabel: "How sure",
} as const;

/** Sign-in screen wording (task 1.4). Drafts. Nishita approves the wording with the standard texts. */
export const AUTH_LABELS = {
  signInHeading: "Welcome back",
  signInIntro: "Sign in to your care circle.",
  signInTagline: "A calm place to record daily care and pass it on at handoff.",
  requiredMark: "required",
  emailLabel: "Email",
  passwordLabel: "Password",
  showPassword: "Show",
  hidePassword: "Hide",
  showPasswordName: "Show password",
  showConfirmPasswordName: "Show confirm password",
  signInButton: "Sign in",
  signingIn: "Signing in",
  invitedTitle: "Joining with an invite link?",
  invitedBody: "Open the link the owner sent you.",
  emailRequired: "Enter your email.",
  passwordRequired: "Enter your password.",
  emailInvalid: "Enter an email address like name@example.com.",
  newPasswordRules:
    "Use at least 12 characters. A short sentence is easy to remember.",
  passwordTooLong: "Passwords are at most 72 characters. Check what you typed.",
  signInFailed:
    "We could not sign you in. Check your email and password, then try again.",
  signInUnavailable:
    "Sign-in is not available right now. Try again in a moment.",
  sessionExpired:
    "Your session ended. Sign in again to carry on. What you typed is kept.",
} as const;

/** Invite page wording (task 1.4). Drafts. Nishita approves the wording with the standard texts. */
export const INVITE_LABELS = {
  heading: "Join a care circle",
  intro:
    "The owner of a care circle invited you. Use the email address the owner invited. Create an account to join, or sign in if you already have one.",
  signedInIntro: "You are signed in as",
  signedInQuestion: "Join this care circle with this account?",
  signedInWrongEmail:
    "The invite must be for this email address. If it is for another address, use a different account.",
  joinButton: "Join care circle",
  useOtherAccount: "Use a different account",
  switchToSignIn: "Already have an account? Sign in",
  switchToCreate: "New here? Create an account",
  confirmPasswordLabel: "Confirm password",
  confirmPasswordRequired: "Enter your password again.",
  passwordsDoNotMatch: "The two passwords do not match. Type them again.",
  displayNameLabel: "Your name",
  displayNameHelp: "This is how other people in the care circle see you.",
  displayNameRequired: "Enter your name.",
  createButton: "Create account and join",
  signInButton: "Sign in and join",
  working: "Please wait",
  linkNotWorking:
    "This invite link does not work. Ask the owner of your care circle for a new one.",
  wrongEmailHint: "Check that you used the email address the owner invited.",
  accountExists:
    "You already have an account. Use the sign in link below the form.",
  alreadyMember: "You are already in this care circle. Sign in to carry on.",
  signUpFailed:
    "We could not create your account. Check what you typed and try again.",
  // Sign-up refusals, each with the reason and what to do next (task 1.5 review).
  weakPasswordLead: "That password is not strong enough.",
  weakPasswordLength: "Use at least 12 characters.",
  weakPasswordCharacters:
    "Add a lowercase letter, an uppercase letter, a number and a symbol such as ! or -.",
  weakPasswordPwned:
    "It appears in lists of leaked passwords. Choose a different one.",
  weakPasswordGeneric:
    "Use at least 12 characters, with a lowercase letter, an uppercase letter, a number and a symbol.",
  signUpEmailInvalid:
    "That email address does not look right. Check it and try again.",
  signUpTooManyTries:
    "Too many tries in a short time. Wait a minute, then try again.",
  signUpClosed:
    "Creating accounts is turned off right now. Tell the owner of your care circle.",
  signUpServerDown:
    "Account creation is not working right now. Try again in a moment. If it keeps happening, tell the owner of your care circle.",
  signUpNoConnection:
    "We could not reach the sign-in service. Check your internet connection, then try again. What you typed is kept.",
  needsEmailConfirmation:
    "Your account was created. Confirm your email, then come back to this invite link and sign in.",
} as const;

/**
 * Owner sign-up wording (task 1.4b, OD-40, P1, proposed). Drafts. Nishita approves the wording.
 * The screen is not wired to an account or circle yet.
 */
export const OWNER_SIGNUP_LABELS = {
  heading: "Start a care circle",
  intro:
    "Create an owner account. You will set up a care circle and invite the people who help.",
  fictionalNotice:
    "This is a demo. Use made-up names and details only. Do not enter real health information.",
  firstNameLabel: "First name",
  firstNameHelp: "Your name is shown to people in your care circle.",
  firstNameRequired: "Enter your first name.",
  lastNameLabel: "Last name",
  lastNameRequired: "Enter your last name.",
  confirmPasswordLabel: "Confirm password",
  confirmPasswordRequired: "Enter your password again.",
  passwordsDoNotMatch: "The two passwords do not match. Type them again.",
  createButton: "Create owner account",
  working: "Please wait",
  defaultCircleName: "My care circle",
  signUpFailed:
    "We could not create your account. Check what you typed and try again.",
  emailTaken:
    "We could not create your account with that email. Sign in if you already have an account.",
  circleNotCreated:
    "Your account was created, but your care circle was not. Sign in to try again.",
  // The account already has a care circle (database hint circle_limit). Draft for Nishita.
  circleAlreadyExists:
    "You already started a care circle with this account. Sign in to open it.",
  // The switch for owner sign-up is off (database hint owner_signup_off). Draft for Nishita.
  signUpNotOpen: "Starting a care circle is not open yet.",
  // The sign-in page's link to /sign-up, shown only when OWNER_SIGNUP_ENABLED is "true". Draft for
  // Nishita (OD-40).
  noAccount: "Don't have an account?",
  startLink: "Start a care circle",
  needsEmailConfirmation:
    "Your account was created. Open the sign-in page to continue.",
  haveAccount: "Already have an account?",
  signInLink: "Sign in",
} as const;

/**
 * Onboarding parts, in order (R1.2). `key` matches the database enum `onboarding_part`.
 * Titles follow RD 4.2. The full text of each part is task 1.7 (Nishita writes it).
 */
export const ONBOARDING_PARTS = [
  {
    key: "understand_change",
    slug: "understand-change",
    title: "Understand change",
  },
  {
    key: "support_a_choice",
    slug: "support-a-choice",
    title: "Support a choice",
  },
  { key: "notice_context", slug: "notice-context", title: "Notice context" },
  { key: "coordinate_care", slug: "coordinate-care", title: "Coordinate care" },
] as const;
export type OnboardingPartKey = (typeof ONBOARDING_PARTS)[number]["key"];

/** Onboarding wording (tasks 1.4 and 1.7). Drafts. Nishita approves the wording. */
export const ONBOARDING_LABELS = {
  heading: "Welcome",
  intro:
    "Two short steps to read before you record anything. You can come back to them at any time.",
  stepOf: (step: number, total: number) => `Step ${step} of ${total}`,
  partDone: "Done",
  partNotDone: "Not done yet",
  openPart: "Open",
  // Draft wording, Nishita approves.
  lockedStep: "Finish the step above first.",
  continueToStep2: "Continue to step 2",
  nextStep: "Next step",
  finish: "Finish",
  saving: "Saving",
  saveFailed: "We could not save that. Try again.",
  // Shown only when both steps are done (for example after reopening the orientation).
  continueToApp: "Go to Today",
  backToList: "Back to the two steps",
  safetyLink: "Safety information",
  replayLink: "Replay orientation",
  notFound: "We could not find that step.",
} as const;

export const SIGN_OUT_LABELS = {
  heading: "Sign out",
  body: "You will need to sign in again to see your care circle.",
  button: "Sign out",
  working: "Signing out",
  failed: "We could not sign you out. Try again.",
} as const;

/** Safety page wording (task 1.4). The safety texts themselves stay in standard-texts.ts. */
export const SAFETY_LABELS = {
  heading: "Safety information",
  back: "Back",
} as const;
/** "Page not found" wording (task 1.5 follow-up). Also shown for an invite link that cannot work. */
export const NOT_FOUND_LABELS = {
  heading: "Page not found",
  body: "We could not find this page. If you were sent an invite link, it may be used, cancelled or out of date. Ask the owner of your care circle for a new one.",
  signIn: "Go to sign in",
  today: "Go to Today",
} as const;
