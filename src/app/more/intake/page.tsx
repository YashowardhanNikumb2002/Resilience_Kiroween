import Link from "next/link";
import { HOME_PATH } from "@/lib/home";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { Icon } from "@/components/icons";
import { BackLink } from "@/components/shell/BackLink";
import {
  ESSENTIAL_SECTIONS,
  INTAKE_LABELS as L,
  INTAKE_SECTIONS,
  INTAKE_SECTION_KEYS,
} from "@/content/intake-labels";
import { OWNER_LABELS } from "@/content/owner-labels";
import {
  loadIntakeForms,
  loadPreferredName,
  ownerDraftsWaiting,
} from "@/server/intake";
import { loadMyCircle } from "@/server/my-circle";
// Always read fresh: a saved section must show at once.
export const dynamic = "force-dynamic";
const row =
  "card-surface flex min-h-14 items-center justify-between gap-3 font-semibold text-ink transition duration-200 hover:-translate-y-0.5";
// The intake (task 2.4, R15). Owner and family caregivers. Hiding this page from a helper is a
// convenience: the database lets only those two roles read or write the answers.
export default async function IntakePage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const { welcome } = await searchParams;
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  // The intake is the owner's (R15, R15.7). Family caregivers and helpers do not fill it in (R15.9).
  const canUse = me.role === "owner";
  if (!canUse) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink href="/more" label={OWNER_LABELS.backToMore} />
        <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
          {L.lockedHeading}
        </h1>
        <p className="card-surface">{L.noAccess}</p>
        <Link href="/more/availability" className={row}>
          {L.availabilityLink}
        </Link>
      </div>
    );
  }
  const loaded = await loadIntakeForms(me.supabase, me.circleId);
  if (loaded.status !== "ok") return <OwnerNotice kind="error" />;
  const forms = loaded.forms;
  // Setup mode: straight after onboarding, or an owner whose step 1 is not sent yet (Today sends
  // that owner here, task 2.4 gate). Decided from the saved answers, not only the address, so
  // signing out and in again, or opening /more/intake by hand, still shows no Back to More.
  const essentialsDone = ESSENTIAL_SECTIONS.every(
    (k) => forms[k].status === "submitted" || forms[k].status === "reviewed",
  );
  // Step 1 is sent but step 2 is still open: the screen is about step 2 only.
  const step2Only =
    essentialsDone &&
    INTAKE_SECTION_KEYS.some(
      (k) =>
        forms[k].status === "not_started" || forms[k].status === "in_progress",
    );
  const setupMode = welcome === "1" || (me.role === "owner" && !essentialsDone);
  const allDone = INTAKE_SECTION_KEYS.every(
    (k) => forms[k].status === "submitted" || forms[k].status === "reviewed",
  );
  // "Review the drafts" shows to the owner only when there is something to review: draft details
  // or a switched-off routine from the intake (2026-11-29).
  const hasDrafts =
    me.role === "owner" && (await ownerDraftsWaiting(me.supabase, me.circleId));
  // The flag stays on every intake screen, so Back never leads to More.
  const flag = setupMode ? "?welcome=1" : "";
  const canSend = INTAKE_SECTION_KEYS.some(
    (k) => forms[k].status === "in_progress",
  );
  const sectionLink = (key: (typeof INTAKE_SECTION_KEYS)[number]) => {
    const def = INTAKE_SECTIONS[key];
    const status = forms[key].status;
    return (
      <li key={key}>
        <Link href={`/more/intake/${key}${flag}`} className={row}>
          <span>{def.title}</span>
          <span className="flex items-center gap-1 text-base font-medium text-muted">
            <Icon
              name={
                status === "submitted" || status === "reviewed"
                  ? "check"
                  : "info"
              }
              className="shrink-0"
            />
            {(me.role === "owner" ? L.ownerStatus : L.status)[status]}
          </span>
        </Link>
      </li>
    );
  };
  return (
    <div className="flex flex-col gap-4">
      {/* Straight after onboarding there is no Back link, as on the availability screen: the
          person did not come from More, and the way on is to fill in the intake. */}
      {setupMode ? null : (
        <BackLink href="/more" label={OWNER_LABELS.backToMore} />
      )}
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {/* Same name as the More link that leads here (review on #113). */}
        {essentialsDone
          ? L.menuLinkLater(await loadPreferredName(me.supabase, me.circleId))
          : L.heading}
      </h1>
      {welcome === "1" ? (
        <section
          className="card-surface flex flex-col gap-1"
          aria-labelledby="welcome-h"
        >
          <h2 id="welcome-h" className="text-lg font-bold">
            {L.welcomeTitle}
          </h2>
          <p>{L.welcomeBody}</p>
        </section>
      ) : null}
      {/* While step 2 is open after step 1 is sent, the line says so (task 2.9); otherwise the
          owner's intro, since the owner's save adds the answers to the profile (review on #113). */}
      <p>
        {step2Only
          ? L.introLater
          : me.role === "owner"
            ? L.ownerIntro
            : L.intro}
      </p>
      <section className="flex flex-col gap-2" aria-labelledby="essentials-h">
        <h2 id="essentials-h" className="text-2xl font-bold text-primary">
          {L.essentialsHeading}
        </h2>
        {essentialsDone ? (
          <p className="card-surface">{L.essentialsSentNote}</p>
        ) : (
          <>
            <p>{L.essentialsHelp}</p>
            <ul className="flex flex-col gap-2">
              {ESSENTIAL_SECTIONS.map(sectionLink)}
            </ul>
          </>
        )}
      </section>
      {/* Step 2 shows only once step 1 is sent (R15.11). Its sections do not open before that. */}
      {essentialsDone ? (
        <section className="flex flex-col gap-2" aria-labelledby="later-h">
          <h2 id="later-h" className="text-2xl font-bold text-primary">
            {L.laterHeading}
          </h2>
          <p>{L.laterHelp}</p>
          <ul className="flex flex-col gap-2">
            {INTAKE_SECTION_KEYS.filter(
              (k) => !ESSENTIAL_SECTIONS.includes(k),
            ).map(sectionLink)}
          </ul>
        </section>
      ) : null}
      {/* Once everything is saved and only the drafts wait, the next step is the review, so it is
          the main button; checking the answers again stays as a plain link (2026-11-29). */}
      {/* Everything sent and nothing waiting (for example the routine is already on): the intake is
          finished, so the way on is Today, not a button that cannot be pressed (2026-11-29). */}
      {!canSend && !hasDrafts && essentialsDone ? (
        <section className="card-surface flex flex-col gap-3">
          {/* "Finished" only when step 2 is done too (review on #113). */}
          <p>{allDone ? L.setupDone : L.step1Done}</p>
          <Link
            href={HOME_PATH}
            className="btn-primary inline-flex min-h-11 items-center justify-center self-start px-5 font-semibold"
          >
            {L.goToToday}
          </Link>
          <Link
            href={`/more/intake/check${flag}`}
            className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
          >
            {L.checkName(me.role === "owner", canSend)}
          </Link>
        </section>
      ) : !canSend && hasDrafts ? (
        <section className="card-surface flex flex-col gap-3">
          <p>{L.draftsWaiting}</p>
          <Link
            href={`/more/intake/review${flag}`}
            className="btn-primary inline-flex min-h-11 items-center justify-center self-start px-5 font-semibold"
          >
            {L.reviewLink}
          </Link>
          {/* Same choice as after the save: the routine can be turned on later (2026-11-29).
              Only once step 1 is sent: before that, Today sends the owner back here (review on
              #113, blocker 4). */}
          {essentialsDone ? (
            <Link
              href={HOME_PATH}
              className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
            >
              {L.doThisLater}
            </Link>
          ) : null}
          <Link
            href={`/more/intake/check${flag}`}
            className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
          >
            {L.checkName(me.role === "owner", canSend)}
          </Link>
        </section>
      ) : (
        <>
          <section className="card-surface flex flex-col gap-3">
            <p>{L.checkLinkHelp}</p>
            {canSend ? null : <p className="text-muted">{L.nothingToSend}</p>}
            <Link
              href={`/more/intake/check${flag}`}
              className="btn-primary inline-flex min-h-11 items-center justify-center self-start px-5 font-semibold"
            >
              {L.checkName(me.role === "owner", canSend)}
            </Link>
          </section>
          {hasDrafts ? (
            <Link href={`/more/intake/review${flag}`} className={row}>
              {L.reviewLink}
            </Link>
          ) : null}
        </>
      )}
    </div>
  );
}
